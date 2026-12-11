use crate::engine::net::{
    is_same_origin_url, send_with_safe_redirects, url_has_non_public_literal,
    url_resolves_to_non_public_ip, SafeRequestOptions,
};
use crate::engine::prealloc::sanitize_filename_component;
use futures_util::StreamExt;
use reqwest::header::HeaderMap;
use serde::Serialize;
use std::collections::{HashSet, VecDeque};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter};

const MAX_PAGES: usize = 150;
const MAX_ASSETS: usize = 500;
const MAX_HTML_BYTES: usize = 5 * 1024 * 1024;
const REQUEST_TIMEOUT_SECS: u64 = 15;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GrabbedAssetPayload {
    pub id: String,
    pub url: String,
    pub filename: String,
    pub category: String,
    pub size: i64,
    pub mime_type: String,
    pub depth: usize,
    pub source_page: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GrabberProgressPayload {
    pub running: bool,
    pub pages_scanned: usize,
    pub files_found: usize,
    pub current_url: String,
    pub done: bool,
    pub error: Option<String>,
}

pub struct GrabberManager {
    active_cancel: Mutex<Option<Arc<AtomicBool>>>,
    running: Arc<AtomicBool>,
}

impl Default for GrabberManager {
    fn default() -> Self {
        Self::new()
    }
}

impl GrabberManager {
    pub fn new() -> Self {
        Self {
            active_cancel: Mutex::new(None),
            running: Arc::new(AtomicBool::new(false)),
        }
    }

    pub fn stop(&self, app: &AppHandle) {
        if let Ok(mut guard) = self.active_cancel.lock() {
            if let Some(flag) = guard.take() {
                flag.store(true, Ordering::Relaxed);
            }
        }
        self.running.store(false, Ordering::Relaxed);
        let _ = app.emit(
            "site-grabber-progress",
            GrabberProgressPayload {
                running: false,
                pages_scanned: 0,
                files_found: 0,
                current_url: String::new(),
                done: true,
                error: None,
            },
        );
    }

    pub async fn start_grab(
        &self,
        app: AppHandle,
        root_url_raw: String,
        max_depth: usize,
        filter: Option<String>,
    ) -> Result<(), String> {
        let trimmed = root_url_raw.trim();
        let root_url = reqwest::Url::parse(trimmed)
            .map_err(|e| format!("Invalid URL: {e}"))?;
        if root_url.scheme() != "http" && root_url.scheme() != "https" {
            return Err("Only http:// and https:// URLs are supported".to_string());
        }
        let root_host = root_url
            .host_str()
            .ok_or_else(|| "URL must contain a valid hostname".to_string())?
            .to_ascii_lowercase();

        // Cancel any previous scan cleanly with a dedicated per-scan flag so
        // an in-flight previous task cannot leak events into the new scan.
        let cancel_flag = Arc::new(AtomicBool::new(false));
        if let Ok(mut guard) = self.active_cancel.lock() {
            if let Some(prev) = guard.replace(cancel_flag.clone()) {
                prev.store(true, Ordering::Relaxed);
            }
        }
        self.running.store(true, Ordering::Relaxed);

        let depth_limit = max_depth.clamp(1, 3);
        let active_filter = filter.unwrap_or_else(|| "all".to_string()).to_ascii_lowercase();
        let running_flag = self.running.clone();

        tokio::spawn(async move {
            run_grab_task(
                app,
                root_url,
                root_host,
                depth_limit,
                active_filter,
                cancel_flag,
                running_flag,
            )
            .await;
        });

        Ok(())
    }
}

async fn run_grab_task(
    app: AppHandle,
    root_url: reqwest::Url,
    root_host: String,
    depth_limit: usize,
    active_filter: String,
    cancel_flag: Arc<AtomicBool>,
    running_flag: Arc<AtomicBool>,
) {
    let client = match reqwest::Client::builder()
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) RheowSiteGrabber/1.0")
        .timeout(Duration::from_secs(REQUEST_TIMEOUT_SECS))
        .redirect(reqwest::redirect::Policy::none())
        .build()
    {
        Ok(c) => c,
        Err(e) => {
            running_flag.store(false, Ordering::Relaxed);
            let _ = app.emit(
                "site-grabber-progress",
                GrabberProgressPayload {
                    running: false,
                    pages_scanned: 0,
                    files_found: 0,
                    current_url: root_url.to_string(),
                    done: true,
                    error: Some(format!("HTTP client initialization failed: {e}")),
                },
            );
            return;
        }
    };

    let root_is_non_public = url_resolves_to_non_public_ip(&root_url)
        .await
        .unwrap_or_else(|_| url_has_non_public_literal(&root_url));

    let mut queue: VecDeque<(reqwest::Url, usize)> = VecDeque::new();
    let mut visited_pages: HashSet<String> = HashSet::new();
    let mut seen_assets: HashSet<String> = HashSet::new();
    let mut pages_scanned = 0usize;
    let mut files_found = 0usize;

    let mut start_normalized = root_url.clone();
    start_normalized.set_fragment(None);
    visited_pages.insert(start_normalized.as_str().to_string());
    queue.push_back((start_normalized, 0));

    let _ = app.emit(
        "site-grabber-progress",
        GrabberProgressPayload {
            running: true,
            pages_scanned: 0,
            files_found: 0,
            current_url: root_url.to_string(),
            done: false,
            error: None,
        },
    );

    let mut last_error: Option<String> = None;

    while let Some((page_url, depth)) = queue.pop_front() {
        if cancel_flag.load(Ordering::Relaxed)
            || pages_scanned >= MAX_PAGES
            || files_found >= MAX_ASSETS
        {
            break;
        }

        let page_str = page_url.as_str().to_string();
        pages_scanned += 1;

        let _ = app.emit(
            "site-grabber-progress",
            GrabberProgressPayload {
                running: true,
                pages_scanned,
                files_found,
                current_url: page_str.clone(),
                done: false,
                error: None,
            },
        );

        let empty_headers = HeaderMap::new();
        let page_opts = SafeRequestOptions {
            method: reqwest::Method::GET,
            headers: &empty_headers,
            cookie: None,
            referer: None,
            auth_username: None,
            auth_password: None,
            max_redirects: 5,
            enforce_same_host: Some(&root_host),
            block_non_public_initial: !root_is_non_public,
        };
        let resp = match send_with_safe_redirects(&client, page_url.as_str(), &page_opts).await {
            Ok(r) => r,
            Err(err) => {
                if pages_scanned == 1 {
                    last_error = Some(format!("Failed to fetch target URL: {err}"));
                }
                continue;
            }
        };

        if !resp.status().is_success() {
            if pages_scanned == 1 {
                last_error = Some(format!("Server returned HTTP {}", resp.status()));
            }
            continue;
        }

        let content_type = resp
            .headers()
            .get(reqwest::header::CONTENT_TYPE)
            .and_then(|v| v.to_str().ok())
            .unwrap_or("")
            .to_ascii_lowercase();

        // If the target URL itself is a binary/downloadable asset rather than HTML, emit it directly.
        if !content_type.contains("text/html") && !content_type.contains("application/xhtml") {
            let size = resp.content_length().map(|n| n as i64).unwrap_or(-1);
            if emit_asset_if_matched(
                &app,
                &page_url,
                &page_str,
                depth,
                size,
                &content_type,
                &active_filter,
                &mut seen_assets,
            ) {
                files_found += 1;
            }
            continue;
        }

        let html = match read_capped_text(resp, MAX_HTML_BYTES).await {
            Ok(body) => body,
            Err(_) => continue,
        };

        let links = extract_links_from_html(&html, &page_url);
        let mut candidate_assets: Vec<reqwest::Url> = Vec::new();

        for link in links {
            if cancel_flag.load(Ordering::Relaxed) || files_found >= MAX_ASSETS {
                break;
            }

            let link_str = link.as_str().to_string();
            let category = classify_url(&link);

            if is_probable_asset(&link) {
                // Prevent SSRF to loopback/private hosts: when crawling a
                // public site, never queue links with non-public literals; when
                // crawling a local/non-public site, stay strictly same-origin.
                let allowed_asset_target = if root_is_non_public {
                    is_same_origin_url(&link, &root_url)
                } else {
                    !url_has_non_public_literal(&link)
                };
                if allowed_asset_target
                    && category_matches_filter(&category, &active_filter)
                    && !seen_assets.contains(&link_str)
                {
                    candidate_assets.push(link);
                }
            } else if depth + 1 < depth_limit
                && is_same_host(&link, &root_host)
                && is_navigable_page(&link)
                && !visited_pages.contains(&link_str)
                && visited_pages.len() < MAX_PAGES
            {
                visited_pages.insert(link_str);
                queue.push_back((link, depth + 1));
            }
        }

        // Probe discovered asset sizes with up to 4 lightweight concurrent HEAD requests.
        let mut idx = 0usize;
        while idx < candidate_assets.len() {
            if cancel_flag.load(Ordering::Relaxed) || files_found >= MAX_ASSETS {
                break;
            }
            let batch_end = (idx + 4).min(candidate_assets.len());
            let mut handles = Vec::new();
            for asset_url in &candidate_assets[idx..batch_end] {
                let c = client.clone();
                let u = asset_url.clone();
                let block_non_public = !root_is_non_public;
                let required_host = if root_is_non_public {
                    Some(root_host.clone())
                } else {
                    None
                };
                handles.push(tokio::spawn(async move {
                    probe_asset_head(&c, &u, block_non_public, required_host.as_deref()).await
                }));
            }

            for (offset, handle) in handles.into_iter().enumerate() {
                if files_found >= MAX_ASSETS {
                    break;
                }
                let asset_url = &candidate_assets[idx + offset];
                let (size, mime) = handle.await.unwrap_or((-1, String::new()));
                if emit_asset_if_matched(
                    &app,
                    asset_url,
                    &page_str,
                    depth + 1,
                    size,
                    &mime,
                    &active_filter,
                    &mut seen_assets,
                ) {
                    files_found += 1;
                }
            }
            idx = batch_end;
        }
    }

    running_flag.store(false, Ordering::Relaxed);
    let _ = app.emit(
        "site-grabber-progress",
        GrabberProgressPayload {
            running: false,
            pages_scanned,
            files_found,
            current_url: String::new(),
            done: true,
            error: last_error,
        },
    );
}

