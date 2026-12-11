use crate::engine::net::{send_with_safe_redirects, SafeRequestOptions};
use crate::engine::prealloc::sanitize_filename_component;
use reqwest::header::{
    HeaderMap, HeaderValue, ACCEPT, ACCEPT_RANGES, CONTENT_DISPOSITION, CONTENT_LENGTH,
    CONTENT_RANGE, RANGE,
};
use serde::{Deserialize, Serialize};
use std::path::Path;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ProbeResult {
    pub url: String,
    pub filename: String,
    pub category: String,
    pub total_size: i64,
    pub supports_range: bool,
    pub etag: Option<String>,
    pub last_modified: Option<String>,
}

#[allow(dead_code)]
pub async fn probe_url(
    url: &str,
    cookie: Option<&str>,
    referer: Option<&str>,
) -> Result<ProbeResult, String> {
    probe_url_with_timeout(url, cookie, referer, None, None, 30).await
}

pub async fn probe_url_with_timeout(
    url: &str,
    cookie: Option<&str>,
    referer: Option<&str>,
    username: Option<&str>,
    password: Option<&str>,
    timeout_seconds: u64,
) -> Result<ProbeResult, String> {
    let timeout = std::time::Duration::from_secs(timeout_seconds.clamp(5, 300));
    let client = reqwest::Client::builder()
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Rheow/1.0")
        .connect_timeout(timeout)
        .timeout(timeout)
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|e| e.to_string())?;

    let mut base_headers = HeaderMap::new();
    base_headers.insert(ACCEPT, HeaderValue::from_static("*/*"));

    let mut total_size: i64 = -1;
    let mut supports_range = false;
    let mut filename_candidate: Option<String> = None;
    let mut etag = None;
    let mut last_modified = None;
    let mut head_succeeded = false;
    let mut get_succeeded = false;
    let mut last_error: Option<String> = None;

    // 1. Try HEAD request with safe redirect policy (strips credentials/referer
    //    across origins, blocks HTTPS->HTTP downgrade & public->private SSRF).
    let head_opts = SafeRequestOptions {
        method: reqwest::Method::HEAD,
        headers: &base_headers,
        cookie,
        referer,
        auth_username: username,
        auth_password: password,
        max_redirects: 10,
        enforce_same_host: None,
        block_non_public_initial: false,
    };

    match send_with_safe_redirects(&client, url, &head_opts).await {
        Ok(resp) => {
            let status = resp.status();
            if status.is_success() {
                head_succeeded = true;
                if let Some(len) = resp.headers().get(CONTENT_LENGTH) {
                    if let Ok(s) = len.to_str() {
                        total_size = s.parse::<i64>().unwrap_or(-1);
                    }
                }
                if let Some(ar) = resp.headers().get(ACCEPT_RANGES) {
                    if let Ok(s) = ar.to_str() {
                        supports_range = s.to_lowercase().contains("bytes");
                    }
                }
                if let Some(e) = resp.headers().get("etag") {
                    etag = e.to_str().ok().map(|s| s.to_string());
                }
                if let Some(lm) = resp.headers().get("last-modified") {
                    last_modified = lm.to_str().ok().map(|s| s.to_string());
                }
                if let Some(cd) = resp.headers().get(CONTENT_DISPOSITION) {
                    if let Ok(s) = cd.to_str() {
                        filename_candidate = extract_filename_from_cd(s);
                    }
                }
            } else {
                last_error = Some(format!(
                    "HTTP {} {}",
                    status.as_u16(),
                    status.canonical_reason().unwrap_or("Error")
                ));
            }
        }
        Err(err) => {
            if err.is_policy() {
                return Err(err.to_string());
            }
            last_error = Some(format!("Request failed: {}", err));
        }
    }

    // 2. Fallback to GET Range: bytes=0-0. Also used when HEAD did not
    // advertise range support, because many servers only reveal it on GET.
    if !head_succeeded || total_size <= 0 || !supports_range {
        let mut range_headers = base_headers.clone();
        range_headers.insert(RANGE, HeaderValue::from_static("bytes=0-0"));

        let get_opts = SafeRequestOptions {
            method: reqwest::Method::GET,
            headers: &range_headers,
            cookie,
            referer,
            auth_username: username,
            auth_password: password,
            max_redirects: 10,
            enforce_same_host: None,
            block_non_public_initial: false,
        };

        match send_with_safe_redirects(&client, url, &get_opts).await {
            Ok(resp) => {
                let status = resp.status();
                if status == reqwest::StatusCode::PARTIAL_CONTENT {
                    // 206
                    get_succeeded = true;
                    supports_range = true;
                    if let Some(cr) = resp.headers().get(CONTENT_RANGE) {
                        if let Ok(s) = cr.to_str() {
                            if let Some(total_str) = s.split('/').last() {
                                let parsed = total_str.parse::<i64>().unwrap_or(-1);
                                if parsed > 0 {
                                    total_size = parsed;
                                }
                            }
                        }
                    }
                } else if status.is_success() {
                    // 200
                    get_succeeded = true;
                    if let Some(len) = resp.headers().get(CONTENT_LENGTH) {
                        if let Ok(s) = len.to_str() {
                            total_size = s.parse::<i64>().unwrap_or(-1);
                        }
                    }
                    if let Some(ar) = resp.headers().get(ACCEPT_RANGES) {
                        if let Ok(s) = ar.to_str() {
                            supports_range = s.to_lowercase().contains("bytes");
                        }
                    }
                } else if !head_succeeded {
                    last_error = Some(format!(
                        "HTTP {} {}",
                        status.as_u16(),
                        status.canonical_reason().unwrap_or("Error")
                    ));
                }

                if get_succeeded {
                    if etag.is_none() {
                        etag = resp
                            .headers()
                            .get("etag")
                            .and_then(|v| v.to_str().ok())
                            .map(|s| s.to_string());
                    }
                    if last_modified.is_none() {
                        last_modified = resp
                            .headers()
                            .get("last-modified")
                            .and_then(|v| v.to_str().ok())
                            .map(|s| s.to_string());
                    }
                    if filename_candidate.is_none() {
                        if let Some(cd) = resp.headers().get(CONTENT_DISPOSITION) {
                            if let Ok(s) = cd.to_str() {
                                filename_candidate = extract_filename_from_cd(s);
                            }
                        }
                    }
                }
            }
            Err(err) => {
                if err.is_policy() {
                    return Err(err.to_string());
                }
                if !head_succeeded {
                    last_error = Some(format!("Request failed: {}", err));
                }
            }
        }
    }

    if !head_succeeded && !get_succeeded {
        return Err(last_error.unwrap_or_else(|| "Unable to reach download URL".to_string()));
    }

    let filename = filename_candidate.unwrap_or_else(|| extract_filename_from_url(url));

    let category = determine_category(&filename);

    Ok(ProbeResult {
        url: url.to_string(),
        filename,
        category,
        total_size,
        supports_range,
        etag,
        last_modified,
    })
}

