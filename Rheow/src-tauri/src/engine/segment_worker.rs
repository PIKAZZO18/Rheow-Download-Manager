use futures_util::StreamExt;
use reqwest::header::{HeaderMap, HeaderValue, CONTENT_RANGE, RANGE};
use std::fs::File;
use std::io::{Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::mpsc;

use super::limiter::TokenBucketLimiter;
use super::net::{send_with_safe_redirects, SafeRequestOptions};

#[derive(Clone)]
pub struct SegmentConfig {
    pub index: usize,
    pub start_offset: u64,
    pub end_offset: u64,
}

#[allow(dead_code)]
pub struct SegmentProgressUpdate {
    pub segment_index: usize,
    pub bytes_read: u64,
    pub current_offset: u64,
}

#[derive(Debug, Clone)]
pub enum WorkerError {
    DiskFull(String),
    Other(String),
}

impl std::fmt::Display for WorkerError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            WorkerError::DiskFull(msg) => write!(f, "{}", msg),
            WorkerError::Other(msg) => write!(f, "{}", msg),
        }
    }
}

impl std::error::Error for WorkerError {}

struct WorkerFailure {
    message: String,
    retryable: bool,
    is_disk_full: bool,
}

impl WorkerFailure {
    fn retryable(message: impl Into<String>) -> Self {
        Self {
            message: message.into(),
            retryable: true,
            is_disk_full: false,
        }
    }

    fn fatal(message: impl Into<String>) -> Self {
        Self {
            message: message.into(),
            retryable: false,
            is_disk_full: false,
        }
    }

    fn disk_full(message: impl Into<String>) -> Self {
        Self {
            message: message.into(),
            retryable: false,
            is_disk_full: true,
        }
    }
}

/// Downloads one byte range, retrying transient network failures from the last
/// successfully written offset. Fatal failures (bad range support, 4xx, etc.)
/// are surfaced immediately so a dead URL does not spin for `max_retries`.
#[allow(clippy::too_many_arguments)]
pub async fn run_segment_worker(
    client: reqwest::Client,
    url: String,
    file_path: PathBuf,
    config: SegmentConfig,
    current_offset_atomic: Arc<AtomicU64>,
    cancel_flag: Arc<AtomicBool>,
    cookie: Option<String>,
    referer: Option<String>,
    etag: Option<String>,
    auth_username: Option<String>,
    auth_password: Option<String>,
    max_retries: u32,
    limiter: Option<Arc<TokenBucketLimiter>>,
    global_limiter: Option<Arc<TokenBucketLimiter>>,
    progress_tx: mpsc::Sender<SegmentProgressUpdate>,
) -> Result<(), WorkerError> {
    let attempts = max_retries.min(50) + 1;
    let mut last_error = String::new();

    for attempt in 0..attempts {
        if cancel_flag.load(Ordering::Relaxed) {
            return Ok(());
        }

        match run_segment_once(
            &client,
            &url,
            &file_path,
            &config,
            &current_offset_atomic,
            &cancel_flag,
            cookie.as_deref(),
            referer.as_deref(),
            etag.as_deref(),
            auth_username.as_deref(),
            auth_password.as_deref(),
            limiter.as_deref(),
            global_limiter.as_deref(),
            &progress_tx,
        )
        .await
        {
            Ok(()) => return Ok(()),
            Err(failure) => {
                if failure.is_disk_full {
                    cancel_flag.store(true, Ordering::Relaxed);
                    return Err(WorkerError::DiskFull(failure.message));
                }

                if !failure.retryable {
                    return Err(WorkerError::Other(failure.message));
                }

                last_error = failure.message;
                if attempt + 1 >= attempts {
                    break;
                }

                // 250ms, 500ms, 1s, 2s, then 4s between attempts.
                let delay_ms = 250u64.saturating_mul(1u64 << attempt.min(4)).min(4000);
                tokio::time::sleep(Duration::from_millis(delay_ms)).await;
            }
        }
    }

    Err(WorkerError::Other(format!(
        "{} (gave up after {} attempts)",
        last_error, attempts
    )))
}

