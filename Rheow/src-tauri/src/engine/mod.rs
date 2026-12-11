pub mod limiter;
pub mod net;
pub mod prealloc;
pub mod probe;
pub mod segment_worker;

use futures_util::StreamExt;
use reqwest::header::HeaderMap;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::fs::File;
use std::io::Write;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, AtomicUsize, Ordering};
use std::sync::Arc;
use std::time::Instant;
use tauri::{AppHandle, Emitter};
use tauri_plugin_notification::NotificationExt;
use tokio::sync::{mpsc, Mutex, Notify};

use crate::db::{Database, SegmentRecord};
use crate::settings::SchedulerSettings;
use limiter::TokenBucketLimiter;
use segment_worker::{run_segment_worker, SegmentConfig, SegmentProgressUpdate, WorkerError};

/// Distributes chunk indices across `worker_count` concurrent connections so
/// each worker starts in its own distinct byte region AND its own modulo-N
/// lane, then steals remaining unclaimed chunks from slower workers once its
/// own lane completes.
pub struct ChunkScheduler {
    chunk_count: usize,
    worker_count: usize,
    claimed: Vec<AtomicBool>,
}

impl ChunkScheduler {
    #[allow(dead_code)]
    pub fn new(chunk_count: usize, worker_count: usize) -> Self {
        let claimed = (0..chunk_count).map(|_| AtomicBool::new(false)).collect();
        Self {
            chunk_count,
            worker_count: worker_count.max(1),
            claimed,
        }
    }

    pub fn new_with_completed(
        chunk_count: usize,
        worker_count: usize,
        completed_flags: &[bool],
    ) -> Self {
        let claimed = (0..chunk_count)
            .map(|idx| AtomicBool::new(completed_flags.get(idx).copied().unwrap_or(false)))
            .collect();
        Self {
            chunk_count,
            worker_count: worker_count.max(1),
            claimed,
        }
    }

    fn claim_in_lane(&self, lane: usize) -> Option<usize> {
        if lane >= self.chunk_count {
            return None;
        }
        let stride = self.worker_count;
        let lane_len = (self.chunk_count - 1 - lane) / stride + 1;
        let start_step = lane.saturating_mul(lane_len) / stride;
        for offset in 0..lane_len {
            let step = (start_step + offset) % lane_len;
            let idx = lane + step * stride;
            if self.claimed[idx]
                .compare_exchange(false, true, Ordering::AcqRel, Ordering::Acquire)
                .is_ok()
            {
                return Some(idx);
            }
        }
        None
    }

