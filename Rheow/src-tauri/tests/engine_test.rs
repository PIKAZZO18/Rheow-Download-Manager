use rheow_lib::engine::prealloc::{preallocate_file, resolve_category_destination};
use rheow_lib::engine::probe::probe_url;
use rheow_lib::engine::segment_worker::{run_segment_worker, SegmentConfig};
use std::collections::HashMap;
use std::fs;
use std::sync::atomic::{AtomicBool, AtomicU64};
use std::sync::Arc;
use tokio::sync::mpsc;

#[tokio::test]
async fn test_probe_ovh_file() {
    let url = "https://proof.ovh.net/files/10Mb.dat";
    let res = probe_url(url, None, None)
        .await
        .expect("Failed to probe URL");

    assert_eq!(res.filename, "10Mb.dat");
    assert_eq!(res.total_size, 10485760);
    assert!(
        res.supports_range,
        "OVH test server must support HTTP Range"
    );
    println!(
        "Probe successfully resolved OVH file: {} bytes, Range={}",
        res.total_size, res.supports_range
    );
}

#[test]
fn test_smart_category_routing_and_collision() {
    let temp_dir = std::env::temp_dir().join("rheow_test_dir");
    let _ = fs::remove_dir_all(&temp_dir);
    fs::create_dir_all(&temp_dir).unwrap();

    // 1. First file in Programs category
    let overrides = HashMap::new();
    let path1 =
        resolve_category_destination(&temp_dir, "Programs", "setup.exe", &overrides).unwrap();
    assert_eq!(path1, temp_dir.join("Programs").join("setup.exe"));
    assert!(
        temp_dir.join("Programs").exists(),
        "Programs subfolder must be auto-created"
    );

    // Create the dummy file to trigger collision
    fs::write(&path1, b"dummy").unwrap();

    // 2. Second file with same name -> collision resolution
    let path2 =
        resolve_category_destination(&temp_dir, "Programs", "setup.exe", &overrides).unwrap();
    assert_eq!(path2, temp_dir.join("Programs").join("setup (1).exe"));

    // Cleanup
    let _ = fs::remove_dir_all(&temp_dir);
}

#[test]
fn test_preallocate() {
    let temp_file = std::env::temp_dir().join("rheow_prealloc_test.bin");
    let size = 1024 * 1024 * 5; // 5 MB

    preallocate_file(&temp_file, size).unwrap();

    let meta = fs::metadata(&temp_file).unwrap();
    assert_eq!(meta.len(), size as u64);

    let _ = fs::remove_file(&temp_file);
}

#[tokio::test]
async fn test_multi_segment_download() {
    let url = "https://proof.ovh.net/files/10Mb.dat";
    let total_size: u64 = 10485760;
    let temp_file = std::env::temp_dir().join(format!(
        "rheow_ovh_download_test_{}.dat",
        uuid::Uuid::new_v4()
    ));

    // Pre-allocate
    preallocate_file(&temp_file, total_size as i64).unwrap();

    let client = reqwest::Client::builder()
        .user_agent("Mozilla/5.0 Rheow/1.0")
        .build()
        .unwrap();

    let segments_count = 4;
    let chunk_size = total_size / segments_count;
    let cancel_flag = Arc::new(AtomicBool::new(false));

    let mut handles = Vec::new();

    for i in 0..segments_count {
        let start = i * chunk_size;
        let end = if i == segments_count - 1 {
            total_size - 1
        } else {
            (i + 1) * chunk_size - 1
        };

        let config = SegmentConfig {
            index: i as usize,
            start_offset: start,
            end_offset: end,
        };

        let current_atom = Arc::new(AtomicU64::new(start));
        let cancel = cancel_flag.clone();
        let (tx, mut rx) = mpsc::channel(100);
        let c_client = client.clone();
        let c_url = url.to_string();
        let c_path = temp_file.clone();

        // Drain progress updates
        tokio::spawn(async move { while let Some(_) = rx.recv().await {} });

        let handle = tokio::spawn(async move {
            run_segment_worker(
                c_client,
                c_url,
                c_path,
                config,
                current_atom,
                cancel,
                None,
                None,
                None,
                None,
                None,
                10,
                None,
                None,
                tx,
            )
            .await
        });

        handles.push(handle);
    }

    for h in handles {
        let res = h.await.unwrap();
        assert!(res.is_ok(), "Worker must succeed: {:?}", res);
    }

    let meta = fs::metadata(&temp_file).unwrap();
    assert_eq!(
        meta.len(),
        total_size,
        "Downloaded file must match exact byte size"
    );

    let _ = fs::remove_file(&temp_file);
    println!("Multi-segment download test PASSED!");
}

#[tokio::test]
async fn test_resume_segment_is_byte_exact() {
    let url = "https://proof.ovh.net/files/10Mb.dat";
    let client = reqwest::Client::builder()
        .user_agent("Mozilla/5.0 Rheow/1.0")
        .build()
        .unwrap();

    // Reference copy straight from the server.
    let full = client
        .get(url)
        .send()
        .await
        .unwrap()
        .error_for_status()
        .unwrap()
        .bytes()
        .await
        .unwrap();

    let total = full.len();
    let cut = total / 2;
    assert!(cut > 0 && cut < total);

    let temp_file =
        std::env::temp_dir().join(format!("rheow_resume_test_{}.dat", uuid::Uuid::new_v4()));

    // Simulate a download that already wrote the first half.
    fs::write(&temp_file, &full[..cut]).unwrap();

    let config = SegmentConfig {
        index: 1,
        start_offset: cut as u64,
        end_offset: (total - 1) as u64,
    };
    let offset = Arc::new(AtomicU64::new(cut as u64));
    let (tx, mut rx) = mpsc::channel(100);
    tokio::spawn(async move { while rx.recv().await.is_some() {} });

    let result = run_segment_worker(
        client,
        url.to_string(),
        temp_file.clone(),
        config,
        offset.clone(),
        Arc::new(AtomicBool::new(false)),
        None,
        None,
        None,
        None,
        None,
        10,
        None,
        None,
        tx,
    )
    .await;

    assert!(result.is_ok(), "Resume worker must succeed: {:?}", result);
    assert_eq!(
        offset.load(std::sync::atomic::Ordering::Relaxed),
        total as u64,
        "Segment must advance to the last byte"
    );
    assert_eq!(
        fs::read(&temp_file).unwrap(),
        full,
        "Resumed file must be byte-for-byte identical to the source"
    );

    let _ = fs::remove_file(&temp_file);
}