async fn read_capped_text(resp: reqwest::Response, max_bytes: usize) -> Result<String, String> {
    let mut stream = resp.bytes_stream();
    let mut buf = Vec::new();
    while let Some(chunk_res) = stream.next().await {
        let chunk = chunk_res.map_err(|e| e.to_string())?;
        let remaining = max_bytes.saturating_sub(buf.len());
        if remaining == 0 {
            break;
        }
        let take = chunk.len().min(remaining);
        buf.extend_from_slice(&chunk[..take]);
        if buf.len() >= max_bytes {
            break;
        }
    }
    Ok(String::from_utf8_lossy(&buf).into_owned())
}

async fn probe_asset_head(
    client: &reqwest::Client,
    url: &reqwest::Url,
    block_non_public: bool,
    enforce_same_host: Option<&str>,
) -> (i64, String) {
    let empty_headers = HeaderMap::new();
    let opts = SafeRequestOptions {
        method: reqwest::Method::HEAD,
        headers: &empty_headers,
        cookie: None,
        referer: None,
        auth_username: None,
        auth_password: None,
        max_redirects: 5,
        enforce_same_host,
        block_non_public_initial: block_non_public,
    };
    match send_with_safe_redirects(client, url.as_str(), &opts).await {
        Ok(resp) if resp.status().is_success() => {
            let size = resp
                .content_length()
                .and_then(|n| i64::try_from(n).ok())
                .unwrap_or(-1);
            let mime = resp
                .headers()
                .get(reqwest::header::CONTENT_TYPE)
                .and_then(|v| v.to_str().ok())
                .unwrap_or("")
                .split(';')
                .next()
                .unwrap_or("")
                .trim()
                .to_string();
            (size, mime)
        }
        _ => (-1, String::new()),
    }
}