#[allow(clippy::too_many_arguments)]
async fn run_segment_once(
    client: &reqwest::Client,
    url: &str,
    file_path: &Path,
    config: &SegmentConfig,
    current_offset_atomic: &AtomicU64,
    cancel_flag: &AtomicBool,
    cookie: Option<&str>,
    referer: Option<&str>,
    etag: Option<&str>,
    auth_username: Option<&str>,
    auth_password: Option<&str>,
    limiter: Option<&TokenBucketLimiter>,
    global_limiter: Option<&TokenBucketLimiter>,
    progress_tx: &mpsc::Sender<SegmentProgressUpdate>,
) -> Result<(), WorkerFailure> {
    let current = current_offset_atomic.load(Ordering::Relaxed);
    if current > config.end_offset {
        return Ok(());
    }

    let mut headers = HeaderMap::new();
    let range_str = format!("bytes={}-{}", current, config.end_offset);
    if let Ok(val) = HeaderValue::from_str(&range_str) {
        headers.insert(RANGE, val);
    }
    if let Some(e) = etag {
        if let Ok(val) = HeaderValue::from_str(e) {
            headers.insert("If-Range", val);
        }
    }

    let req_opts = SafeRequestOptions {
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

    let resp = send_with_safe_redirects(client, url, &req_opts)
        .await
        .map_err(|e| {
            if e.is_policy() {
                WorkerFailure::fatal(format!(
                    "Segment {} blocked by redirect policy: {}",
                    config.index, e
                ))
            } else {
                WorkerFailure::retryable(format!("Segment {} request failed: {}", config.index, e))
            }
        })?;

    let expected_len = config.end_offset.saturating_sub(current) + 1;

    if resp.status() == reqwest::StatusCode::PARTIAL_CONTENT {
        // Strictly verify the server honoured the exact offset we asked for.
        // Missing, malformed, or mismatched Content-Range headers must be
        // rejected so misaligned bytes are never written to disk.
        let range_str = resp
            .headers()
            .get(CONTENT_RANGE)
            .and_then(|v| v.to_str().ok())
            .ok_or_else(|| {
                WorkerFailure::fatal(format!(
                    "Segment {} received HTTP 206 without a valid Content-Range header",
                    config.index
                ))
            })?;

        let server_start = parse_content_range_start(range_str).ok_or_else(|| {
            WorkerFailure::fatal(format!(
                "Segment {} received malformed Content-Range header: '{}'",
                config.index, range_str
            ))
        })?;

        if server_start != current {
            return Err(WorkerFailure::fatal(format!(
                "Segment {} requested offset {} but server returned offset {}",
                config.index, current, server_start
            )));
        }
    } else if resp.status().is_success() {
        // HTTP 200/2xx always starts from byte 0. Never accept it when
        // writing to a non-zero offset, and require exact length match.
        if current != 0 || resp.content_length() != Some(expected_len) {
            return Err(WorkerFailure::fatal(format!(
                "Segment {} was ignored by the server (HTTP {} at offset {} without a matching range); refusing to write misaligned data",
                config.index,
                resp.status(),
                current
            )));
        }
    } else {
        let status = resp.status();
        let message = format!("Segment {} returned HTTP {}", config.index, status);
        return Err(
            if status.is_server_error()
                || status == reqwest::StatusCode::REQUEST_TIMEOUT
                || status == reqwest::StatusCode::TOO_MANY_REQUESTS
            {
                WorkerFailure::retryable(message)
            } else {
                WorkerFailure::fatal(message)
            },
        );
    }

    let mut stream = resp.bytes_stream();
    let mut file = File::options()
        .write(true)
        .create(true)
        .open(file_path)
        .map_err(|e| {
            if crate::disk::is_disk_full_error(&e) {
                WorkerFailure::disk_full(format!(
                    "Disk is full opening file for segment {}: {}",
                    config.index, e
                ))
            } else {
                WorkerFailure::retryable(format!(
                    "Failed to open destination file for segment {}: {}",
                    config.index, e
                ))
            }
        })?;

    file.seek(SeekFrom::Start(current)).map_err(|e| {
        WorkerFailure::fatal(format!("Failed to seek segment {}: {}", config.index, e))
    })?;

    while let Some(chunk_result) = stream.next().await {
        if cancel_flag.load(Ordering::Relaxed) {
            break;
        }

        let chunk = chunk_result.map_err(|e| {
            WorkerFailure::retryable(format!("Stream error in segment {}: {}", config.index, e))
        })?;
        if chunk.is_empty() {
            continue;
        }

        let cur = current_offset_atomic.load(Ordering::Relaxed);
        let remaining = (config.end_offset + 1).saturating_sub(cur);
        if remaining == 0 {
            break;
        }
        let to_write_len = (chunk.len() as u64).min(remaining) as usize;

        // Speed throttling
        if let Some(gl) = global_limiter {
            gl.consume_with_cancel(to_write_len, Some(cancel_flag))
                .await;
        }
        if let Some(l) = limiter {
            l.consume_with_cancel(to_write_len, Some(cancel_flag)).await;
        }

        file.write_all(&chunk[..to_write_len]).map_err(|e| {
            if crate::disk::is_disk_full_error(&e) {
                WorkerFailure::disk_full(format!(
                    "Disk is full writing segment {}: {}",
                    config.index, e
                ))
            } else {
                WorkerFailure::retryable(format!(
                    "Disk write error in segment {}: {}",
                    config.index, e
                ))
            }
        })?;

        let len_u64 = to_write_len as u64;
        let new_offset = current_offset_atomic.fetch_add(len_u64, Ordering::Relaxed) + len_u64;

        let _ = progress_tx
            .send(SegmentProgressUpdate {
                segment_index: config.index,
                bytes_read: len_u64,
                current_offset: new_offset,
            })
            .await;

        if new_offset > config.end_offset {
            break;
        }

        if to_write_len < chunk.len() {
            // The requested range is fully written; ignore trailing bytes.
            break;
        }
    }

    file.flush().map_err(|e| {
        if crate::disk::is_disk_full_error(&e) {
            WorkerFailure::disk_full(format!(
                "Disk is full flushing segment {}: {}",
                config.index, e
            ))
        } else {
            WorkerFailure::retryable(format!("Failed to flush segment {}: {}", config.index, e))
        }
    })?;

    Ok(())
}

/// Parses a `Content-Range` header of the form `bytes <start>-<end>/<total>`
/// (case-insensitive unit, `*` allowed for total) and returns `<start>` if
/// `<start> <= <end>`.
fn parse_content_range_start(header_value: &str) -> Option<u64> {
    let trimmed = header_value.trim();
    if trimmed.len() < 6 || !trimmed[..6].eq_ignore_ascii_case("bytes ") {
        return None;
    }
    let range_spec = trimmed[6..].trim();
    let (span, _total) = range_spec.split_once('/')?;
    let (start_str, end_str) = span.split_once('-')?;
    let start = start_str.trim().parse::<u64>().ok()?;
    let end = end_str.trim().parse::<u64>().ok()?;
    if start > end {
        return None;
    }
    Some(start)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_content_range_start_case_insensitively_and_rejects_malformed() {
        assert_eq!(parse_content_range_start("bytes 500-999/1000"), Some(500));
        assert_eq!(parse_content_range_start("Bytes 0-1023/*"), Some(0));
        assert_eq!(parse_content_range_start("BYTES 128-255/1024"), Some(128));
        assert_eq!(parse_content_range_start("bytes */1000"), None);
        assert_eq!(parse_content_range_start("bytes 500-400/1000"), None);
        assert_eq!(parse_content_range_start("items 0-10/20"), None);
        assert_eq!(parse_content_range_start(""), None);
    }
}