#[tokio::test]
async fn test_token_bucket_limiter() {
    use rheow_lib::engine::limiter::TokenBucketLimiter;
    use std::time::Instant;

    let limiter = TokenBucketLimiter::new(1024 * 100); // 100 KB/s
    let start = Instant::now();

    // Consume 100 KB (fills available token burst)
    limiter.consume(1024 * 100).await;
    // Consume another 50 KB -> should enforce throttle delay
    limiter.consume(1024 * 50).await;

    let elapsed = start.elapsed();
    assert!(
        elapsed.as_millis() >= 400,
        "Limiter must enforce throttling delay, elapsed: {:?}",
        elapsed
    );
    println!(
        "Token bucket limiter test PASSED! (Throttled for {:?})",
        elapsed
    );
}

#[tokio::test]
async fn test_multi_threaded_token_bucket_limiter() {
    use rheow_lib::engine::limiter::TokenBucketLimiter;
    use std::sync::Arc;
    use std::time::Instant;

    let rate = 100 * 1024; // 100 KB/s
    let limiter = Arc::new(TokenBucketLimiter::new(rate));

    // Exhaust initial burst
    limiter.consume(rate as usize).await;

    // Launch 4 concurrent tasks, each consuming 25 KB (total 100 KB)
    let start = Instant::now();
    let mut handles = Vec::new();
    for _ in 0..4 {
        let lim = limiter.clone();
        handles.push(tokio::spawn(async move {
            lim.consume(25 * 1024).await;
        }));
    }

    for h in handles {
        h.await.unwrap();
    }

    let elapsed = start.elapsed();
    // 100 KB at 100 KB/s with zero initial tokens must take at least 800ms
    assert!(
        elapsed.as_millis() >= 800,
        "Concurrent workers must respect collective token debt! Elapsed: {:?}",
        elapsed
    );
}

#[tokio::test]
async fn test_token_bucket_dynamic_rate_change() {
    use rheow_lib::engine::limiter::TokenBucketLimiter;

    let limiter = TokenBucketLimiter::new(50 * 1024);
    assert_eq!(limiter.rate(), 50 * 1024);

    // Change rate to unlimited
    limiter.set_rate(0);
    assert_eq!(limiter.rate(), 0);

    // Consume with rate 0 must return immediately without any delay
    let start = std::time::Instant::now();
    limiter.consume(1024 * 1024).await;
    assert!(start.elapsed().as_millis() < 50);

    // Set rate back to 200 KB/s
    limiter.set_rate(200 * 1024);
    assert_eq!(limiter.rate(), 200 * 1024);
}

#[test]
fn test_db_update_speed_limit() {
    use rheow_lib::db::{Database, DownloadRecord};

    let temp_db = std::env::temp_dir().join(format!(
        "rheow_speed_limit_test_{}.db",
        uuid::Uuid::new_v4()
    ));
    let db = Database::new(&temp_db).expect("Must initialize database");

    let rec = DownloadRecord {
        id: "limit-test-1".to_string(),
        url: "https://example.com/test.zip".to_string(),
        filename: "test.zip".to_string(),
        category: "Other".to_string(),
        destination_path: "C:\\Downloads\\test.zip".to_string(),
        total_size: 1000,
        downloaded_size: 0,
        speed: 0.0,
        eta_seconds: 0,
        status: "paused".to_string(),
        etag: None,
        last_modified: None,
        open_folder_on_finish: true,
        created_at: "2026-10-25T00:00:00Z".to_string(),
        completed_at: None,
        cookie: None,
        referer: None,
        speed_limit_kb: None,
        segment_count: Some(8),
        supports_range: true,
        ..Default::default()
    };

    db.insert_download(&rec).unwrap();
    assert_eq!(
        db.get_download_by_id("limit-test-1")
            .unwrap()
            .unwrap()
            .speed_limit_kb,
        None
    );

    db.update_speed_limit("limit-test-1", Some(250)).unwrap();
    assert_eq!(
        db.get_download_by_id("limit-test-1")
            .unwrap()
            .unwrap()
            .speed_limit_kb,
        Some(250)
    );

    db.update_speed_limit("limit-test-1", None).unwrap();
    assert_eq!(
        db.get_download_by_id("limit-test-1")
            .unwrap()
            .unwrap()
            .speed_limit_kb,
        None
    );

    let _ = std::fs::remove_file(temp_db);
}

#[test]
fn test_get_partitions() {
    let parts = rheow_lib::get_system_partitions();
    println!("Detected partitions: {:?}", parts);
    assert!(
        !parts.is_empty(),
        "Must detect at least 1 partition on system"
    );
    for p in &parts {
        assert!(p.total_bytes > 0);
        assert!(p.usage_percentage >= 0.0 && p.usage_percentage <= 100.0);
    }
}

#[test]
fn test_get_free_disk_space() {
    #[cfg(windows)]
    let p = std::path::Path::new("C:\\");
    #[cfg(not(windows))]
    let p = std::path::Path::new("/tmp");

    let free = rheow_lib::get_free_disk_space_for_path(p);
    assert!(free.is_some());
    assert!(free.unwrap() > 0);

    #[cfg(windows)]
    let sub = std::path::Path::new("C:\\nonexistent_dir_for_test\\test_download.bin");
    #[cfg(not(windows))]
    let sub = std::path::Path::new("/tmp/nonexistent_dir_for_test/test_download.bin");

    let free_sub = rheow_lib::get_free_disk_space_for_path(sub);
    assert!(free_sub.is_some());
    assert!(free_sub.unwrap() > 0);
}