#[allow(clippy::too_many_arguments)]
fn emit_asset_if_matched(
    app: &AppHandle,
    url: &reqwest::Url,
    source_page: &str,
    depth: usize,
    size: i64,
    mime_hint: &str,
    active_filter: &str,
    seen_assets: &mut HashSet<String>,
) -> bool {
    let url_str = url.as_str().to_string();
    if seen_assets.contains(&url_str) {
        return false;
    }

    let filename = sanitize_filename_component(&filename_from_url(url));
    let category = classify_filename_or_mime(&filename, mime_hint);
    if !category_matches_filter(&category, active_filter) {
        return false;
    }

    seen_assets.insert(url_str.clone());
    let mime_type = if !mime_hint.is_empty() {
        mime_hint.to_string()
    } else {
        guess_mime_from_ext(&filename)
    };

    let payload = GrabbedAssetPayload {
        id: uuid::Uuid::new_v4().to_string(),
        url: url_str,
        filename,
        category,
        size,
        mime_type,
        depth,
        source_page: source_page.to_string(),
    };
    let _ = app.emit("site-grabber-item", payload);
    true
}

pub fn is_same_host(url: &reqwest::Url, root_host: &str) -> bool {
    url.host_str()
        .map(|h| h.eq_ignore_ascii_case(root_host))
        .unwrap_or(false)
}