fn percent_decode_utf8(raw: &str) -> String {
    let bytes = raw.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            let hi = (bytes[i + 1] as char).to_digit(16);
            let lo = (bytes[i + 2] as char).to_digit(16);
            if let (Some(h), Some(l)) = (hi, lo) {
                out.push(((h << 4) | l) as u8);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn non_empty_sanitized_cd_name(raw: &str) -> Option<String> {
    let trimmed = raw.trim().trim_matches('"').trim_matches('\'').trim();
    if trimmed.is_empty() || trimmed == "." || trimmed == ".." {
        return None;
    }
    let decoded = percent_decode_utf8(trimmed);
    let safe = sanitize_filename_component(&decoded);
    if safe == "download.bin" && !decoded.eq_ignore_ascii_case("download.bin") {
        None
    } else {
        Some(safe)
    }
}

fn extract_filename_from_cd(cd: &str) -> Option<String> {
    let mut fallback: Option<String> = None;
    for part in cd.split(';') {
        let trimmed = part.trim();
        let lower = trimmed.to_ascii_lowercase();
        if lower.starts_with("filename*=") {
            let val = &trimmed["filename*=".len()..];
            let clean = val.trim().trim_matches('"').trim_matches('\'');
            let target = clean.rsplit("''").next().unwrap_or(clean);
            if let Some(name) = non_empty_sanitized_cd_name(target) {
                return Some(name);
            }
        } else if lower.starts_with("filename=") && fallback.is_none() {
            let val = &trimmed["filename=".len()..];
            fallback = non_empty_sanitized_cd_name(val);
        }
    }
    fallback
}

fn extract_filename_from_url(url_str: &str) -> String {
    if let Ok(parsed) = reqwest::Url::parse(url_str) {
        if let Some(segments) = parsed.path_segments() {
            if let Some(last) = segments.last() {
                if !last.is_empty() {
                    let decoded = percent_decode_utf8(last);
                    return sanitize_filename_component(&decoded);
                }
            }
        }
    }
    format!("download_{}", chrono::Utc::now().format("%Y%m%d_%H%M%S"))
}

pub fn determine_category(filename: &str) -> String {
    let ext = Path::new(filename)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();

    match ext.as_str() {
        "zip" | "rar" | "7z" | "tar" | "gz" | "bz2" | "xz" | "iso" | "tgz" => {
            "Compressed".to_string()
        }
        "exe" | "msi" | "dmg" | "pkg" | "deb" | "rpm" | "apk" => "Programs".to_string(),
        "mp4" | "mkv" | "avi" | "mov" | "webm" | "flv" | "wmv" => "Video".to_string(),
        "pdf" | "docx" | "doc" | "xlsx" | "xls" | "pptx" | "txt" | "epub" => {
            "Documents".to_string()
        }
        "mp3" | "flac" | "wav" | "aac" | "ogg" | "m4a" => "Music".to_string(),
        _ => "Other".to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn content_disposition_rejects_empty_and_traversal_and_decodes_rfc5987() {
        assert_eq!(
            extract_filename_from_cd(r#"attachment; filename="""#),
            None
        );
        assert_eq!(
            extract_filename_from_cd(r#"attachment; filename="..""#),
            None
        );
        assert_eq!(
            extract_filename_from_cd(r#"attachment; FILENAME="report.pdf""#),
            Some("report.pdf".to_string())
        );
        assert_eq!(
            extract_filename_from_cd(r#"attachment; filename*=UTF-8''..%5C..%5Cevil.exe"#),
            Some("evil.exe".to_string())
        );
    }
}