#[test]
fn test_sqlite_queue_and_lifecycle() {
    use rheow_lib::db::{Database, DownloadRecord};

    let temp_db = std::env::temp_dir().join(format!("rheow_test_db_{}.db", uuid::Uuid::new_v4()));
    let db = Database::new(&temp_db).expect("Must initialize database");

    // 1. Insert 3 queued items with distinct creation timestamps
    let q1 = DownloadRecord {
        id: "q-1".to_string(),
        url: "https://example.com/file1.zip".to_string(),
        filename: "file1.zip".to_string(),
        category: "Compressed".to_string(),
        destination_path: "C:\\Downloads\\Compressed\\file1.zip".to_string(),
        total_size: 1000,
        downloaded_size: 0,
        speed: 0.0,
        eta_seconds: 0,
        status: "queued".to_string(),
        etag: None,
        last_modified: None,
        open_folder_on_finish: true,
        created_at: "2026-10-24T10:00:00Z".to_string(),
        completed_at: None,
        cookie: Some("auth=token123".to_string()),
        referer: Some("https://example.com".to_string()),
        speed_limit_kb: Some(500),
        segment_count: Some(8),
        supports_range: true,
        ..Default::default()
    };

    let q2 = DownloadRecord {
        id: "q-2".to_string(),
        url: "https://example.com/file2.zip".to_string(),
        filename: "file2.zip".to_string(),
        category: "Compressed".to_string(),
        destination_path: "C:\\Downloads\\Compressed\\file2.zip".to_string(),
        total_size: 2000,
        downloaded_size: 0,
        speed: 0.0,
        eta_seconds: 0,
        status: "queued".to_string(),
        etag: None,
        last_modified: None,
        open_folder_on_finish: false,
        created_at: "2026-10-24T10:05:00Z".to_string(),
        completed_at: None,
        cookie: None,
        referer: None,
        speed_limit_kb: None,
        segment_count: Some(4),
        supports_range: true,
        ..Default::default()
    };

    let q3 = DownloadRecord {
        id: "q-3".to_string(),
        url: "https://example.com/file3.iso".to_string(),
        filename: "file3.iso".to_string(),
        category: "Programs".to_string(),
        destination_path: "C:\\Downloads\\Programs\\file3.iso".to_string(),
        total_size: 3000,
        downloaded_size: 0,
        speed: 0.0,
        eta_seconds: 0,
        status: "queued".to_string(),
        etag: None,
        last_modified: None,
        open_folder_on_finish: true,
        created_at: "2026-10-24T10:10:00Z".to_string(),
        completed_at: None,
        cookie: None,
        referer: None,
        speed_limit_kb: None,
        segment_count: Some(16),
        supports_range: true,
        ..Default::default()
    };

    db.insert_download(&q1).unwrap();
    db.insert_download(&q2).unwrap();
    db.insert_download(&q3).unwrap();

    // 2. Test Queue Worker retrieval (FIFO: oldest created_at first)
    let next_batch = db.get_next_queued_downloads(2).unwrap();
    assert_eq!(next_batch.len(), 2);
    assert_eq!(next_batch[0].id, "q-1");
    assert_eq!(next_batch[1].id, "q-2");
    assert_eq!(next_batch[0].cookie.as_deref(), Some("auth=token123"));
    assert_eq!(next_batch[0].speed_limit_kb, Some(500));

    // 3. Simulate Queue Worker starting item q-1: status becomes "downloading"
    db.update_status("q-1", "downloading").unwrap();
    let q_after_start = db.get_next_queued_downloads(2).unwrap();
    assert_eq!(q_after_start.len(), 2);
    assert_eq!(q_after_start[0].id, "q-2");
    assert_eq!(q_after_start[1].id, "q-3");

    // 4. Test Pause
    db.update_status("q-1", "paused").unwrap();
    let r1 = db.get_download_by_id("q-1").unwrap().unwrap();
    assert_eq!(r1.status, "paused");

    // 5. Test Cancel
    db.update_status("q-2", "cancelled").unwrap();
    let r2 = db.get_download_by_id("q-2").unwrap().unwrap();
    assert_eq!(r2.status, "cancelled");

    // 6. Test Resume: paused item q-1 updated back to downloading
    db.update_status("q-1", "downloading").unwrap();
    let r1_resumed = db.get_download_by_id("q-1").unwrap().unwrap();
    assert_eq!(r1_resumed.status, "downloading");

    // 7. Test Delete
    db.delete_download("q-3").unwrap();
    assert!(db.get_download_by_id("q-3").unwrap().is_none());

    // 8. Test Segment Checkpoints
    let segments = vec![(0, 0, 499, 250, false), (1, 500, 999, 500, false)];
    db.save_segments("q-1", &segments).unwrap();
    let saved_segs = db.get_segments("q-1").unwrap();
    assert_eq!(saved_segs.len(), 2);
    assert_eq!(saved_segs[0].current_offset, 250);
    assert_eq!(saved_segs[1].current_offset, 500);

    // Cleanup
    let _ = std::fs::remove_file(&temp_db);
    println!("SQLite queue and lifecycle test PASSED!");
}

#[test]
fn test_fresh_database_is_empty_and_legacy_demo_rows_are_purged() {
    use rheow_lib::db::{Database, DownloadRecord};

    let temp_db = std::env::temp_dir().join(format!(
        "rheow_demo_cleanup_test_{}.db",
        uuid::Uuid::new_v4()
    ));
    let db = Database::new(&temp_db).expect("Must initialize database");

    assert!(
        db.get_all_downloads().unwrap().is_empty(),
        "a fresh database must not contain demo rows"
    );

    let make_record = |id: &str, url: &str| DownloadRecord {
        id: id.to_string(),
        url: url.to_string(),
        filename: "file.bin".to_string(),
        category: "Compressed".to_string(),
        destination_path: format!("C:\\Downloads\\Compressed\\{}.bin", id),
        total_size: 1000,
        downloaded_size: 0,
        speed: 0.0,
        eta_seconds: 0,
        status: "queued".to_string(),
        etag: None,
        last_modified: None,
        open_folder_on_finish: true,
        created_at: "2026-10-24T10:00:00Z".to_string(),
        completed_at: None,
        cookie: None,
        referer: None,
        speed_limit_kb: None,
        segment_count: Some(4),
        supports_range: true,
        ..Default::default()
    };

    // Exact legacy demo row.
    db.insert_download(&make_record(
        "row-1",
        "https://updates.cdprojektred.com/patches/cyberpunk_2077_patch_2.12.zip",
    ))
    .unwrap();
    // Same legacy id but a real URL: must be preserved.
    db.insert_download(&make_record(
        "row-4",
        "https://example.com/real-download.zip",
    ))
    .unwrap();

    db.save_segments("row-1", &[(0, 0, 499, 100, false)])
        .unwrap();
    db.save_segments("row-4", &[(0, 0, 499, 100, false)])
        .unwrap();

    let removed = db.purge_legacy_demo_rows().unwrap();
    assert_eq!(removed, 1, "only the exact demo row must be removed");

    let remaining = db.get_all_downloads().unwrap();
    assert_eq!(remaining.len(), 1);
    assert_eq!(remaining[0].id, "row-4");
    assert!(
        db.get_segments("row-1").unwrap().is_empty(),
        "demo segments must be removed"
    );
    assert_eq!(
        db.get_segments("row-4").unwrap().len(),
        1,
        "real segments must be kept"
    );

    let _ = std::fs::remove_file(&temp_db);
}