pub fn extract_links_from_html(html: &str, base_url: &reqwest::Url) -> Vec<reqwest::Url> {
    let lower = html.to_ascii_lowercase();
    let bytes = html.as_bytes();
    let lower_bytes = lower.as_bytes();
    let mut results = Vec::new();
    let mut seen = HashSet::new();

    for attr in ["href", "src"] {
        let mut cursor = 0usize;
        while let Some(pos) = lower[cursor..].find(attr) {
            let abs_pos = cursor + pos;
            cursor = abs_pos + attr.len();

            // Must be preceded by whitespace so we don't match data-href/etc.
            if abs_pos == 0 || !lower_bytes[abs_pos - 1].is_ascii_whitespace() {
                continue;
            }

            let mut i = cursor;
            while i < bytes.len() && bytes[i].is_ascii_whitespace() {
                i += 1;
            }
            if i >= bytes.len() || bytes[i] != b'=' {
                continue;
            }
            i += 1;
            while i < bytes.len() && bytes[i].is_ascii_whitespace() {
                i += 1;
            }
            if i >= bytes.len() {
                break;
            }

            let raw_val = if bytes[i] == b'"' || bytes[i] == b'\'' {
                let quote = bytes[i];
                let start = i + 1;
                if let Some(end_rel) = bytes[start..].iter().position(|&b| b == quote) {
                    cursor = start + end_rel + 1;
                    &html[start..start + end_rel]
                } else {
                    continue;
                }
            } else {
                let start = i;
                let mut end = start;
                while end < bytes.len() && !bytes[end].is_ascii_whitespace() && bytes[end] != b'>'
                {
                    end += 1;
                }
                cursor = end;
                &html[start..end]
            };

            let trimmed = raw_val.trim();
            if trimmed.is_empty()
                || trimmed.starts_with('#')
                || trimmed.starts_with("javascript:")
                || trimmed.starts_with("mailto:")
                || trimmed.starts_with("data:")
            {
                continue;
            }

            if let Ok(mut resolved) = base_url.join(trimmed) {
                if resolved.scheme() == "http" || resolved.scheme() == "https" {
                    resolved.set_fragment(None);
                    let s = resolved.as_str().to_string();
                    if seen.insert(s) {
                        results.push(resolved);
                    }
                }
            }
        }
    }

    results
}

fn extension_of(path_or_name: &str) -> String {
    path_or_name
        .rsplit('.')
        .next()
        .map(|s| s.to_ascii_lowercase())
        .unwrap_or_default()
}

pub fn filename_from_url(url: &reqwest::Url) -> String {
    let raw = url
        .path_segments()
        .and_then(|mut s| s.next_back())
        .filter(|s| !s.is_empty())
        .unwrap_or("index.bin");
    raw.split('?').next().unwrap_or(raw).to_string()
}

pub fn is_probable_asset(url: &reqwest::Url) -> bool {
    let ext = extension_of(&filename_from_url(url));
    matches!(
        ext.as_str(),
        "zip"
            | "rar"
            | "7z"
            | "tar"
            | "gz"
            | "bz2"
            | "xz"
            | "iso"
            | "tgz"
            | "exe"
            | "msi"
            | "dmg"
            | "pkg"
            | "deb"
            | "rpm"
            | "apk"
            | "appimage"
            | "mp4"
            | "mkv"
            | "avi"
            | "mov"
            | "webm"
            | "flv"
            | "wmv"
            | "m4v"
            | "ts"
            | "mp3"
            | "flac"
            | "wav"
            | "aac"
            | "ogg"
            | "m4a"
            | "opus"
            | "pdf"
            | "doc"
            | "docx"
            | "xls"
            | "xlsx"
            | "ppt"
            | "pptx"
            | "epub"
            | "csv"
            | "bin"
            | "img"
            | "sig"
            | "sha256"
            | "torrent"
    )
}

fn is_navigable_page(url: &reqwest::Url) -> bool {
    let ext = extension_of(&filename_from_url(url));
    if ext.is_empty() || matches!(ext.as_str(), "html" | "htm" | "php" | "asp" | "aspx" | "jsp") {
        return true;
    }
    // Avoid crawling CSS, JS, fonts, SVG, PNG, JPG, GIF, ICO, WebP as HTML pages.
    !matches!(
        ext.as_str(),
        "css"
            | "js"
            | "mjs"
            | "map"
            | "woff"
            | "woff2"
            | "ttf"
            | "otf"
            | "eot"
            | "svg"
            | "png"
            | "jpg"
            | "jpeg"
            | "gif"
            | "webp"
            | "ico"
            | "xml"
            | "json"
    )
}