    pub fn claim_next(&self, worker_id: usize) -> Option<usize> {
        if self.chunk_count == 0 {
            return None;
        }
        let primary_lane = worker_id % self.worker_count;
        if let Some(idx) = self.claim_in_lane(primary_lane) {
            return Some(idx);
        }
        for delta in 1..self.worker_count {
            let steal_lane = (primary_lane + delta) % self.worker_count;
            if let Some(idx) = self.claim_in_lane(steal_lane) {
                return Some(idx);
            }
        }
        None
    }
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct SegmentState {
    pub id: usize,
    pub segment_index: usize,
    pub start_offset: u64,
    pub end_offset: u64,
    pub current_offset: u64,
    pub is_completed: bool,
    pub progress_percentage: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct DownloadProgressPayload {
    pub id: String,
    pub total_size: i64,
    pub downloaded_size: i64,
    pub progress_percentage: f64,
    pub speed_bytes_per_second: f64,
    pub eta: String,
    pub status: String,
    pub segments: Vec<SegmentState>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub supports_range: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub segment_count: Option<usize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

pub struct ActiveDownload {
    pub cancel_flag: Arc<AtomicBool>,
    /// True while stopping momentarily to checkpoint and re-scale connections.
    pub rescaling: Arc<AtomicBool>,
    /// Signalled once the background task has fully stopped writing to disk.
    pub finished: Arc<Notify>,
    pub limiter: Arc<TokenBucketLimiter>,
    pub queue_id: String,
}

pub struct EngineManager {
    pub active_downloads: Arc<Mutex<HashMap<String, ActiveDownload>>>,
    pub db: Arc<Database>,
    pub queue_running: Arc<AtomicBool>,
    pub running_queues: Arc<Mutex<HashSet<String>>>,
    pub max_concurrent_downloads: Arc<AtomicUsize>,
    pub global_limiter: Arc<TokenBucketLimiter>,
    rescale_lock: Arc<Mutex<()>>,
}

enum FinishKind {
    Completed,
    Paused,
    DiskFull {
        free_bytes: u64,
        required_bytes: u64,
    },
    Failed(String),
}

impl EngineManager {
    pub fn new(db: Arc<Database>) -> Self {
        let settings = db.get_engine_settings().unwrap_or_default().sanitized();
        let initial_global_rate =
            if settings.enable_speed_limiter_on_startup && settings.speed_limiter_mode == "global" {
                settings
                    .global_speed_limit_kb
                    .unwrap_or(0)
                    .saturating_mul(1024)
            } else {
                0
            };
        let scheduler = db.get_scheduler_settings();
        let concurrent = scheduler.max_concurrent_queue;

        Self {
            active_downloads: Arc::new(Mutex::new(HashMap::new())),
            db,
            queue_running: Arc::new(AtomicBool::new(false)),
            running_queues: Arc::new(Mutex::new(HashSet::new())),
            max_concurrent_downloads: Arc::new(AtomicUsize::new(concurrent)),
            global_limiter: Arc::new(TokenBucketLimiter::new(initial_global_rate)),
            rescale_lock: Arc::new(Mutex::new(())),
        }
    }

    /// Reconciles state left behind by a crash or a forced exit. A row still
    /// marked `downloading` has no worker behind it any more, so it is demoted
    /// to `paused` (progress and segment checkpoints are kept) instead of
    /// looking active forever. Any queue configured with `auto_start = true`
    /// is activated automatically and starts processing queued items.
    pub async fn recover_after_restart(self: &Arc<Self>, app: &AppHandle) {
        match self.db.demote_downloading_to_paused() {
            Ok(ids) if !ids.is_empty() => {
                eprintln!(
                    "[Rheow] recovered {} interrupted download(s) as paused",
                    ids.len()
                );
                for id in ids {
                    let _ = app.emit(
                        "download-status-changed",
                        serde_json::json!({
                            "id": id,
                            "status": "paused"
                        }),
                    );
                }
            }
            Ok(_) => {}
            Err(err) => {
                eprintln!("[Rheow] failed to reconcile interrupted downloads: {}", err);
            }
        }

        if let Ok(queues) = self.db.get_queues() {
            let mut started_any = false;
            for q in queues {
                if q.auto_start {
                    let _ = self.db.set_queue_running_state(&q.id, true);
                    self.running_queues.lock().await.insert(q.id.clone());
                    started_any = true;
                }
            }
            if started_any {
                self.queue_running.store(true, Ordering::Relaxed);
                let _ = app.emit("queues-updated", serde_json::json!({}));
            }
        }

        self.process_next_queued(app.clone()).await;
    }

    pub async fn start_queue_by_id(self: &Arc<Self>, app: &AppHandle, queue_id: &str) {
        let qid = if queue_id.trim().is_empty() {
            "main"
        } else {
            queue_id.trim()
        };
        let _ = self.db.set_queue_running_state(qid, true);
        {
            let mut running = self.running_queues.lock().await;
            running.insert(qid.to_string());
            self.queue_running.store(true, Ordering::Relaxed);
        }
        let _ = app.emit(
            "queue-status-changed",
            serde_json::json!({ "queueId": qid, "isRunning": true }),
        );
        let _ = app.emit("queues-updated", serde_json::json!({}));
        self.process_next_queued(app.clone()).await;
    }

    pub async fn pause_queue_by_id(self: &Arc<Self>, app: &AppHandle, queue_id: &str) {
        let qid = if queue_id.trim().is_empty() {
            "main"
        } else {
            queue_id.trim()
        };
        let _ = self.db.set_queue_running_state(qid, false);
        {
            let mut running = self.running_queues.lock().await;
            running.remove(qid);
            self.queue_running.store(!running.is_empty(), Ordering::Relaxed);
        }
        let _ = app.emit(
            "queue-status-changed",
            serde_json::json!({ "queueId": qid, "isRunning": false }),
        );
        let _ = app.emit("queues-updated", serde_json::json!({}));
    }

    pub async fn stop_all_queues(self: &Arc<Self>, app: &AppHandle) -> Result<(), String> {
        {
            let mut running = self.running_queues.lock().await;
            running.clear();
        }
        let _ = self.db.set_all_queues_stopped();
        let res = self.pause_all_downloads(app).await;
        let _ = app.emit("queues-updated", serde_json::json!({}));
        res
    }

    pub fn set_queue_running(&self, running: bool) {
        self.queue_running.store(running, Ordering::Relaxed);
    }

    pub fn is_queue_running(&self) -> bool {
        self.queue_running.load(Ordering::Relaxed)
    }

    pub async fn is_specific_queue_running(&self, queue_id: &str) -> bool {
        let running = self.running_queues.lock().await;
        running.contains(queue_id)
    }

    /// Marks a queue as running in SQLite and in the in-memory active set.
    pub async fn register_running_queue(&self, queue_id: &str) {
        let qid = if queue_id.trim().is_empty() {
            "main"
        } else {
            queue_id.trim()
        };
        let _ = self.db.set_queue_running_state(qid, true);
        {
            let mut running = self.running_queues.lock().await;
            running.insert(qid.to_string());
        }
        self.queue_running.store(true, Ordering::Relaxed);
    }

    /// Keeps in-memory `active_downloads` queue tags consistent when items are
    /// reassigned between queues.
    pub async fn update_active_download_queue(&self, ids: &[String], queue_id: &str) {
        let mut map = self.active_downloads.lock().await;
        for id in ids {
            if let Some(active) = map.get_mut(id) {
                active.queue_id = queue_id.to_string();
            }
        }
    }

    /// Persists scheduler settings and synchronizes the target queue's
    /// `max_concurrent` limit in SQLite so `process_next_queued` enforces it.
    pub fn apply_scheduler_settings(
        &self,
        settings: &SchedulerSettings,
    ) -> Result<SchedulerSettings, String> {
        let sanitized = settings.sanitized();
        self.db
            .save_scheduler_settings(&sanitized)
            .map_err(|e| e.to_string())?;

        let target_qid = if sanitized.target_queue_id.trim().is_empty() {
            "main"
        } else {
            sanitized.target_queue_id.trim()
        };

        let updated = self
            .db
            .update_queue(
                target_qid,
                None,
                Some(sanitized.max_concurrent_queue),
                None,
                None,
            )
            .map_err(|e| e.to_string())?;
        if updated.is_none() && target_qid != "main" {
            let _ = self.db.update_queue(
                "main",
                None,
                Some(sanitized.max_concurrent_queue),
                None,
                None,
            );
        }

        self.set_max_concurrent_downloads(sanitized.max_concurrent_queue);
        Ok(sanitized)
    }

    /// Checks whether a target queue should automatically wake when items are
    /// added or moved into it. If so, ensures the queue is registered as running.
    pub async fn ensure_queue_running_if_auto_or_active(&self, queue_id: &str) -> bool {
        let target = if queue_id.trim().is_empty() {
            "main"
        } else {
            queue_id.trim()
        };
        let queue_meta = self.db.get_queue(target).ok().flatten();
        let auto_start = queue_meta.as_ref().map(|q| q.auto_start).unwrap_or(false);
        let db_running = queue_meta.as_ref().map(|q| q.is_running).unwrap_or(false);
        let mem_running = self.is_specific_queue_running(target).await;

        if auto_start || db_running || mem_running {
            if !mem_running || !db_running {
                self.register_running_queue(target).await;
            }
            true
        } else {
            false
        }
    }

    pub fn set_max_concurrent_downloads(&self, count: usize) {
        self.max_concurrent_downloads
            .store(count.clamp(1, 10), Ordering::Relaxed);
    }

    pub fn get_max_concurrent_downloads(&self) -> usize {
        self.max_concurrent_downloads.load(Ordering::Relaxed)
    }

    pub async fn active_downloads_count(&self) -> usize {
        self.active_downloads.lock().await.len()
    }

    /// Seamlessly checkpoints every active range-capable download, splits
    /// remaining unfinished byte ranges if needed so `target_connections`
    /// workers can download in parallel, persists the new `segment_count`, and
    /// immediately resumes the worker pool without flipping the download to
    /// `paused` in the UI or losing a single downloaded byte.
    pub async fn rescale_active_downloads(self: &Arc<Self>, app: AppHandle) {
        let _guard = self.rescale_lock.lock().await;
        let target_connections = self
            .db
            .get_engine_settings()
            .unwrap_or_default()
            .sanitized()
            .max_connections
            .clamp(1, 32) as usize;

        let active_ids: Vec<String> = {
            let map = self.active_downloads.lock().await;
            map.iter()
                .filter(|(_, active)| !active.cancel_flag.load(Ordering::Relaxed))
                .map(|(id, _)| id.clone())
                .collect()
        };

        for id in active_ids {
            let record = match self.db.get_download_by_id(&id).ok().flatten() {
                Some(r) => r,
                None => continue,
            };

            if !record.supports_range
                || record.total_size <= 0
                || record.status != "downloading"
                || record.segment_count == Some(target_connections as i64)
            {
                continue;
            }

            let handle_opt = {
                let map = self.active_downloads.lock().await;
                if let Some(active) = map.get(&id) {
                    if active.cancel_flag.load(Ordering::Relaxed) {
                        None
                    } else {
                        active.rescaling.store(true, Ordering::SeqCst);
                        active.cancel_flag.store(true, Ordering::SeqCst);
                        Some((
                            active.finished.clone(),
                            active.cancel_flag.clone(),
                            active.rescaling.clone(),
                        ))
                    }
                } else {
                    None
                }
            };

            let Some((finished, old_cancel, old_rescaling)) = handle_opt else {
                continue;
            };

            // Wait until the old worker pool has closed file handles and
            // flushed final byte checkpoints into SQLite.
            loop {
                let fut = finished.notified();
                tokio::pin!(fut);
                fut.as_mut().enable();
                {
                    let map = self.active_downloads.lock().await;
                    match map.get(&id) {
                        Some(active) if Arc::ptr_eq(&active.cancel_flag, &old_cancel) => {}
                        _ => break,
                    }
                }
                fut.await;
            }

            // Abort rescale if the user paused/cancelled or the file finished
            // during the millisecond wind-down.
            if !old_rescaling.load(Ordering::SeqCst) {
                continue;
            }
            let fresh_record = match self.db.get_download_by_id(&id).ok().flatten() {
                Some(r) if r.status == "downloading" && r.supports_range && r.total_size > 0 => r,
                _ => continue,
            };

            // Re-read the latest setting in case the user changed connections
            // again while we waited for checkpoints to flush.
            let latest_connections = self
                .db
                .get_engine_settings()
                .unwrap_or_default()
                .sanitized()
                .max_connections
                .clamp(1, 32) as usize;

            if let Ok(existing) = self.db.get_segments(&id) {
                if !existing.is_empty() {
                    let rebalanced = rebalance_segments_for_connections(
                        &existing,
                        latest_connections,
                        128 * 1024,
                    );
                    if !rebalanced.is_empty() {
                        let _ = self.db.save_segments(&id, &rebalanced);
                    }
                }
            }

            let _ = self
                .db
                .update_segment_count(&id, latest_connections as i64);

            let _ = self
                .start_download(
                    app.clone(),
                    fresh_record.id,
                    fresh_record.url,
                    fresh_record.destination_path,
                    fresh_record.total_size,
                    latest_connections,
                    fresh_record.cookie,
                    fresh_record.referer,
                    fresh_record.etag,
                    fresh_record.last_modified,
                    fresh_record.speed_limit_kb,
                    fresh_record.auth_username,
                    fresh_record.auth_password,
                )
                .await;
        }
    }

    #[allow(dead_code)]
    pub async fn is_active(&self, id: &str) -> bool {
        let map = self.active_downloads.lock().await;
        map.contains_key(id)
    }

    /// Starts a download. If the same id is still winding down after a
    /// pause/cancel, we wait until it has stopped touching the file; if it is
    /// genuinely running we leave it alone.
    #[allow(clippy::too_many_arguments)]
    pub async fn start_download(
        self: &Arc<Self>,
        app: AppHandle,
        id: String,
        url: String,
        destination_path: String,
        total_size: i64,
        segment_count: usize,
        cookie: Option<String>,
        referer: Option<String>,
        etag: Option<String>,
        last_modified: Option<String>,
        speed_limit_kb: Option<i64>,
        auth_username: Option<String>,
        auth_password: Option<String>,
    ) -> Result<(), String> {
        let cancel_flag = Arc::new(AtomicBool::new(false));
        let rescaling = Arc::new(AtomicBool::new(false));
        let finished = Arc::new(Notify::new());
        let initial_rate = speed_limit_kb
            .filter(|&k| k > 0)
            .unwrap_or(0)
            .saturating_mul(1024);
        let limiter = Arc::new(TokenBucketLimiter::new(initial_rate));
        let queue_id = self
            .db
            .get_download_by_id(&id)
            .ok()
            .flatten()
            .map(|r| r.queue_id)
            .unwrap_or_else(|| "main".to_string());

        loop {
            let stopping = {
                let map = self.active_downloads.lock().await;
                match map.get(&id) {
                    Some(active) if !active.cancel_flag.load(Ordering::Relaxed) => {
                        return Ok(()); // Already running.
                    }
                    Some(active) => Some(active.finished.clone()),
                    None => None,
                }
            };

            match stopping {
                Some(notify) => {
                    // Wait for the old task to release the destination file.
                    notify.notified().await;
                }
                None => {
                    let mut map = self.active_downloads.lock().await;
                    if map.contains_key(&id) {
                        continue;
                    }
                    map.insert(
                        id.clone(),
                        ActiveDownload {
                            cancel_flag: cancel_flag.clone(),
                            rescaling: rescaling.clone(),
                            finished: finished.clone(),
                            limiter: limiter.clone(),
                            queue_id: queue_id.clone(),
                        },
                    );
                    break;
                }
            }
        }

        let now_try = chrono::Utc::now().to_rfc3339();
        let try_result = if segment_count > 1 {
            format!("Connecting across {} parallel streams…", segment_count)
        } else {
            "Connecting…".to_string()
        };
        let _ = self
            .db
            .update_status_and_completion(&id, "downloading", None);
        let _ = self
            .db
            .update_download_attempt(&id, &now_try, Some(&try_result));
        let _ = app.emit(
            "download-status-changed",
            serde_json::json!({
                "id": &id,
                "status": "downloading",
                "segment_count": segment_count,
                "last_try_at": &now_try,
                "last_result": &try_result,
            }),
        );

        let db_clone = self.db.clone();
        let app_clone = app.clone();
        let download_id = id.clone();
        let self_clone = self.clone();
        let task_limiter = limiter.clone();
        let global_limiter = self.global_limiter.clone();
        let task_rescaling = rescaling.clone();

        tokio::spawn(async move {
            let result = execute_download(
                &app_clone,
                db_clone.clone(),
                &download_id,
                url,
                PathBuf::from(destination_path),
                total_size,
                segment_count,
                cookie,
                referer,
                etag,
                last_modified,
                auth_username,
                auth_password,
                task_limiter,
                global_limiter,
                cancel_flag,
                task_rescaling.clone(),
            )
            .await;

            if let Err(err) = result {
                eprintln!("[Rheow] download {} aborted: {}", download_id, err);

                // Only surface the failure if the task did not already settle
                // into a terminal state, is not rescaling, and the row still exists.
                if !task_rescaling.load(Ordering::SeqCst) {
                    let current = db_clone
                        .get_download_by_id(&download_id)
                        .ok()
                        .flatten()
                        .map(|r| r.status);

                    if let Some(status) = current {
                        if status != "error"
                            && status != "paused"
                            && status != "cancelled"
                            && status != "completed"
                        {
                            let _ = db_clone.update_status(&download_id, "error");
                            let _ = db_clone.update_download_result(&download_id, Some(&err));
                            let _ = app_clone.emit(
                                "download-status-changed",
                                serde_json::json!({
                                    "id": download_id.clone(),
                                    "status": "error",
                                    "error": err,
                                    "last_result": err,
                                }),
                            );
                        }
                    }
                }
            }

            {
                let mut map = self_clone.active_downloads.lock().await;
                map.remove(&download_id);
            }
            finished.notify_waiters();
            finished.notify_one();

            // Pick up the next queued item now that a slot is free (skip while
            // rescaling because the same download immediately reclaims its slot).
            if !task_rescaling.load(Ordering::SeqCst) {
                let q_engine = self_clone.clone();
                let q_app = app_clone.clone();
                tokio::spawn(async move {
                    q_engine.process_next_queued(q_app).await;
                });
            }
        });

        Ok(())
    }

    pub async fn pause_download(self: &Arc<Self>, app: &AppHandle, id: &str) -> Result<(), String> {
        {
            let map = self.active_downloads.lock().await;
            if let Some(active) = map.get(id) {
                active.rescaling.store(false, Ordering::SeqCst);
                active.cancel_flag.store(true, Ordering::Relaxed);
            }
        }
        let _ = self.db.update_status(id, "paused");
        let _ = self.db.update_progress(id, -1, 0.0, 0);
        let _ = self.db.update_download_result(id, Some("Paused by user"));
        let _ = app.emit(
            "download-status-changed",
            serde_json::json!({
                "id": id,
                "status": "paused",
                "last_result": "Paused by user",
            }),
        );

        let self_clone = self.clone();
        let app_clone = app.clone();
        tokio::spawn(async move {
            self_clone.process_next_queued(app_clone).await;
        });

        Ok(())
    }

    pub async fn resume_download(
        self: &Arc<Self>,
        app: &AppHandle,
        id: &str,
    ) -> Result<(), String> {
        let record = self
            .db
            .get_download_by_id(id)
            .map_err(|e| e.to_string())?
            .ok_or_else(|| "Download not found".to_string())?;

        if record.status == "completed" {
            return Err("Download already completed".to_string());
        }

        let engine = self.clone();
        let app_clone = app.clone();
        let download_id = id.to_string();
        let url = record.url.clone();
        let destination_path = record.destination_path.clone();
        let total_size = record.total_size;
        let etag = record.etag.clone();
        let last_modified = record.last_modified.clone();
        let cookie = record.cookie.clone();
        let referer = record.referer.clone();
        let speed_limit_kb = record.speed_limit_kb;
        let segment_count = record.segment_count.unwrap_or(8) as usize;
        let auth_username = record.auth_username.clone();
        let auth_password = record.auth_password.clone();

        tokio::spawn(async move {
            let _ = engine
                .start_download(
                    app_clone,
                    download_id,
                    url,
                    destination_path,
                    total_size,
                    segment_count,
                    cookie,
                    referer,
                    etag,
                    last_modified,
                    speed_limit_kb,
                    auth_username,
                    auth_password,
                )
                .await;
        });

        Ok(())
    }

    /// Resumes every requested download right away, exactly like clicking
    /// Resume on a single row. Bulk resume must not go through the queue: the
    /// queue worker is idle unless the user starts it, so routed items would
    /// sit in `queued` forever instead of downloading.
    pub async fn resume_downloads(
        self: &Arc<Self>,
        app: &AppHandle,
        ids: Vec<String>,
    ) -> Result<(), String> {
        for id in ids {
            match self.resume_download(app, &id).await {
                Ok(()) => {}
                // Completed rows have nothing left to resume, so they are
                // skipped silently. Anything else is worth surfacing.
                Err(err) if err == "Download already completed" => {}
                Err(err) => eprintln!("[Rheow] failed to resume {}: {}", id, err),
            }
        }

        Ok(())
    }

    pub async fn cancel_download(
        self: &Arc<Self>,
        app: &AppHandle,
        id: &str,
    ) -> Result<(), String> {
        {
            let map = self.active_downloads.lock().await;
            if let Some(active) = map.get(id) {
                active.rescaling.store(false, Ordering::SeqCst);
                active.cancel_flag.store(true, Ordering::Relaxed);
            }
        }
        let _ = self.db.update_status(id, "cancelled");
        let _ = self.db.update_progress(id, -1, 0.0, 0);
        let _ = self
            .db
            .update_download_result(id, Some("Download cancelled by user"));
        let _ = app.emit(
            "download-status-changed",
            serde_json::json!({
                "id": id,
                "status": "cancelled",
                "last_result": "Download cancelled by user",
            }),
        );

        let self_clone = self.clone();
        let app_clone = app.clone();
        tokio::spawn(async move {
            self_clone.process_next_queued(app_clone).await;
        });

        Ok(())
    }

    pub async fn delete_download(
        self: &Arc<Self>,
        app: &AppHandle,
        id: &str,
        delete_file: bool,
    ) -> Result<(), String> {
        let stopping = {
            let map = self.active_downloads.lock().await;
            if let Some(active) = map.get(id) {
                active.rescaling.store(false, Ordering::SeqCst);
                active.cancel_flag.store(true, Ordering::Relaxed);
                Some(active.finished.clone())
            } else {
                None
            }
        };
        if let Some(finished) = stopping {
            let _ = tokio::time::timeout(
                tokio::time::Duration::from_millis(1500),
                finished.notified(),
            )
            .await;
        }
        if delete_file {
            if let Ok(Some(record)) = self.db.get_download_by_id(id) {
                let clean_path = record.destination_path.trim().replace('/', "\\");
                if let Ok(p) = prealloc::validate_destination_path(std::path::Path::new(&clean_path))
                {
                    if p.exists() {
                        let mut removed = false;
                        for _ in 0..10 {
                            if let Ok(metadata) = std::fs::metadata(&p) {
                                let mut perms = metadata.permissions();
                                if perms.readonly() {
                                    perms.set_readonly(false);
                                    let _ = std::fs::set_permissions(&p, perms);
                                }
                            }
                            if std::fs::remove_file(&p).is_ok() || !p.exists() {
                                removed = true;
                                break;
                            }
                            tokio::time::sleep(tokio::time::Duration::from_millis(50)).await;
                        }
                        if !removed && p.exists() {
                            log::warn!("Failed to delete physical destination file: {}", clean_path);
                        }
                    }
                } else {
                    log::warn!(
                        "Refused to delete invalid destination path for download {}: {}",
                        id,
                        clean_path
                    );
                }
            }
        }
        let _ = self.db.delete_download(id);
        let _ = app.emit(
            "download-status-changed",
            serde_json::json!({
                "id": id,
                "status": "deleted"
            }),
        );

        let self_clone = self.clone();
        let app_clone = app.clone();
        tokio::spawn(async move {
            self_clone.process_next_queued(app_clone).await;
        });

        Ok(())
    }

    pub async fn redownload(self: &Arc<Self>, app: &AppHandle, id: &str) -> Result<(), String> {
        let stopping = {
            let map = self.active_downloads.lock().await;
            if let Some(active) = map.get(id) {
                active.rescaling.store(false, Ordering::SeqCst);
                active.cancel_flag.store(true, Ordering::Relaxed);
                Some(active.finished.clone())
            } else {
                None
            }
        };
        if let Some(finished) = stopping {
            let _ = tokio::time::timeout(
                tokio::time::Duration::from_millis(1500),
                finished.notified(),
            )
            .await;
        }

        let record = self
            .db
            .get_download_by_id(id)
            .map_err(|e| e.to_string())?
            .ok_or_else(|| "Download not found".to_string())?;

        if let Ok(p) =
            prealloc::validate_destination_path(std::path::Path::new(&record.destination_path))
        {
            if p.exists() {
                let _ = std::fs::remove_file(p);
            }
        }

        self.db
            .reset_for_redownload(id)
            .map_err(|e| e.to_string())?;

        let _ = app.emit(
            "download-status-changed",
            serde_json::json!({
                "id": id,
                "status": "queued",
                "downloaded_bytes": 0,
                "progress": 0,
                "speed": 0,
                "eta": "Queued"
            }),
        );

        // Start the fresh download immediately. Going through the queue would
        // leave it parked whenever the queue worker is idle.
        self.resume_download(app, id).await
    }

    pub async fn pause_all_downloads(self: &Arc<Self>, app: &AppHandle) -> Result<(), String> {
        self.queue_running.store(false, Ordering::Relaxed);
        self.running_queues.lock().await.clear();
        let _ = self.db.set_all_queues_stopped();

        let active_ids: Vec<String> = {
            let map = self.active_downloads.lock().await;
            for active in map.values() {
                active.rescaling.store(false, Ordering::SeqCst);
                active.cancel_flag.store(true, Ordering::Relaxed);
            }
            map.keys().cloned().collect()
        };

        let all_downloads = self.db.get_all_downloads().unwrap_or_default();
        for item in all_downloads {
            if item.status == "downloading" || active_ids.contains(&item.id) {
                if item.status == "cancelled" {
                    continue;
                }
                let _ = self.db.update_status(&item.id, "paused");
                let _ = self.db.update_progress(&item.id, -1, 0.0, 0);
                let _ = app.emit(
                    "download-status-changed",
                    serde_json::json!({
                        "id": item.id,
                        "status": "paused"
                    }),
                );
            }
        }

        Ok(())
    }

    pub async fn set_download_speed_limit(
        &self,
        id: &str,
        speed_limit_kb: Option<i64>,
    ) -> Result<(), String> {
        let rate_bytes = match speed_limit_kb {
            Some(kb) if kb > 0 => kb.saturating_mul(1024),
            _ => 0,
        };

        {
            let map = self.active_downloads.lock().await;
            if let Some(active) = map.get(id) {
                active.limiter.set_rate(rate_bytes);
            }
        }

        self.db
            .update_speed_limit(id, speed_limit_kb)
            .map_err(|e| e.to_string())?;

        Ok(())
    }

    pub async fn resume_all_downloads(self: &Arc<Self>, app: &AppHandle) -> Result<(), String> {
        let mut queues_to_wake: HashSet<String> = HashSet::new();
        queues_to_wake.insert("main".to_string());

        // Turn paused and cancelled items back into queued items so the queue
        // worker processes them across all queues.
        let resumable_items = self.db.get_paused_downloads().unwrap_or_default();
        for item in resumable_items {
            let qid = if item.queue_id.trim().is_empty() {
                "main".to_string()
            } else {
                item.queue_id.trim().to_string()
            };
            queues_to_wake.insert(qid);
            let _ = self.db.update_status(&item.id, "queued");
            let _ = app.emit(
                "download-status-changed",
                serde_json::json!({
                    "id": item.id,
                    "status": "queued"
                }),
            );
        }

        // Also wake any custom queue that already has queued items waiting.
        if let Ok(queued_items) = self.db.get_next_queued_downloads(10_000) {
            for item in queued_items {
                let qid = if item.queue_id.trim().is_empty() {
                    "main".to_string()
                } else {
                    item.queue_id.trim().to_string()
                };
                queues_to_wake.insert(qid);
            }
        }

        self.queue_running.store(true, Ordering::Relaxed);
        {
            let mut running = self.running_queues.lock().await;
            for qid in &queues_to_wake {
                running.insert(qid.clone());
            }
        }
        for qid in &queues_to_wake {
            let _ = self.db.set_queue_running_state(qid, true);
        }
        let _ = app.emit("queues-updated", serde_json::json!({}));

        let self_clone = self.clone();
        let app_clone = app.clone();
        tokio::spawn(async move {
            self_clone.process_next_queued(app_clone).await;
        });

        Ok(())
    }

    pub fn process_next_queued(
        self: &Arc<Self>,
        app: AppHandle,
    ) -> std::pin::Pin<Box<dyn std::future::Future<Output = ()> + Send>> {
        let this = self.clone();
        Box::pin(async move {
            let running_ids: Vec<String> = {
                let mut set = this.running_queues.lock().await;
                if set.is_empty() && this.queue_running.load(Ordering::Relaxed) {
                    set.insert("main".to_string());
                }
                set.iter().cloned().collect()
            };

            if running_ids.is_empty() && !this.queue_running.load(Ordering::Relaxed) {
                return;
            }

            let active_per_queue: HashMap<String, usize> = {
                let map = this.active_downloads.lock().await;
                let mut counts: HashMap<String, usize> = HashMap::new();
                for active in map.values() {
                    *counts.entry(active.queue_id.clone()).or_insert(0) += 1;
                }
                counts
            };

            for qid in running_ids {
                let queue_meta = this.db.get_queue(&qid).ok().flatten();
                let (max_concurrent, order) = match queue_meta {
                    Some(q) => (q.max_concurrent, q.download_order),
                    None => (
                        this.max_concurrent_downloads.load(Ordering::Relaxed),
                        "fifo".to_string(),
                    ),
                };

                let active_count = active_per_queue.get(&qid).copied().unwrap_or(0);
                if active_count >= max_concurrent {
                    continue;
                }

                let slots = max_concurrent - active_count;
                let next_items = match this.db.get_next_queued_for_queue(&qid, slots, &order) {
                    Ok(items) => items,
                    Err(_) => continue,
                };

                for record in next_items {
                    let engine = this.clone();
                    let app_clone = app.clone();
                    let download_id = record.id.clone();
                    let url = record.url.clone();
                    let destination_path = record.destination_path.clone();
                    let total_size = record.total_size;
                    let etag = record.etag.clone();
                    let last_modified = record.last_modified.clone();
                    let cookie = record.cookie.clone();
                    let referer = record.referer.clone();
                    let speed_limit_kb = record.speed_limit_kb;
                    let segment_count = record.segment_count.unwrap_or(8) as usize;
                    let auth_username = record.auth_username.clone();
                    let auth_password = record.auth_password.clone();

                    tokio::spawn(async move {
                        let _ = engine
                            .start_download(
                                app_clone,
                                download_id,
                                url,
                                destination_path,
                                total_size,
                                segment_count,
                                cookie,
                                referer,
                                etag,
                                last_modified,
                                speed_limit_kb,
                                auth_username,
                                auth_password,
                            )
                            .await;
                    });
                }
            }
        })
    }
}

/// Runs one download to a terminal state. Returns `Err` only for unexpected
/// setup failures; expected outcomes (completed/paused/error) are persisted and
/// emitted here.
#[allow(clippy::too_many_arguments)]
async fn execute_download(
    app: &AppHandle,
    db: Arc<Database>,
    id: &str,
    url: String,
    path: PathBuf,
    total_size: i64,
    segment_count: usize,
    cookie: Option<String>,
    referer: Option<String>,
    etag: Option<String>,
    last_modified: Option<String>,
    auth_username: Option<String>,
    auth_password: Option<String>,
    limiter: Arc<TokenBucketLimiter>,
    global_limiter: Arc<TokenBucketLimiter>,
    cancel_flag: Arc<AtomicBool>,
    rescaling: Arc<AtomicBool>,
) -> Result<(), String> {
    let settings = db.get_engine_settings().unwrap_or_default().sanitized();
    let connect_timeout = settings.connect_timeout();
    let max_retries = settings.retry_limit();
    let preallocate = settings.preallocate_disk_space;

    let path = prealloc::validate_destination_path(&path)?;

    let client = reqwest::Client::builder()
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Rheow/1.0")
        .connect_timeout(connect_timeout)
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|e| e.to_string())?;

    let limiter_clone = limiter.clone();
    let global_limiter_clone = global_limiter.clone();

    // ------------------------------------------------------------------
    // 1. Refresh remote metadata and validate any saved resume checkpoints.
    // ------------------------------------------------------------------
    let stored_total_size = total_size;
    let stored_etag = etag.clone();
    let stored_last_modified = last_modified.clone();
    let stored_supports_range = db
        .get_download_by_id(id)
        .ok()
        .flatten()
        .map(|r| r.supports_range)
        .unwrap_or(true);

    let probe = probe::probe_url_with_timeout(
        &url,
        cookie.as_deref(),
        referer.as_deref(),
        auth_username.as_deref(),
        auth_password.as_deref(),
        connect_timeout.as_secs(),
    )
    .await
    .ok();

    if cancel_flag.load(Ordering::Relaxed) {
        return Ok(());
    }

    let mut total_size = total_size;
    let mut supports_range = stored_supports_range;

    if let Some(probe) = &probe {
        supports_range = probe.supports_range;
        let _ = db.update_supports_range(id, supports_range);
        if probe.total_size > 0 {
            total_size = probe.total_size;
        }
    }

    let probed_etag = probe.as_ref().and_then(|p| p.etag.clone());
    let probed_last_modified = probe.as_ref().and_then(|p| p.last_modified.clone());

    let etag = probed_etag.clone().or(stored_etag.clone());
    let last_modified = probed_last_modified
        .clone()
        .or(stored_last_modified.clone());

    let mut existing_segments = db.get_segments(id).unwrap_or_default();

    if !existing_segments.is_empty() {
        let file_missing = !path.exists();
        let highest_written = existing_segments
            .iter()
            .map(|seg| seg.current_offset.max(0) as u64)
            .max()
            .unwrap_or(0);
        let file_size_mismatch = if file_missing {
            true
        } else {
            match std::fs::metadata(&path) {
                Ok(_meta) if total_size <= 0 => false,
                Ok(meta) if preallocate => meta.len() != total_size as u64,
                // Without preallocation the file only grows as far as the
                // furthest written byte, so require that the checkpointed data
                // still fits inside the existing file.
                Ok(meta) => meta.len() > total_size as u64 || meta.len() < highest_written,
                Err(_) => true,
            }
        };

        let resume_valid = resume_check(
            stored_total_size,
            stored_etag.as_deref(),
            stored_last_modified.as_deref(),
            probe.is_some(),
            total_size,
            probed_etag.as_deref(),
            probed_last_modified.as_deref(),
            !file_size_mismatch,
            settings.validate_resume_headers,
        );

        if !resume_valid {
            eprintln!(
                "[Rheow] resume for {} rejected (stored size {}, probed size {}, file valid {}); restarting from zero",
                id, stored_total_size, total_size, !file_size_mismatch
            );
            let _ = db.save_segments(id, &[]);
            existing_segments.clear();
        }
    }

    // A server without Range support cannot honour byte offsets, so any saved
    // checkpoints are useless. Start over with a single stream.
    if !supports_range && !existing_segments.is_empty() {
        eprintln!(
            "[Rheow] server for {} does not support ranges; discarding resume checkpoints",
            id
        );
        let _ = db.save_segments(id, &[]);
        existing_segments.clear();
    }

    let _ = db.update_metadata(id, total_size, etag.clone(), last_modified.clone());

    if existing_segments.is_empty() {
        if let Err(e) = prealloc::create_destination(&path, total_size, preallocate) {
            if crate::disk::is_disk_full_error(&e) {
                let free = crate::disk::get_free_disk_space_for_path(&path).unwrap_or(0);
                finish_download(
                    app,
                    &db,
                    id,
                    FinishKind::DiskFull {
                        free_bytes: free,
                        required_bytes: total_size.max(0) as u64,
                    },
                    total_size,
                    0,
                    Vec::new(),
                );
                return Ok(());
            }
            return Err(format!(
                "Failed to prepare destination file {}: {}",
                path.display(),
                e
            ));
        }
    } else {
        if let Err(e) = prealloc::ensure_destination(&path, total_size, preallocate) {
            if crate::disk::is_disk_full_error(&e) {
                let free = crate::disk::get_free_disk_space_for_path(&path).unwrap_or(0);
                let highest: i64 = existing_segments
                    .iter()
                    .map(|s| s.current_offset.saturating_sub(s.start_offset).max(0))
                    .sum();
                let segs = existing_segments
                    .iter()
                    .map(|s| SegmentState {
                        id: s.segment_index as usize,
                        segment_index: s.segment_index as usize,
                        start_offset: s.start_offset as u64,
                        end_offset: s.end_offset as u64,
                        current_offset: s.current_offset as u64,
                        is_completed: s.current_offset > s.end_offset,
                        progress_percentage: 0.0,
                    })
                    .collect();
                finish_download(
                    app,
                    &db,
                    id,
                    FinishKind::DiskFull {
                        free_bytes: free,
                        required_bytes: (total_size.max(0) as u64).saturating_sub(highest as u64),
                    },
                    total_size,
                    highest,
                    segs,
                );
                return Ok(());
            }
            return Err(format!(
                "Failed to open destination file {}: {}",
                path.display(),
                e
            ));
        }
    }

    // ------------------------------------------------------------------
    // 2. Unknown size: the only correct strategy is a single sequential GET.
    // ------------------------------------------------------------------
    if total_size <= 0 {
        let _ = db.update_supports_range(id, false);
        return run_single_stream(
            app,
            db,
            id,
            &url,
            &path,
            &client,
            cookie,
            referer,
            etag,
            last_modified,
            auth_username,
            auth_password,
            limiter_clone,
            global_limiter_clone,
            max_retries,
            cancel_flag,
        )
        .await;
    }

    // ------------------------------------------------------------------
    // 3. Known size: split into verified byte ranges.
    // ------------------------------------------------------------------
    let requested_connections = if segment_count > 0 {
        segment_count
    } else {
        settings.max_connections as usize
    };
    let connections = if supports_range {
        requested_connections.min(total_size as usize).max(1)
    } else {
        1
    };

    let (tx, mut rx) = mpsc::channel::<SegmentProgressUpdate>(256);

    let mut segment_atoms: Vec<Arc<AtomicU64>> = Vec::new();
    let mut segment_configs: Vec<SegmentConfig> = Vec::new();
    let mut initial_downloaded: i64 = 0;

    if !existing_segments.is_empty() {
        // Resume from saved SQLite segment checkpoints.
        for seg in &existing_segments {
            let start = seg.start_offset as u64;
            let end = seg.end_offset as u64;
            let cur = (seg.current_offset as u64).min(end + 1);
            if cur > start {
                initial_downloaded += (cur - start) as i64;
            }

            segment_atoms.push(Arc::new(AtomicU64::new(cur)));
            segment_configs.push(SegmentConfig {
                index: seg.segment_index as usize,
                start_offset: start,
                end_offset: end,
            });
        }
    } else {
        // Fresh download: split into chunks according to configured segmentation mode.
        let mut init_db_segments = Vec::new();

        for (index, start, end) in
            plan_chunks_for_mode(total_size as u64, connections, &settings.segmentation_mode)
        {
            init_db_segments.push((index, start, end, start, false));
            segment_atoms.push(Arc::new(AtomicU64::new(start)));
            segment_configs.push(SegmentConfig {
                index,
                start_offset: start,
                end_offset: end,
            });
        }

        let _ = db.save_segments(id, &init_db_segments);
    }

    if segment_configs.is_empty() {
        return Err("No byte ranges could be generated for this download".to_string());
    }

    // Snapshot the ranges for progress reporting and final verification.
    let configs_snapshot = segment_configs.clone();
    let atoms_snapshot = segment_atoms.clone();

    // Multi-region strided work-stealing pool: each worker starts in its own
    // byte region AND modulo-N lane so all N connections download independent
    // byte ranges concurrently, then fast workers steal remaining chunks from
    // slower workers once their own lane finishes.
    let completed_flags: Vec<bool> = segment_configs
        .iter()
        .enumerate()
        .map(|(idx, cfg)| segment_atoms[idx].load(Ordering::Relaxed) > cfg.end_offset)
        .collect();
    let shared_configs = Arc::new(segment_configs);
    let shared_atoms = Arc::new(segment_atoms);
    let worker_count = connections.min(shared_configs.len()).max(1);
    let scheduler = Arc::new(ChunkScheduler::new_with_completed(
        shared_configs.len(),
        worker_count,
        &completed_flags,
    ));

    // Emit initial live segments immediately so the UI shows accurate segment
    // lanes and range support right away without waiting for the first 250ms tick.
    emit_progress(
        app,
        id,
        total_size,
        initial_downloaded,
        0.0,
        "--:--:--".to_string(),
        "downloading",
        build_segment_states(&configs_snapshot, &atoms_snapshot),
        None,
        Some(supports_range),
        Some(connections),
    );

    let mut worker_handles = Vec::new();
    for worker_id in 0..worker_count {
        let worker_client = client.clone();
        let worker_url = url.clone();
        let worker_path = path.clone();
        let worker_cancel = cancel_flag.clone();
        let worker_cookie = cookie.clone();
        let worker_referer = referer.clone();
        let worker_etag = etag.clone();
        let worker_auth_username = auth_username.clone();
        let worker_auth_password = auth_password.clone();
        let worker_limiter = limiter_clone.clone();
        let worker_global_limiter = global_limiter_clone.clone();
        let worker_tx = tx.clone();
        let worker_configs = shared_configs.clone();
        let worker_atoms = shared_atoms.clone();
        let worker_scheduler = scheduler.clone();

        worker_handles.push(tokio::spawn(async move {
            while let Some(idx) = worker_scheduler.claim_next(worker_id) {
                if worker_cancel.load(Ordering::Relaxed) {
                    break;
                }

                let cfg = worker_configs[idx].clone();
                let atom = worker_atoms[idx].clone();

                run_segment_worker(
                    worker_client.clone(),
                    worker_url.clone(),
                    worker_path.clone(),
                    cfg,
                    atom,
                    worker_cancel.clone(),
                    worker_cookie.clone(),
                    worker_referer.clone(),
                    worker_etag.clone(),
                    worker_auth_username.clone(),
                    worker_auth_password.clone(),
                    max_retries,
                    Some(worker_limiter.clone()),
                    Some(worker_global_limiter.clone()),
                    worker_tx.clone(),
                )
                .await?;
            }
            Ok(())
        }));
    }

    drop(tx); // Close the original sender so rx ends once every worker is done.

    let mut last_calc_time = Instant::now();
    let mut last_save_time = Instant::now();
    let mut last_calc_bytes: i64 = initial_downloaded;
    let mut downloaded_bytes: i64 = initial_downloaded;
    let mut smoothed_speed: f64 = 0.0;

    while let Some(update) = rx.recv().await {
        downloaded_bytes += update.bytes_read as i64;
        let elapsed = last_calc_time.elapsed().as_secs_f64();

        if elapsed < 0.25 {
            continue;
        }

        let delta_bytes = downloaded_bytes - last_calc_bytes;
        let instant_speed = (delta_bytes as f64) / elapsed;
        smoothed_speed = if smoothed_speed <= 0.0 {
            instant_speed
        } else {
            smoothed_speed * 0.70 + instant_speed * 0.30
        };
        let current_speed = smoothed_speed;
        last_calc_bytes = downloaded_bytes;
        last_calc_time = Instant::now();

        let remaining_sec = if current_speed > 0.0 && total_size > downloaded_bytes {
            ((total_size - downloaded_bytes) as f64 / current_speed) as u64
        } else {
            0
        };

        let eta = if remaining_sec > 0 {
            format_eta(remaining_sec)
        } else {
            "--:--:--".to_string()
        };

        emit_progress(
            app,
            id,
            total_size,
            downloaded_bytes,
            current_speed,
            eta,
            "downloading",
            build_segment_states(&configs_snapshot, &atoms_snapshot),
            None,
            Some(supports_range),
            Some(connections),
        );

        // Periodic checkpoint save every 2 seconds.
        if last_save_time.elapsed().as_secs() >= 2 {
            save_segment_checkpoints(&db, id, &configs_snapshot, &atoms_snapshot);
            let _ = db.update_progress(id, downloaded_bytes, current_speed, remaining_sec as i64);
            last_save_time = Instant::now();
        }
    }

    // ------------------------------------------------------------------
    // 4. Verify every worker actually delivered its full byte range.
    // ------------------------------------------------------------------
    let mut errors = Vec::new();
    let mut has_disk_full = false;
    for handle in worker_handles {
        match handle.await {
            Ok(Ok(())) => {}
            Ok(Err(WorkerError::DiskFull(err))) => {
                has_disk_full = true;
                errors.push(err);
            }
            Ok(Err(WorkerError::Other(err))) => errors.push(err),
            Err(err) => errors.push(format!("Segment worker crashed: {}", err)),
        }
    }

    for (idx, cfg) in configs_snapshot.iter().enumerate() {
        let cur = atoms_snapshot[idx].load(Ordering::Relaxed);
        if cur <= cfg.end_offset {
            errors.push(format!(
                "Segment {} stopped at byte {} of {}",
                cfg.index,
                cur,
                cfg.end_offset + 1
            ));
        }
    }

    let actual_downloaded: i64 = configs_snapshot
        .iter()
        .enumerate()
        .map(|(idx, cfg)| {
            atoms_snapshot[idx]
                .load(Ordering::Relaxed)
                .saturating_sub(cfg.start_offset) as i64
        })
        .sum();

    save_segment_checkpoints(&db, id, &configs_snapshot, &atoms_snapshot);

    let cancelled = cancel_flag.load(Ordering::Relaxed);
    let is_rescaling = rescaling.load(Ordering::SeqCst);
    let segments = build_segment_states(&configs_snapshot, &atoms_snapshot);

    if is_rescaling && !errors.is_empty() && !has_disk_full {
        let _ = db.update_progress(id, actual_downloaded.max(0), smoothed_speed, 0);
        return Ok(());
    }

    let kind = if errors.is_empty() {
        FinishKind::Completed
    } else if has_disk_full {
        let free = crate::disk::get_free_disk_space_for_path(&path).unwrap_or(0);
        let remaining_needed = (total_size.max(0) as u64).saturating_sub(actual_downloaded.max(0) as u64);
        FinishKind::DiskFull {
            free_bytes: free,
            required_bytes: remaining_needed,
        }
    } else if cancelled {
        FinishKind::Paused
    } else {
        FinishKind::Failed(errors.join("; "))
    };

    finish_download(app, &db, id, kind, total_size, actual_downloaded, segments);
    Ok(())
}

/// Failure classification for the sequential path. A stream that dies halfway
/// cannot be resumed without Range support, so a retry always restarts from
/// byte zero.
enum StreamFailure {
    Retryable(String),
    Fatal(String),
    DiskFull(String),
}

/// Sequential download for responses without a usable `Content-Length`.
/// Transient failures (connection drops, 5xx, truncated body) restart the
/// stream from scratch, honouring `max_retries`.
#[allow(clippy::too_many_arguments)]
async fn run_single_stream(
    app: &AppHandle,
    db: Arc<Database>,
    id: &str,
    url: &str,
    path: &PathBuf,
    client: &reqwest::Client,
    cookie: Option<String>,
    referer: Option<String>,
    etag: Option<String>,
    last_modified: Option<String>,
    auth_username: Option<String>,
    auth_password: Option<String>,
    limiter: Arc<TokenBucketLimiter>,
    global_limiter: Arc<TokenBucketLimiter>,
    max_retries: u32,
    cancel_flag: Arc<AtomicBool>,
) -> Result<(), String> {
    let attempts = max_retries.min(50) + 1;
    let mut last_error = String::new();

    for attempt in 0..attempts {
        if cancel_flag.load(Ordering::Relaxed) {
            return Ok(());
        }

        match run_single_stream_once(
            app,
            &db,
            id,
            url,
            path,
            client,
            cookie.as_deref(),
            referer.as_deref(),
            etag.as_deref(),
            last_modified.as_deref(),
            auth_username.as_deref(),
            auth_password.as_deref(),
            Some(&limiter),
            Some(&global_limiter),
            &cancel_flag,
        )
        .await
        {
            Ok(()) => return Ok(()),
            Err(StreamFailure::DiskFull(_message)) => {
                let free = crate::disk::get_free_disk_space_for_path(path).unwrap_or(0);
                let current_len = std::fs::metadata(path).map(|m| m.len()).unwrap_or(0);
                finish_download(
                    app,
                    &db,
                    id,
                    FinishKind::DiskFull {
                        free_bytes: free,
                        required_bytes: 0,
                    },
                    0,
                    current_len as i64,
                    Vec::new(),
                );
                return Ok(());
            }
            Err(StreamFailure::Fatal(message)) => return Err(message),
            Err(StreamFailure::Retryable(message)) => {
                last_error = message;

                if attempt + 1 >= attempts {
                    break;
                }

                // Restart cleanly: drop the partial bytes and reset the row so
                // the UI does not show progress from an abandoned attempt.
                if let Ok(file) = File::options().write(true).open(path) {
                    let _ = file.set_len(0);
                }
                let _ = db.update_progress(id, 0, 0.0, 0);

                // 250ms, 500ms, 1s, 2s, then 4s between attempts.
                let delay_ms = 250u64.saturating_mul(1u64 << attempt.min(4)).min(4000);
                tokio::time::sleep(std::time::Duration::from_millis(delay_ms)).await;
            }
        }
    }

    Err(format!(
        "{} (gave up after {} attempts)",
        last_error, attempts
    ))
}

#[allow(clippy::too_many_arguments)]
async fn run_single_stream_once(
    app: &AppHandle,
    db: &Arc<Database>,
    id: &str,
    url: &str,
    path: &PathBuf,
    client: &reqwest::Client,
    cookie: Option<&str>,
    referer: Option<&str>,
    etag: Option<&str>,
    last_modified: Option<&str>,
    auth_username: Option<&str>,
    auth_password: Option<&str>,
    limiter: Option<&TokenBucketLimiter>,
    global_limiter: Option<&TokenBucketLimiter>,
    cancel_flag: &AtomicBool,
) -> Result<(), StreamFailure> {
    let headers = HeaderMap::new();
    let req_opts = net::SafeRequestOptions {
        method: reqwest::Method::GET,
        headers: &headers,
        cookie,
        referer,
        auth_username,
        auth_password,
        max_redirects: 10,
        enforce_same_host: None,
        block_non_public_initial: false,
    };

    let resp = net::send_with_safe_redirects(client, url, &req_opts)
        .await
        .map_err(|e| {
            if e.is_policy() {
                StreamFailure::Fatal(format!("Request blocked by redirect policy: {}", e))
            } else {
                StreamFailure::Retryable(format!("Request failed: {}", e))
            }
        })?;

    if !resp.status().is_success() {
        let status = resp.status();
        let message = format!("Server returned HTTP {}", status);
        return Err(
            if status.is_server_error()
                || status == reqwest::StatusCode::REQUEST_TIMEOUT
                || status == reqwest::StatusCode::TOO_MANY_REQUESTS
            {
                StreamFailure::Retryable(message)
            } else {
                StreamFailure::Fatal(message)
            },
        );
    }

    let declared_total = resp
        .content_length()
        .and_then(|len| i64::try_from(len).ok())
        .unwrap_or(0);

    let mut file = File::create(path).map_err(|e| {
        if crate::disk::is_disk_full_error(&e) {
            StreamFailure::DiskFull(format!("Disk full creating destination file: {}", e))
        } else {
            StreamFailure::Fatal(format!(
                "Failed to create destination file {}: {}",
                path.display(),
                e
            ))
        }
    })?;

    let mut stream = resp.bytes_stream();
    let mut downloaded: i64 = 0;
    let mut last_calc_time = Instant::now();
    let mut last_save_time = Instant::now();
    let mut last_calc_bytes: i64 = 0;
    let mut smoothed_speed: f64 = 0.0;

    while let Some(chunk_result) = stream.next().await {
        if cancel_flag.load(Ordering::Relaxed) {
            break;
        }

        let chunk =
            chunk_result.map_err(|e| StreamFailure::Retryable(format!("Stream error: {}", e)))?;
        if let Some(gl) = global_limiter {
            gl.consume_with_cancel(chunk.len(), Some(cancel_flag)).await;
        }
        if let Some(l) = limiter {
            l.consume_with_cancel(chunk.len(), Some(cancel_flag)).await;
        }

        file.write_all(&chunk).map_err(|e| {
            if crate::disk::is_disk_full_error(&e) {
                StreamFailure::DiskFull(format!("Disk full: {}", e))
            } else {
                StreamFailure::Retryable(format!("Disk write error: {}", e))
            }
        })?;
        downloaded += chunk.len() as i64;

        let elapsed = last_calc_time.elapsed().as_secs_f64();
        if elapsed >= 0.25 {
            let instant_speed = (downloaded - last_calc_bytes) as f64 / elapsed;
            smoothed_speed = if smoothed_speed <= 0.0 {
                instant_speed
            } else {
                smoothed_speed * 0.70 + instant_speed * 0.30
            };
            last_calc_bytes = downloaded;
            last_calc_time = Instant::now();

            let remaining_sec = if declared_total > downloaded && smoothed_speed > 0.0 {
                ((declared_total - downloaded) as f64 / smoothed_speed) as u64
            } else {
                0
            };
            let eta = if remaining_sec > 0 {
                format_eta(remaining_sec)
            } else {
                "--:--:--".to_string()
            };

            emit_progress(
                app,
                id,
                declared_total,
                downloaded,
                smoothed_speed,
                eta,
                "downloading",
                Vec::new(),
                None,
                Some(false),
                Some(1),
            );
        }

        if last_save_time.elapsed().as_secs() >= 2 {
            let _ = db.update_progress(id, downloaded, smoothed_speed, 0);
            last_save_time = Instant::now();
        }
    }

    file.flush().map_err(|e| {
        if crate::disk::is_disk_full_error(&e) {
            StreamFailure::DiskFull(format!("Disk full: {}", e))
        } else {
            StreamFailure::Retryable(format!("Failed to flush file: {}", e))
        }
    })?;

    if cancel_flag.load(Ordering::Relaxed) {
        finish_download(
            app,
            db,
            id,
            FinishKind::Paused,
            declared_total,
            downloaded,
            Vec::new(),
        );
        return Ok(());
    }

    if declared_total > 0 && downloaded != declared_total {
        // The body was cut short. Restarting from byte zero is the only safe
        // recovery on a server that did not honour Range.
        return Err(StreamFailure::Retryable(format!(
            "Stream ended at {} of {} bytes",
            downloaded, declared_total
        )));
    }

    let final_total = if declared_total > 0 {
        declared_total
    } else {
        downloaded
    };
    let _ = db.update_metadata(
        id,
        final_total,
        etag.map(str::to_string),
        last_modified.map(str::to_string),
    );
    finish_download(
        app,
        db,
        id,
        FinishKind::Completed,
        final_total,
        final_total,
        Vec::new(),
    );

    Ok(())
}

fn finish_download(
    app: &AppHandle,
    db: &Arc<Database>,
    id: &str,
    kind: FinishKind,
    total_size: i64,
    downloaded_size: i64,
    segments: Vec<SegmentState>,
) {
    // The row may have been deleted while the download was running.
    let record = match db.get_download_by_id(id) {
        Ok(Some(record)) => record,
        _ => return,
    };

    let (status, error): (&str, Option<String>) = match &kind {
        FinishKind::Completed => ("completed", None),
        FinishKind::Paused => {
            let status = if record.status == "cancelled" {
                "cancelled"
            } else {
                "paused"
            };
            (status, None)
        }
        FinishKind::DiskFull { .. } => ("paused", None),
        FinishKind::Failed(message) => ("error", Some(message.clone())),
    };

    let seg_count = segments.len();
    let persisted_result: String = if status == "completed" {
        let msg = if seg_count > 1 {
            format!("Transfer complete · All {} segments verified on disk", seg_count)
        } else {
            "Transfer complete · File saved to disk".to_string()
        };
        let now = chrono::Utc::now().to_rfc3339();
        let _ = db.update_status_and_completion(id, "completed", Some(&now));
        let _ = db.update_progress(id, total_size.max(downloaded_size), 0.0, 0);
        let _ = db.update_download_result(id, Some(&msg));

        if record.open_folder_on_finish {
            let _ = crate::system::open_folder_or_select(&record.destination_path);
        }

        let notify_enabled = db
            .get_engine_settings()
            .map(|s| s.notify_on_completion)
            .unwrap_or(true);
        if notify_enabled {
            let _ = app
                .notification()
                .builder()
                .title("Rheow Download Completed")
                .body(&format!("'{}' has finished downloading.", record.filename))
                .action_type_id("download-completed")
                .extra(
                    "destination_path",
                    serde_json::Value::String(record.destination_path.clone()),
                )
                .extra("download_id", serde_json::Value::String(id.to_string()))
                .show();
        }
        msg
    } else {
        let msg = match &kind {
            FinishKind::DiskFull { .. } => "Paused · Insufficient disk space".to_string(),
            FinishKind::Failed(m) => m.clone(),
            FinishKind::Paused if status == "cancelled" => {
                "Download cancelled by user".to_string()
            }
            FinishKind::Paused => "Paused by user".to_string(),
            FinishKind::Completed => "Transfer complete".to_string(),
        };
        let _ = db.update_status(id, status);
        let _ = db.update_progress(id, downloaded_size.max(0), 0.0, 0);
        let _ = db.update_download_result(id, Some(&msg));

        if let FinishKind::DiskFull {
            free_bytes,
            required_bytes,
        } = &kind
        {
            let _ = app.emit(
                "download-disk-full",
                serde_json::json!({
                    "id": id,
                    "filename": record.filename,
                    "destinationPath": record.destination_path,
                    "freeBytes": free_bytes,
                    "requiredBytes": required_bytes,
                }),
            );
        }

        if status == "error" {
            let _ = app
                .notification()
                .builder()
                .title("Rheow Download Failed")
                .body(&format!(
                    "'{}' failed: {}",
                    record.filename,
                    error.as_deref().unwrap_or("Network error")
                ))
                .action_type_id("download-failed")
                .extra("download_id", serde_json::Value::String(id.to_string()))
                .show();
        }
        msg
    };

    emit_progress(
        app,
        id,
        total_size,
        downloaded_size,
        0.0,
        if status == "completed" {
            "Finished".to_string()
        } else {
            "--:--:--".to_string()
        },
        status,
        segments,
        error.clone(),
        Some(record.supports_range),
        record.segment_count.map(|c| c.clamp(1, 32) as usize),
    );

    let _ = app.emit(
        "download-status-changed",
        serde_json::json!({
            "id": id,
            "status": status,
            "error": error,
            "supports_range": record.supports_range,
            "last_result": persisted_result,
        }),
    );
}

/// Decides whether previously saved segment offsets can still be trusted.
/// `probe_available=false` means the server could not be reached; in that case
/// we keep the checkpoints and let the download workers surface the failure.
#[allow(clippy::too_many_arguments)]
fn resume_check(
    stored_total: i64,
    stored_etag: Option<&str>,
    stored_last_modified: Option<&str>,
    probe_available: bool,
    probed_total: i64,
    probed_etag: Option<&str>,
    probed_last_modified: Option<&str>,
    file_valid: bool,
    validate_validators: bool,
) -> bool {
    if !file_valid {
        return false;
    }

    if !probe_available {
        return true;
    }

    if stored_total > 0 && probed_total > 0 && stored_total != probed_total {
        return false;
    }

    if !validate_validators {
        return true;
    }

    if matches!((stored_etag, probed_etag), (Some(a), Some(b)) if a != b) {
        return false;
    }

    if matches!(
        (stored_last_modified, probed_last_modified),
        (Some(a), Some(b)) if a != b
    ) {
        return false;
    }

    // We had a validator before but the server no longer exposes one, so the
    // file identity cannot be proven. Restarting is the safe choice.
    let validators_lost = (stored_etag.is_some() || stored_last_modified.is_some())
        && probed_etag.is_none()
        && probed_last_modified.is_none();

    !validators_lost
}

/// Target size for one work-queue chunk. Smaller chunks let the scheduler
/// rebalance work quickly when connections have different throughput.
const SCHEDULER_CHUNK_BYTES: u64 = 1024 * 1024;

/// Upper bound on chunk rows so checkpoint writes and progress events stay
/// cheap even for very large files.
const SCHEDULER_MAX_CHUNKS: usize = 256;

/// Splits a download into work-queue chunks. The number of chunks is larger
/// than the number of connections (except for a single connection) so that a
/// fast connection can claim another chunk as soon as it finishes, instead of
/// waiting for a slow connection that owns the rest of a fixed range.
fn plan_chunks(total_size: u64, connections: usize) -> Vec<(usize, u64, u64)> {
    if total_size == 0 || connections == 0 {
        return Vec::new();
    }

    let connections = connections.min(total_size as usize).max(1);
    if connections == 1 {
        // A single connection cannot rebalance; extra chunks would only add
        // request overhead.
        return plan_segments(total_size, 1);
    }

    let chunks_by_size =
        ((total_size + SCHEDULER_CHUNK_BYTES - 1) / SCHEDULER_CHUNK_BYTES) as usize;
    let max_chunks = connections.saturating_mul(32).min(SCHEDULER_MAX_CHUNKS);
    let chunk_count = chunks_by_size
        .max(connections)
        .min(max_chunks)
        .min(total_size as usize)
        .max(1);

    plan_segments(total_size, chunk_count)
}

fn plan_chunks_for_mode(
    total_size: u64,
    connections: usize,
    mode: &str,
) -> Vec<(usize, u64, u64)> {
    if mode.eq_ignore_ascii_case("fixed") {
        plan_segments(total_size, connections)
    } else {
        plan_chunks(total_size, connections)
    }
}

/// Rebalances saved byte-range checkpoints when a user changes parallel
/// connections mid-download. Completed segments and already-downloaded byte
/// prefixes stay untouched; when fewer than `target_connections` incomplete
/// ranges remain, the largest unfinished byte spans are split in half until
/// `target_connections` parallel workers have independent ranges to download
/// (or remaining spans fall below `min_split_remaining`).
pub fn rebalance_segments_for_connections(
    existing: &[SegmentRecord],
    target_connections: usize,
    min_split_remaining: u64,
) -> Vec<(usize, u64, u64, u64, bool)> {
    if existing.is_empty() {
        return Vec::new();
    }
    let target = target_connections.clamp(1, 32);
    let min_rem = min_split_remaining.max(2);

    // Working tuple: (start, end, cur, completed)
    let mut work: Vec<(u64, u64, u64, bool)> = existing
        .iter()
        .map(|s| {
            let start = s.start_offset.max(0) as u64;
            let end = s.end_offset.max(s.start_offset) as u64;
            let cur = (s.current_offset.max(s.start_offset) as u64).min(end + 1);
            let done = s.is_completed || cur > end;
            (start, end, if done { end + 1 } else { cur }, done)
        })
        .collect();

    loop {
        let incomplete_count = work.iter().filter(|(_, _, _, done)| !*done).count();
        if incomplete_count >= target && work.len() >= target {
            break;
        }

        // Find the incomplete segment with the largest remaining byte span.
        let best = work
            .iter()
            .enumerate()
            .filter(|(_, (_, end, cur, done))| !*done && *cur <= *end)
            .map(|(idx, (_, end, cur, _))| (idx, end - cur + 1))
            .max_by_key(|&(_, rem)| rem);

        let Some((idx, rem)) = best else {
            break;
        };
        if rem < min_rem {
            break;
        }

        let (start, end, cur, _) = work[idx];
        let half = rem / 2;
        if half == 0 {
            break;
        }
        let mid = cur + half - 1;
        if mid >= end {
            break;
        }

        // First half retains the already-downloaded prefix [start..cur-1] plus
        // remaining [cur..mid]; second half starts fresh at [mid+1..end].
        work[idx] = (start, mid, cur, false);
        work.push((mid + 1, end, mid + 1, false));
    }

    work.sort_by_key(|&(start, _, _, _)| start);
    work.into_iter()
        .enumerate()
        .map(|(idx, (start, end, cur, done))| (idx, start, end, cur, done))
        .collect()
}

/// Splits `total_size` bytes into contiguous, non-empty ranges.
/// Uses ceil division so the final range absorbs any remainder.
fn plan_segments(total_size: u64, connections: usize) -> Vec<(usize, u64, u64)> {
    if total_size == 0 || connections == 0 {
        return Vec::new();
    }

    let connections = connections.min(total_size as usize).max(1);
    let part_size = (total_size + connections as u64 - 1) / connections as u64;
    let mut ranges = Vec::new();

    for index in 0..connections {
        let start = index as u64 * part_size;
        if start >= total_size {
            break;
        }
        let end = ((index as u64 + 1) * part_size).min(total_size) - 1;
        ranges.push((index, start, end));
    }

    ranges
}

fn build_segment_states(configs: &[SegmentConfig], atoms: &[Arc<AtomicU64>]) -> Vec<SegmentState> {
    configs
        .iter()
        .enumerate()
        .map(|(idx, cfg)| {
            let cur = atoms[idx].load(Ordering::Relaxed);
            let total_seg = cfg.end_offset.saturating_sub(cfg.start_offset) + 1;
            let downloaded_seg = cur.saturating_sub(cfg.start_offset);
            let pct = if total_seg > 0 {
                (downloaded_seg as f64 / total_seg as f64) * 100.0
            } else {
                0.0
            };

            SegmentState {
                id: cfg.index,
                segment_index: cfg.index,
                start_offset: cfg.start_offset,
                end_offset: cfg.end_offset,
                current_offset: cur,
                is_completed: cur > cfg.end_offset,
                progress_percentage: pct.min(100.0),
            }
        })
        .collect()
}

fn save_segment_checkpoints(
    db: &Database,
    id: &str,
    configs: &[SegmentConfig],
    atoms: &[Arc<AtomicU64>],
) {
    let data: Vec<(usize, u64, u64, u64, bool)> = configs
        .iter()
        .enumerate()
        .map(|(idx, cfg)| {
            let cur = atoms[idx].load(Ordering::Relaxed);
            (
                cfg.index,
                cfg.start_offset,
                cfg.end_offset,
                cur,
                cur > cfg.end_offset,
            )
        })
        .collect();
    let _ = db.save_segments(id, &data);
}

#[allow(clippy::too_many_arguments)]
fn emit_progress(
    app: &AppHandle,
    id: &str,
    total_size: i64,
    downloaded_size: i64,
    speed: f64,
    eta: String,
    status: &str,
    segments: Vec<SegmentState>,
    error: Option<String>,
    supports_range: Option<bool>,
    segment_count: Option<usize>,
) {
    let progress_percentage = if total_size > 0 {
        ((downloaded_size as f64 / total_size as f64) * 100.0).min(100.0)
    } else if status == "completed" {
        100.0
    } else {
        0.0
    };

    let payload = DownloadProgressPayload {
        id: id.to_string(),
        total_size,
        downloaded_size,
        progress_percentage,
        speed_bytes_per_second: speed,
        eta,
        status: status.to_string(),
        segments,
        supports_range,
        segment_count,
        error,
    };

    let _ = app.emit("download-progress", payload);
}

fn format_eta(seconds: u64) -> String {
    let hrs = seconds / 3600;
    let mins = (seconds % 3600) / 60;
    let secs = seconds % 60;
    if hrs > 0 {
        format!("{:02}:{:02}:{:02}", hrs, mins, secs)
    } else {
        format!("{:02}:{:02}", mins, secs)
    }
}

#[cfg(test)]
mod tests {
    use super::{format_eta, plan_chunks, plan_chunks_for_mode, plan_segments, resume_check};

    fn assert_contiguous(total: u64, ranges: &[(usize, u64, u64)]) {
        assert!(!ranges.is_empty());
        assert_eq!(ranges[0].1, 0, "must start at byte 0");
        assert_eq!(
            ranges.last().unwrap().2,
            total - 1,
            "must end at the last byte"
        );
        for pair in ranges.windows(2) {
            assert_eq!(
                pair[1].1,
                pair[0].2 + 1,
                "ranges must be contiguous without gaps"
            );
        }
        for (_, start, end) in ranges {
            assert!(end >= start, "ranges must not be empty");
        }
    }

    #[test]
    fn splits_evenly() {
        let ranges = plan_segments(1000, 4);
        assert_eq!(ranges.len(), 4);
        assert_contiguous(1000, &ranges);
        assert_eq!(ranges[0], (0, 0, 249));
    }

    #[test]
    fn never_creates_empty_ranges() {
        let ranges = plan_segments(10, 8);
        assert_eq!(ranges.len(), 5);
        assert_contiguous(10, &ranges);
    }

    #[test]
    fn handles_tiny_files() {
        let ranges = plan_segments(1, 32);
        assert_eq!(ranges, vec![(0, 0, 0)]);
    }

    #[test]
    fn caps_connections_to_file_size() {
        let ranges = plan_segments(3, 32);
        assert_eq!(ranges.len(), 3);
        assert_contiguous(3, &ranges);
    }

    #[test]
    fn plan_chunks_adds_work_for_multiple_connections() {
        let total = 32 * 1024 * 1024;
        let ranges = plan_chunks(total, 8);
        assert!(ranges.len() > 8, "chunk queue must exceed connections");
        assert_contiguous(total, &ranges);
    }

    #[test]
    fn plan_chunks_keeps_single_connection_sequential() {
        let total = 10 * 1024 * 1024;
        let ranges = plan_chunks(total, 1);
        assert_eq!(ranges.len(), 1);
        assert_contiguous(total, &ranges);
    }

    #[test]
    fn plan_chunks_caps_request_count() {
        let total: u64 = 10 * 1024 * 1024 * 1024;
        let ranges = plan_chunks(total, 8);
        assert!(ranges.len() <= 256);
        assert!(ranges.len() >= 8);
        assert_contiguous(total, &ranges);
    }

    #[test]
    fn plan_chunks_covers_tiny_files() {
        let ranges = plan_chunks(10, 8);
        assert_eq!(ranges.len(), 5);
        assert_contiguous(10, &ranges);
    }

    #[test]
    fn formats_eta() {
        assert_eq!(format_eta(0), "00:00");
        assert_eq!(format_eta(65), "01:05");
        assert_eq!(format_eta(3661), "01:01:01");
    }

    #[test]
    fn resume_accepts_unchanged_file() {
        assert!(resume_check(
            100,
            Some("\"abc\""),
            None,
            true,
            100,
            Some("\"abc\""),
            None,
            true,
            true
        ));
    }

    #[test]
    fn resume_rejects_changed_etag() {
        assert!(!resume_check(
            100,
            Some("\"abc\""),
            None,
            true,
            100,
            Some("\"xyz\""),
            None,
            true,
            true
        ));
    }

    #[test]
    fn resume_rejects_changed_size() {
        assert!(!resume_check(
            100, None, None, true, 101, None, None, true, true
        ));
    }

    #[test]
    fn resume_rejects_missing_file() {
        assert!(!resume_check(
            100,
            Some("\"abc\""),
            None,
            true,
            100,
            Some("\"abc\""),
            None,
            false,
            true
        ));
    }

    #[test]
    fn resume_rejects_lost_validators() {
        assert!(!resume_check(
            100,
            Some("\"abc\""),
            None,
            true,
            100,
            None,
            None,
            true,
            true
        ));
    }

    #[test]
    fn resume_keeps_checkpoints_when_offline() {
        assert!(resume_check(
            100,
            Some("\"abc\""),
            None,
            false,
            0,
            None,
            None,
            true,
            true
        ));
    }

    #[test]
    fn resume_skips_etag_check_when_disabled_but_keeps_size_and_file_checks() {
        assert!(resume_check(
            100,
            Some("\"abc\""),
            None,
            true,
            100,
            Some("\"xyz\""),
            None,
            true,
            false
        ));
        assert!(!resume_check(
            100,
            Some("\"abc\""),
            None,
            true,
            200,
            Some("\"abc\""),
            None,
            true,
            false
        ));
    }

    #[test]
    fn plan_chunks_for_mode_respects_fixed_vs_dynamic() {
        let total = 32 * 1024 * 1024;
        let fixed = plan_chunks_for_mode(total, 4, "fixed");
        let dynamic = plan_chunks_for_mode(total, 4, "dynamic");
        assert_eq!(fixed.len(), 4);
        assert!(dynamic.len() > 4);
    }

    #[test]
    fn chunk_scheduler_distributes_across_regions_and_lanes_with_work_stealing() {
        use super::ChunkScheduler;
        use std::collections::HashSet;

        // 256 chunks, 8 workers: each worker starts in its own 1/8 region AND its own modulo-8 lane.
        let sched = ChunkScheduler::new(256, 8);
        let first_claims: Vec<usize> = (0..8)
            .map(|w| sched.claim_next(w).expect("each worker claims an initial chunk"))
            .collect();

        for (worker_id, &chunk_idx) in first_claims.iter().enumerate() {
            assert_eq!(
                chunk_idx % 8,
                worker_id,
                "worker {} must start in its own modulo-8 lane",
                worker_id
            );
            let region_start = worker_id * 32;
            let region_end = (worker_id + 1) * 32;
            assert!(
                chunk_idx >= region_start && chunk_idx < region_end,
                "worker {} initial chunk {} should lie in region [{}..{})",
                worker_id,
                chunk_idx,
                region_start,
                region_end
            );
        }

        // Fast worker 0 finishes its lane and steals every remaining chunk across all lanes.
        let mut seen: HashSet<usize> = first_claims.into_iter().collect();
        while let Some(idx) = sched.claim_next(0) {
            assert!(seen.insert(idx), "chunk {} must never be claimed twice", idx);
        }
        assert_eq!(seen.len(), 256, "all 256 chunks must be claimed exactly once");
        assert!(sched.claim_next(3).is_none(), "no chunks should remain");

        // Resume case: pre-completed chunks are skipped automatically.
        let completed = vec![true, false, true, false, false, true, false, false];
        let resumed = ChunkScheduler::new_with_completed(8, 4, &completed);
        let mut resumed_seen = HashSet::new();
        while let Some(idx) = resumed.claim_next(0) {
            assert!(!completed[idx], "completed chunk {} must be skipped", idx);
            assert!(resumed_seen.insert(idx));
        }
        assert_eq!(resumed_seen, HashSet::from([1, 3, 4, 6, 7]));
    }

    #[test]
    fn rebalance_segments_scales_up_without_losing_bytes_or_gaps() {
        use super::rebalance_segments_for_connections;
        use crate::db::SegmentRecord;

        let total: i64 = 64 * 1024 * 1024;
        let part = total / 8;
        let existing: Vec<SegmentRecord> = (0..8)
            .map(|i| {
                let start = i * part;
                let end = if i == 7 { total - 1 } else { (i + 1) * part - 1 };
                // Segment 0 is 100% done; segment 1 is 25% done; others at 0%.
                let (cur, done) = match i {
                    0 => (end + 1, true),
                    1 => (start + part / 4, false),
                    _ => (start, false),
                };
                SegmentRecord {
                    id: i + 1,
                    download_id: "dl-1".to_string(),
                    segment_index: i as i32,
                    start_offset: start,
                    end_offset: end,
                    current_offset: cur,
                    is_completed: done,
                }
            })
            .collect();

        let prev_downloaded: u64 = existing
            .iter()
            .map(|s| (s.current_offset - s.start_offset) as u64)
            .sum();

        let rebalanced = rebalance_segments_for_connections(&existing, 16, 128 * 1024);

        let incomplete = rebalanced.iter().filter(|s| !s.4).count();
        assert_eq!(incomplete, 16, "must produce 16 incomplete segments for 16 workers");
        assert_eq!(rebalanced.len(), 17, "1 completed + 16 incomplete segments");

        // Verify exact contiguous byte coverage 0..total-1 and zero lost progress.
        let mut cursor = 0u64;
        let mut new_downloaded = 0u64;
        for (idx, &(seg_idx, start, end, cur, done)) in rebalanced.iter().enumerate() {
            assert_eq!(seg_idx, idx);
            assert_eq!(start, cursor, "segments must stay contiguous with no gap/overlap");
            assert!(end >= start);
            assert!(cur >= start && cur <= end + 1);
            assert_eq!(done, cur > end);
            new_downloaded += cur - start;
            cursor = end + 1;
        }
        assert_eq!(cursor, total as u64);
        assert_eq!(new_downloaded, prev_downloaded);
    }

    #[test]
    fn rebalance_segments_scales_down_preserving_all_checkpoints() {
        use super::rebalance_segments_for_connections;
        use crate::db::SegmentRecord;

        let total: i64 = 16 * 1024 * 1024;
        let part = total / 16;
        let existing: Vec<SegmentRecord> = (0..16)
            .map(|i| {
                let start = i * part;
                let end = (i + 1) * part - 1;
                SegmentRecord {
                    id: i + 1,
                    download_id: "dl-2".to_string(),
                    segment_index: i as i32,
                    start_offset: start,
                    end_offset: end,
                    current_offset: start + 4096,
                    is_completed: false,
                }
            })
            .collect();

        let rebalanced = rebalance_segments_for_connections(&existing, 4, 128 * 1024);
        assert_eq!(rebalanced.len(), 16, "scaling down keeps all saved segments intact");
        for (i, seg) in rebalanced.iter().enumerate() {
            assert_eq!(seg.1, existing[i].start_offset as u64);
            assert_eq!(seg.2, existing[i].end_offset as u64);
            assert_eq!(seg.3, existing[i].current_offset as u64);
        }
    }

    #[test]
    fn rebalance_segments_stops_splitting_below_minimum_threshold() {
        use super::rebalance_segments_for_connections;
        use crate::db::SegmentRecord;

        // Only 64 KB remaining — below 128 KB min split threshold.
        let existing = vec![SegmentRecord {
            id: 1,
            download_id: "dl-3".to_string(),
            segment_index: 0,
            start_offset: 0,
            end_offset: 128 * 1024 - 1,
            current_offset: 64 * 1024,
            is_completed: false,
        }];

        let rebalanced = rebalance_segments_for_connections(&existing, 16, 128 * 1024);
        assert_eq!(rebalanced.len(), 1);
        assert_eq!(rebalanced[0], (0, 0, 128 * 1024 - 1, 64 * 1024, false));
    }
}