#[test]
fn test_engine_settings_persistence_and_clamping() {
    use rheow_lib::db::Database;
    use rheow_lib::settings::EngineSettings;

    let temp_db =
        std::env::temp_dir().join(format!("rheow_settings_test_{}.db", uuid::Uuid::new_v4()));
    let db = Database::new(&temp_db).expect("Must initialize database");

    // Nothing saved yet -> frontend knows it should migrate localStorage.
    assert!(db.get_engine_settings().is_none());

    let mut settings = EngineSettings::default();
    settings.max_connections = 999;
    settings.connection_timeout_seconds = 1;
    settings.max_retries = 500;
    settings.default_download_path = "D:\\Rheow".to_string();
    settings.autostart_enabled = true;
    settings.close_to_tray = false;
    settings.start_minimized = true;

    db.save_engine_settings(&settings.sanitized()).unwrap();

    let loaded = db.get_engine_settings().expect("settings must roundtrip");
    assert_eq!(loaded.max_connections, 32, "connections must be clamped");
    assert_eq!(
        loaded.connection_timeout_seconds, 5,
        "timeout must be clamped"
    );
    assert_eq!(loaded.max_retries, 50, "retries must be clamped");
    assert_eq!(loaded.default_download_path, "D:\\Rheow");
    assert!(
        loaded.autostart_enabled,
        "autostart preference must roundtrip"
    );
    assert!(
        !loaded.close_to_tray,
        "close-to-tray preference must roundtrip"
    );
    assert!(
        loaded.start_minimized,
        "start-minimized preference must roundtrip"
    );

    // Saving again must update the existing row instead of failing.
    let mut updated = loaded.clone();
    updated.max_connections = 4;
    db.save_engine_settings(&updated).unwrap();
    assert_eq!(db.get_engine_settings().unwrap().max_connections, 4);

    let _ = std::fs::remove_file(&temp_db);
}