pub fn classify_url(url: &reqwest::Url) -> String {
    classify_filename_or_mime(&filename_from_url(url), "")
}

pub fn classify_filename_or_mime(filename: &str, mime: &str) -> String {
    let ext = extension_of(filename);
    if matches!(
        ext.as_str(),
        "zip" | "rar" | "7z" | "tar" | "gz" | "bz2" | "xz" | "iso" | "tgz"
    ) {
        return "Compressed".to_string();
    }
    if matches!(
        ext.as_str(),
        "exe" | "msi" | "dmg" | "pkg" | "deb" | "rpm" | "apk" | "appimage"
    ) {
        return "Programs".to_string();
    }
    if matches!(
        ext.as_str(),
        "mp4" | "mkv" | "avi" | "mov" | "webm" | "flv" | "wmv" | "m4v" | "ts"
    ) {
        return "Video".to_string();
    }
    if matches!(
        ext.as_str(),
        "pdf" | "doc" | "docx" | "xls" | "xlsx" | "pptx" | "ppt" | "txt" | "epub" | "csv"
    ) {
        return "Documents".to_string();
    }
    if matches!(
        ext.as_str(),
        "mp3" | "flac" | "wav" | "aac" | "ogg" | "m4a" | "opus"
    ) {
        return "Music".to_string();
    }

    let m = mime.to_ascii_lowercase();
    if m.starts_with("video/") {
        "Video".to_string()
    } else if m.starts_with("audio/") {
        "Music".to_string()
    } else if m.contains("pdf") || m.contains("document") || m.starts_with("text/") {
        "Documents".to_string()
    } else if m.contains("zip") || m.contains("tar") || m.contains("rar") || m.contains("7z") {
        "Compressed".to_string()
    } else if m.contains("x-msdownload") || m.contains("x-executable") {
        "Programs".to_string()
    } else {
        "Other".to_string()
    }
}

fn category_matches_filter(category: &str, filter: &str) -> bool {
    match filter {
        "" | "all" => true,
        f => category.eq_ignore_ascii_case(f),
    }
}

fn guess_mime_from_ext(filename: &str) -> String {
    match extension_of(filename).as_str() {
        "zip" => "application/zip",
        "iso" => "application/x-iso9660-image",
        "exe" | "msi" => "application/x-msdownload",
        "mp4" => "video/mp4",
        "mkv" => "video/x-matroska",
        "mp3" => "audio/mpeg",
        "pdf" => "application/pdf",
        _ => "application/octet-stream",
    }
    .to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extracts_and_resolves_relative_and_same_host_links() {
        let base = reqwest::Url::parse("https://releases.example.com/24.04/").unwrap();
        let html = r#"
            <html><body>
              <a href="ubuntu-24.04.iso#checksum">ISO</a>
              <a href="/docs/guide.pdf">Guide</a>
              <video src="https://cdn.example.com/demo.mp4"></video>
              <a href="mailto:hi@example.com">Mail</a>
              <a href="javascript:void(0)">JS</a>
              <a data-href="ignored.zip" href='archive.tar.gz'>Tar</a>
            </body></html>
        "#;
        let links = extract_links_from_html(html, &base);
        let strings: Vec<String> = links.iter().map(|u| u.to_string()).collect();

        assert_eq!(
            strings,
            vec![
                "https://releases.example.com/24.04/ubuntu-24.04.iso",
                "https://releases.example.com/docs/guide.pdf",
                "https://releases.example.com/24.04/archive.tar.gz",
                "https://cdn.example.com/demo.mp4",
            ]
        );
        assert!(is_same_host(&links[0], "releases.example.com"));
        assert!(!is_same_host(&links[3], "releases.example.com"));
    }

    #[test]
    fn classifies_common_download_assets() {
        assert_eq!(classify_filename_or_mime("ubuntu.iso", ""), "Compressed");
        assert_eq!(classify_filename_or_mime("setup.exe", ""), "Programs");
        assert_eq!(classify_filename_or_mime("clip.mkv", ""), "Video");
        assert_eq!(classify_filename_or_mime("manual.pdf", ""), "Documents");
        assert_eq!(classify_filename_or_mime("track.flac", ""), "Music");
        assert_eq!(
            classify_filename_or_mime("stream", "video/mp4"),
            "Video"
        );
    }
}