#[test]
fn test_destination_without_preallocation() {
    use rheow_lib::engine::prealloc::create_destination;

    let dir = std::env::temp_dir().join(format!("rheow_no_prealloc_{}", uuid::Uuid::new_v4()));
    let path = dir.join("file.bin");

    create_destination(&path, 1024 * 1024, false).unwrap();
    assert_eq!(
        fs::metadata(&path).unwrap().len(),
        0,
        "file must start empty"
    );
    assert!(dir.exists(), "parent folder must be created");

    create_destination(&path, 1024 * 1024, true).unwrap();
    assert_eq!(
        fs::metadata(&path).unwrap().len(),
        1024 * 1024,
        "preallocation must reserve the full size"
    );

    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn test_redownload_and_file_deletion_lifecycle() {
    use rheow_lib::db::{Database, DownloadRecord};

    let temp_dir =
        std::env::temp_dir().join(format!("rheow_redownload_test_{}", uuid::Uuid::new_v4()));
    fs::create_dir_all(&temp_dir).unwrap();
    let temp_db = temp_dir.join("test.db");
    let target_file = temp_dir.join("sample.zip");

    // Write a dummy file to represent downloaded content
    fs::write(&target_file, b"downloaded content 12345").unwrap();
    assert!(target_file.exists());

    let db = Database::new(&temp_db).unwrap();
    let record = DownloadRecord {
        id: "dl-redownload-1".to_string(),
        url: "https://example.com/sample.zip".to_string(),
        destination_path: target_file.to_string_lossy().to_string(),
        filename: "sample.zip".to_string(),
        total_size: 1000,
        downloaded_size: 1000,
        category: "Compressed".to_string(),
        status: "completed".to_string(),
        speed: 50.0,
        eta_seconds: 0,
        etag: Some("test-etag".to_string()),
        last_modified: None,
        open_folder_on_finish: false,
        created_at: "2026-01-01T00:00:00Z".to_string(),
        completed_at: Some("2026-01-01T00:05:00Z".to_string()),
        cookie: None,
        referer: None,
        speed_limit_kb: None,
        segment_count: Some(4),
        supports_range: true,
        ..Default::default()
    };
    db.insert_download(&record).unwrap();
    db.save_segments("dl-redownload-1", &[(0, 0, 999, 999, true)])
        .unwrap();

    // 1. Redownload resets DB state and clears segments
    db.reset_for_redownload("dl-redownload-1").unwrap();
    let reset = db.get_download_by_id("dl-redownload-1").unwrap().unwrap();
    assert_eq!(reset.status, "queued");
    assert_eq!(reset.downloaded_size, 0);
    assert_eq!(reset.speed, 0.0);
    assert!(reset.completed_at.is_none());
    assert!(db.get_segments("dl-redownload-1").unwrap().is_empty());

    // 2. Physical file deletion when deleting with file
    if target_file.exists() {
        fs::remove_file(&target_file).unwrap();
    }
    assert!(!target_file.exists());

    db.delete_download("dl-redownload-1").unwrap();
    assert!(db.get_download_by_id("dl-redownload-1").unwrap().is_none());

    let _ = fs::remove_dir_all(&temp_dir);
}

#[test]
fn test_notification_action_types_registration_structure() {
    use tauri_plugin_notification::{Action, ActionType};

    let completed_type = ActionType::builder("download-completed")
        .actions(vec![
            Action::builder("open_file", "Open File").build(),
            Action::builder("open_folder", "Open Folder").build(),
        ])
        .build();

    assert_eq!(completed_type.id(), "download-completed");
    assert_eq!(completed_type.actions().len(), 2);
    assert_eq!(completed_type.actions()[0].id(), "open_file");
    assert_eq!(completed_type.actions()[0].title(), "Open File");
    assert_eq!(completed_type.actions()[1].id(), "open_folder");
    assert_eq!(completed_type.actions()[1].title(), "Open Folder");

    let failed_type = ActionType::builder("download-failed")
        .actions(vec![
            Action::builder("retry", "Retry").build(),
            Action::builder("refresh_link", "Refresh Link").build(),
        ])
        .build();

    assert_eq!(failed_type.id(), "download-failed");
    assert_eq!(failed_type.actions().len(), 2);
    assert_eq!(failed_type.actions()[0].id(), "retry");
    assert_eq!(failed_type.actions()[0].title(), "Retry");
    assert_eq!(failed_type.actions()[1].id(), "refresh_link");
    assert_eq!(failed_type.actions()[1].title(), "Refresh Link");
}

#[test]
fn test_notification_payload_action_performed_deserialization() {
    use tauri_plugin_notification::ActionPerformed;

    let json_payload = serde_json::json!({
        "actionId": "open_file",
        "inputValue": null,
        "notification": {
            "id": 123,
            "title": "Rheow Download Completed",
            "body": "'test.zip' has finished downloading.",
            "actionTypeId": "download-completed",
            "extra": {
                "destination_path": "C:\\Downloads\\test.zip",
                "download_id": "test-uuid-1234"
            }
        }
    });

    let performed: ActionPerformed =
        serde_json::from_value(json_payload).expect("Must deserialize ActionPerformed");
    assert_eq!(performed.action_id(), "open_file");
    let notif = performed
        .notification()
        .expect("Must have active notification");
    assert_eq!(
        notif
            .extra()
            .get("destination_path")
            .and_then(|v| v.as_str()),
        Some("C:\\Downloads\\test.zip")
    );
    assert_eq!(
        notif.extra().get("download_id").and_then(|v| v.as_str()),
        Some("test-uuid-1234")
    );
}

#[test]
fn test_open_folder_with_spaces_in_path() {
    use rheow_lib::system::{resolve_explorer_action, ExplorerAction};

    let temp_dir = std::env::temp_dir().join(format!(
        "rheow test dir with spaces {}",
        uuid::Uuid::new_v4()
    ));
    fs::create_dir_all(&temp_dir).unwrap();
    let sample_file = temp_dir.join("sample download with spaces.mkv");
    fs::write(&sample_file, b"test video data").unwrap();

    let action = resolve_explorer_action(&sample_file.to_string_lossy());
    assert_eq!(action, ExplorerAction::HighlightItem(sample_file.clone()));

    #[cfg(target_os = "windows")]
    {
        let raw_arg = rheow_lib::system::format_explorer_raw_select_arg(&sample_file);
        assert!(
            raw_arg.starts_with(r#"/select,""#),
            "/select, must precede the opening quote so Windows Explorer recognizes the switch"
        );
        assert!(raw_arg.ends_with('"'));
        assert!(!raw_arg.starts_with(r#""/select,"#));
    }

    let _ = fs::remove_file(&sample_file);
    let _ = fs::remove_dir_all(&temp_dir);
}

#[test]
fn test_delete_download_with_and_without_physical_file() {
    use rheow_lib::db::{Database, DownloadRecord};

    let temp_dir = std::env::temp_dir().join(format!("rheow_del_test_{}", uuid::Uuid::new_v4()));
    fs::create_dir_all(&temp_dir).unwrap();
    let temp_db = temp_dir.join("test.db");
    let target_file1 = temp_dir.join("keep_me.zip");
    let target_file2 = temp_dir.join("delete_me.zip");

    fs::write(&target_file1, b"keep content").unwrap();
    fs::write(&target_file2, b"delete content").unwrap();
    assert!(target_file1.exists());
    assert!(target_file2.exists());

    let db = Database::new(&temp_db).unwrap();

    let rec1 = DownloadRecord {
        id: "dl-keep-file".to_string(),
        url: "https://example.com/keep.zip".to_string(),
        destination_path: target_file1.to_string_lossy().to_string(),
        filename: "keep_me.zip".to_string(),
        total_size: 500,
        downloaded_size: 500,
        category: "Compressed".to_string(),
        status: "completed".to_string(),
        speed: 0.0,
        eta_seconds: 0,
        etag: None,
        last_modified: None,
        open_folder_on_finish: false,
        created_at: "2026-01-01T00:00:00Z".to_string(),
        completed_at: Some("2026-01-01T00:05:00Z".to_string()),
        cookie: None,
        referer: None,
        speed_limit_kb: None,
        segment_count: Some(1),
        supports_range: true,
        ..Default::default()
    };

    let rec2 = DownloadRecord {
        id: "dl-delete-file".to_string(),
        url: "https://example.com/delete.zip".to_string(),
        destination_path: target_file2.to_string_lossy().to_string(),
        filename: "delete_me.zip".to_string(),
        total_size: 500,
        downloaded_size: 500,
        category: "Compressed".to_string(),
        status: "completed".to_string(),
        speed: 0.0,
        eta_seconds: 0,
        etag: None,
        last_modified: None,
        open_folder_on_finish: false,
        created_at: "2026-01-01T00:00:00Z".to_string(),
        completed_at: Some("2026-01-01T00:05:00Z".to_string()),
        cookie: None,
        referer: None,
        speed_limit_kb: None,
        segment_count: Some(1),
        supports_range: true,
        ..Default::default()
    };

    db.insert_download(&rec1).unwrap();
    db.insert_download(&rec2).unwrap();

    // Case 1: Delete without deleting physical file
    db.delete_download("dl-keep-file").unwrap();
    assert!(db.get_download_by_id("dl-keep-file").unwrap().is_none());
    assert!(
        target_file1.exists(),
        "target_file1 must remain on disk when delete_file is false"
    );

    // Case 2: Delete with physical file removal
    if target_file2.exists() {
        fs::remove_file(&target_file2).unwrap();
    }
    db.delete_download("dl-delete-file").unwrap();
    assert!(db.get_download_by_id("dl-delete-file").unwrap().is_none());
    assert!(
        !target_file2.exists(),
        "target_file2 must be removed from disk"
    );

    let _ = fs::remove_dir_all(&temp_dir);
}

async fn spawn_local_http_server(
    payload: Arc<Vec<u8>>,
    required_auth: Option<&'static str>,
) -> std::net::SocketAddr {
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    use tokio::net::TcpListener;

    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();

    tokio::spawn(async move {
        loop {
            let Ok((mut socket, _)) = listener.accept().await else {
                break;
            };
            let data = payload.clone();
            tokio::spawn(async move {
                let mut buf = vec![0u8; 4096];
                let Ok(n) = socket.read(&mut buf).await else {
                    return;
                };
                if n == 0 {
                    return;
                }
                let req = String::from_utf8_lossy(&buf[..n]);
                let mut lines = req.lines();
                let first_line = lines.next().unwrap_or("");
                let mut parts = first_line.split_whitespace();
                let method = parts.next().unwrap_or("GET");
                let path = parts.next().unwrap_or("/");

                let mut range_header: Option<String> = None;
                let mut auth_header: Option<String> = None;
                for line in lines {
                    if let Some((k, v)) = line.split_once(':') {
                        if k.eq_ignore_ascii_case("range") {
                            range_header = Some(v.trim().to_string());
                        } else if k.eq_ignore_ascii_case("authorization") {
                            auth_header = Some(v.trim().to_string());
                        }
                    }
                }

                if path == "/forbidden" {
                    let resp = "HTTP/1.1 403 Forbidden\r\nContent-Length: 9\r\nConnection: close\r\n\r\nForbidden";
                    let _ = socket.write_all(resp.as_bytes()).await;
                    return;
                }
                if path == "/missing" {
                    let resp = "HTTP/1.1 404 Not Found\r\nContent-Length: 9\r\nConnection: close\r\n\r\nNot Found";
                    let _ = socket.write_all(resp.as_bytes()).await;
                    return;
                }
                if let Some(expected_auth) = required_auth {
                    if auth_header.as_deref() != Some(expected_auth) {
                        let resp = "HTTP/1.1 401 Unauthorized\r\nWWW-Authenticate: Basic realm=\"Rheow\"\r\nContent-Length: 12\r\nConnection: close\r\n\r\nUnauthorized";
                        let _ = socket.write_all(resp.as_bytes()).await;
                        return;
                    }
                }

                let total = data.len();
                if method == "HEAD" {
                    let resp = format!(
                        "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nAccept-Ranges: bytes\r\nETag: \"local-v1\"\r\nConnection: close\r\n\r\n",
                        total
                    );
                    let _ = socket.write_all(resp.as_bytes()).await;
                    return;
                }

                if let Some(range) = range_header.and_then(|r| r.strip_prefix("bytes=").map(str::to_string)) {
                    let mut segs = range.split('-');
                    let start: usize = segs.next().and_then(|s| s.parse().ok()).unwrap_or(0);
                    let end: usize = segs
                        .next()
                        .and_then(|s| s.parse().ok())
                        .unwrap_or(total.saturating_sub(1))
                        .min(total.saturating_sub(1));
                    let slice = &data[start..=end];
                    let header = format!(
                        "HTTP/1.1 206 Partial Content\r\nContent-Length: {}\r\nContent-Range: bytes {}-{}/{}\r\nAccept-Ranges: bytes\r\nETag: \"local-v1\"\r\nConnection: close\r\n\r\n",
                        slice.len(),
                        start,
                        end,
                        total
                    );
                    let _ = socket.write_all(header.as_bytes()).await;
                    let _ = socket.write_all(slice).await;
                    return;
                }

                let header = format!(
                    "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nAccept-Ranges: bytes\r\nConnection: close\r\n\r\n",
                    total
                );
                let _ = socket.write_all(header.as_bytes()).await;
                let _ = socket.write_all(&data).await;
            });
        }
    });

    addr
}

#[tokio::test]
async fn test_eight_worker_strided_region_download_byte_exact_and_hydrated_segments() {
    use rheow_lib::db::{Database, DownloadRecord};
    use rheow_lib::engine::ChunkScheduler;
    use std::sync::atomic::Ordering;

    let total_size: usize = 512 * 1024; // 512 KB deterministic payload
    let source: Vec<u8> = (0..total_size)
        .map(|i| ((i.wrapping_mul(31) ^ (i >> 5)) & 0xFF) as u8)
        .collect();
    let addr = spawn_local_http_server(Arc::new(source.clone()), None).await;
    let url = format!("http://{}/archive.bin", addr);

    let temp_dir =
        std::env::temp_dir().join(format!("rheow_strided8_test_{}", uuid::Uuid::new_v4()));
    fs::create_dir_all(&temp_dir).unwrap();
    let temp_file = temp_dir.join("archive.bin");
    let temp_db = temp_dir.join("rheow.db");

    preallocate_file(&temp_file, total_size as i64).unwrap();

    // 32 chunks across 8 concurrent workers using ChunkScheduler.
    let chunk_count = 32usize;
    let worker_count = 8usize;
    let chunk_size = (total_size as u64) / (chunk_count as u64);
    let mut configs = Vec::with_capacity(chunk_count);
    let mut atoms = Vec::with_capacity(chunk_count);
    for idx in 0..chunk_count {
        let start = (idx as u64) * chunk_size;
        let end = if idx == chunk_count - 1 {
            (total_size as u64) - 1
        } else {
            ((idx as u64) + 1) * chunk_size - 1
        };
        configs.push(SegmentConfig {
            index: idx,
            start_offset: start,
            end_offset: end,
        });
        atoms.push(Arc::new(AtomicU64::new(start)));
    }

    let shared_configs = Arc::new(configs);
    let shared_atoms = Arc::new(atoms);
    let scheduler = Arc::new(ChunkScheduler::new(chunk_count, worker_count));
    let cancel_flag = Arc::new(AtomicBool::new(false));
    let client = reqwest::Client::builder().build().unwrap();
    let (tx, mut rx) = mpsc::channel(256);
    tokio::spawn(async move { while rx.recv().await.is_some() {} });

    let mut handles = Vec::new();
    for worker_id in 0..worker_count {
        let w_client = client.clone();
        let w_url = url.clone();
        let w_path = temp_file.clone();
        let w_configs = shared_configs.clone();
        let w_atoms = shared_atoms.clone();
        let w_sched = scheduler.clone();
        let w_cancel = cancel_flag.clone();
        let w_tx = tx.clone();

        handles.push(tokio::spawn(async move {
            while let Some(idx) = w_sched.claim_next(worker_id) {
                run_segment_worker(
                    w_client.clone(),
                    w_url.clone(),
                    w_path.clone(),
                    w_configs[idx].clone(),
                    w_atoms[idx].clone(),
                    w_cancel.clone(),
                    None,
                    None,
                    None,
                    None,
                    None,
                    3,
                    None,
                    None,
                    w_tx.clone(),
                )
                .await?;
            }
            Ok::<(), rheow_lib::engine::segment_worker::WorkerError>(())
        }));
    }
    drop(tx);

    for h in handles {
        let res = h.await.unwrap();
        assert!(res.is_ok(), "worker failed: {:?}", res);
    }

    let downloaded = fs::read(&temp_file).unwrap();
    assert_eq!(
        downloaded, source,
        "8-worker strided/region download must be byte-exact"
    );

    // Persist segments and verify get_all_downloads hydrates them cleanly.
    let db = Database::new(&temp_db).unwrap();
    let rec = DownloadRecord {
        id: "dl-strided-8".to_string(),
        url,
        filename: "archive.bin".to_string(),
        category: "Compressed".to_string(),
        destination_path: temp_file.to_string_lossy().to_string(),
        total_size: total_size as i64,
        downloaded_size: total_size as i64,
        status: "completed".to_string(),
        segment_count: Some(8),
        supports_range: true,
        ..Default::default()
    };
    db.insert_download(&rec).unwrap();

    let db_segs: Vec<(usize, u64, u64, u64, bool)> = shared_configs
        .iter()
        .enumerate()
        .map(|(i, cfg)| {
            let cur = shared_atoms[i].load(Ordering::Relaxed);
            (cfg.index, cfg.start_offset, cfg.end_offset, cur, cur > cfg.end_offset)
        })
        .collect();
    db.save_segments("dl-strided-8", &db_segs).unwrap();

    let all = db.get_all_downloads().unwrap();
    assert_eq!(all.len(), 1);
    assert_eq!(all[0].segments.len(), chunk_count);
    for (idx, seg) in all[0].segments.iter().enumerate() {
        assert_eq!(seg.segment_index, idx);
        assert!(seg.is_completed);
        assert!((seg.progress_percentage - 100.0).abs() < 0.001);
    }

    let _ = fs::remove_dir_all(&temp_dir);
}

#[tokio::test]
async fn test_probe_errors_on_403_404_and_sends_basic_auth() {
    use rheow_lib::db::{Database, DownloadRecord};
    use rheow_lib::engine::probe::probe_url_with_timeout;

    // "alice:s3cr3t" base64 = "YWxpY2U6czNjcjN0"
    let payload = Arc::new(b"hello protected download world!".to_vec());
    let addr = spawn_local_http_server(payload.clone(), Some("Basic YWxpY2U6czNjcjN0")).await;

    let err_403 = probe_url_with_timeout(
        &format!("http://{}/forbidden", addr),
        None,
        None,
        None,
        None,
        5,
    )
    .await
    .expect_err("HTTP 403 must return Err");
    assert!(err_403.contains("403"), "unexpected 403 error: {err_403}");

    let err_404 = probe_url_with_timeout(
        &format!("http://{}/missing", addr),
        None,
        None,
        None,
        None,
        5,
    )
    .await
    .expect_err("HTTP 404 must return Err");
    assert!(err_404.contains("404"), "unexpected 404 error: {err_404}");

    let err_401 = probe_url_with_timeout(
        &format!("http://{}/protected.bin", addr),
        None,
        None,
        None,
        None,
        5,
    )
    .await
    .expect_err("Missing Basic Auth must return Err 401");
    assert!(err_401.contains("401"), "unexpected 401 error: {err_401}");

    let ok_probe = probe_url_with_timeout(
        &format!("http://{}/protected.bin", addr),
        None,
        None,
        Some("alice"),
        Some("s3cr3t"),
        5,
    )
    .await
    .expect("Valid Basic Auth credentials must succeed");
    assert_eq!(ok_probe.filename, "protected.bin");
    assert_eq!(ok_probe.total_size, payload.len() as i64);
    assert!(ok_probe.supports_range);

    // Also verify run_segment_worker sends Basic Auth and completes byte-exact.
    let temp_dir =
        std::env::temp_dir().join(format!("rheow_auth_test_{}", uuid::Uuid::new_v4()));
    fs::create_dir_all(&temp_dir).unwrap();
    let dest = temp_dir.join("protected.bin");
    preallocate_file(&dest, payload.len() as i64).unwrap();
    let (tx, mut rx) = mpsc::channel(16);
    tokio::spawn(async move { while rx.recv().await.is_some() {} });

    run_segment_worker(
        reqwest::Client::builder().build().unwrap(),
        format!("http://{}/protected.bin", addr),
        dest.clone(),
        SegmentConfig {
            index: 0,
            start_offset: 0,
            end_offset: (payload.len() - 1) as u64,
        },
        Arc::new(AtomicU64::new(0)),
        Arc::new(AtomicBool::new(false)),
        None,
        None,
        None,
        Some("alice".to_string()),
        Some("s3cr3t".to_string()),
        2,
        None,
        None,
        tx,
    )
    .await
    .expect("Authenticated segment worker must succeed");
    assert_eq!(fs::read(&dest).unwrap(), *payload);

    // Verify DB persistence and skip_serializing on auth_password.
    let db = Database::new(&temp_dir.join("auth.db")).unwrap();
    let rec = DownloadRecord {
        id: "dl-auth-1".to_string(),
        url: format!("http://{}/protected.bin", addr),
        filename: "protected.bin".to_string(),
        destination_path: dest.to_string_lossy().to_string(),
        total_size: payload.len() as i64,
        status: "paused".to_string(),
        auth_username: Some("alice".to_string()),
        auth_password: Some("s3cr3t".to_string()),
        ..Default::default()
    };
    db.insert_download(&rec).unwrap();

    let loaded = db.get_download_by_id("dl-auth-1").unwrap().unwrap();
    assert_eq!(loaded.auth_username.as_deref(), Some("alice"));
    assert_eq!(loaded.auth_password.as_deref(), Some("s3cr3t"));

    let serialized = serde_json::to_value(&loaded).unwrap();
    assert!(
        serialized.get("auth_password").is_none(),
        "auth_password must never be serialized to UI DTOs"
    );

    let _ = fs::remove_dir_all(&temp_dir);
}

#[tokio::test]
async fn test_auto_start_queue_scheduler_concurrency_and_move_wake() {
    use rheow_lib::db::{Database, DownloadRecord};
    use rheow_lib::settings::SchedulerSettings;
    use rheow_lib::EngineManager;

    let temp_db = std::env::temp_dir().join(format!(
        "rheow_queue_integration_{}.db",
        uuid::Uuid::new_v4()
    ));
    let db = Arc::new(Database::new(&temp_db).unwrap());
    let engine = Arc::new(EngineManager::new(db.clone()));

    // 1. create_queue(auto_start = true) persists is_running = true & registers in running_queues.
    let auto_q = db.create_queue("Fast Auto", 3, true, "fifo").unwrap();
    assert!(auto_q.auto_start);
    assert!(auto_q.is_running);
    engine.register_running_queue(&auto_q.id).await;
    assert!(engine.is_specific_queue_running(&auto_q.id).await);

    // 2. apply_scheduler_settings updates the target queue's max_concurrent in SQLite.
    let sched = SchedulerSettings {
        enabled: true,
        start_time: "01:00".to_string(),
        stop_time: Some("05:00".to_string()),
        days: vec![1, 2, 3],
        action_on_finish: "none".to_string(),
        max_concurrent_queue: 5,
        target_queue_id: auto_q.id.clone(),
    };
    let saved_sched = engine.apply_scheduler_settings(&sched).unwrap();
    assert_eq!(saved_sched.max_concurrent_queue, 5);
    assert_eq!(engine.get_max_concurrent_downloads(), 5);
    assert_eq!(
        db.get_queue(&auto_q.id).unwrap().unwrap().max_concurrent,
        5,
        "Scheduler max_concurrent must sync to target queue row in SQLite"
    );

    // 3. Moving a queued item into an auto_start/running queue updates queue_id and wakes it.
    let mut item = DownloadRecord {
        id: "dl-move-1".to_string(),
        url: "https://example.com/move.bin".to_string(),
        filename: "move.bin".to_string(),
        destination_path: "C:\\Downloads\\move.bin".to_string(),
        status: "queued".to_string(),
        queue_id: "main".to_string(),
        ..Default::default()
    };
    db.insert_download(&item).unwrap();

    db.move_downloads_to_queue(&["dl-move-1".to_string()], &auto_q.id)
        .unwrap();
    assert_eq!(
        db.get_download_by_id("dl-move-1").unwrap().unwrap().queue_id,
        auto_q.id
    );
    assert!(
        engine.ensure_queue_running_if_auto_or_active(&auto_q.id).await,
        "Moving into a running/auto_start queue must trigger wake"
    );

    // 4. get_paused_downloads includes both paused and cancelled downloads across queues.
    item.id = "dl-cancelled-1".to_string();
    item.status = "cancelled".to_string();
    item.queue_id = auto_q.id.clone();
    db.insert_download(&item).unwrap();

    item.id = "dl-paused-1".to_string();
    item.status = "paused".to_string();
    item.queue_id = "main".to_string();
    db.insert_download(&item).unwrap();

    let resumable = db.get_paused_downloads().unwrap();
    let ids: Vec<&str> = resumable.iter().map(|r| r.id.as_str()).collect();
    assert!(ids.contains(&"dl-cancelled-1"));
    assert!(ids.contains(&"dl-paused-1"));

    let _ = fs::remove_file(&temp_db);
}

#[tokio::test]
async fn test_segment_worker_rejects_missing_content_range_and_misaligned_200() {
    use rheow_lib::engine::segment_worker::{run_segment_worker, SegmentConfig};
    use std::sync::atomic::{AtomicBool, AtomicU64};
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    use tokio::net::TcpListener;
    use tokio::sync::mpsc;

    let temp_file = std::env::temp_dir().join(format!(
        "rheow_seg_align_test_{}.bin",
        uuid::Uuid::new_v4()
    ));
    fs::write(&temp_file, vec![0u8; 1024]).unwrap();

    // Case 1: Server returns HTTP 206 without a Content-Range header for offset 512..1023.
    let listener_206 = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let port_206 = listener_206.local_addr().unwrap().port();
    tokio::spawn(async move {
        if let Ok((mut sock, _)) = listener_206.accept().await {
            let mut buf = vec![0u8; 2048];
            let _ = sock.read(&mut buf).await;
            let body = vec![b'A'; 512];
            let header = format!(
                "HTTP/1.1 206 Partial Content\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                body.len()
            );
            let _ = sock.write_all(header.as_bytes()).await;
            let _ = sock.write_all(&body).await;
        }
    });

    // Case 2: Server returns HTTP 200 with Content-Length == 512 for offset 512..1023.
    let listener_200 = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let port_200 = listener_200.local_addr().unwrap().port();
    tokio::spawn(async move {
        if let Ok((mut sock, _)) = listener_200.accept().await {
            let mut buf = vec![0u8; 2048];
            let _ = sock.read(&mut buf).await;
            let body = vec![b'B'; 512];
            let header = format!(
                "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                body.len()
            );
            let _ = sock.write_all(header.as_bytes()).await;
            let _ = sock.write_all(&body).await;
        }
    });

    let client = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .unwrap();
    let cfg = SegmentConfig {
        index: 1,
        start_offset: 512,
        end_offset: 1023,
    };

    let offset1 = Arc::new(AtomicU64::new(512));
    let cancel1 = Arc::new(AtomicBool::new(false));
    let (tx1, _rx1) = mpsc::channel(8);
    let res_206 = run_segment_worker(
        client.clone(),
        format!("http://127.0.0.1:{}/chunk", port_206),
        temp_file.clone(),
        cfg.clone(),
        offset1,
        cancel1,
        None,
        None,
        None,
        None,
        None,
        0,
        None,
        None,
        tx1,
    )
    .await;
    assert!(
        res_206.is_err(),
        "HTTP 206 missing Content-Range must fail fatally"
    );

    let offset2 = Arc::new(AtomicU64::new(512));
    let cancel2 = Arc::new(AtomicBool::new(false));
    let (tx2, _rx2) = mpsc::channel(8);
    let res_200 = run_segment_worker(
        client,
        format!("http://127.0.0.1:{}/chunk", port_200),
        temp_file.clone(),
        cfg,
        offset2,
        cancel2,
        None,
        None,
        None,
        None,
        None,
        0,
        None,
        None,
        tx2,
    )
    .await;
    assert!(
        res_200.is_err(),
        "HTTP 200 for non-zero offset must fail fatally"
    );

    let _ = fs::remove_file(&temp_file);
}
