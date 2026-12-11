use reqwest::header::{HeaderMap, HeaderValue, LOCATION};
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr};

#[derive(Debug)]
pub enum SafeRedirectError {
    Transport(String),
    Policy(String),
}

impl SafeRedirectError {
    pub fn message(&self) -> &str {
        match self {
            Self::Transport(m) | Self::Policy(m) => m,
        }
    }

    pub fn is_policy(&self) -> bool {
        matches!(self, Self::Policy(_))
    }
}

impl std::fmt::Display for SafeRedirectError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(self.message())
    }
}

pub struct SafeRequestOptions<'a> {
    pub method: reqwest::Method,
    pub headers: &'a HeaderMap,
    pub cookie: Option<&'a str>,
    pub referer: Option<&'a str>,
    pub auth_username: Option<&'a str>,
    pub auth_password: Option<&'a str>,
    pub max_redirects: usize,
    pub enforce_same_host: Option<&'a str>,
    pub block_non_public_initial: bool,
}

/// Returns true for http:// and https:// URLs only (case-insensitive scheme,
/// non-empty host, no embedded CR/LF).
pub fn is_http_or_https(raw: &str) -> bool {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.chars().any(|c| c.is_control()) {
        return false;
    }
    match reqwest::Url::parse(trimmed) {
        Ok(u) => (u.scheme() == "http" || u.scheme() == "https") && u.host_str().is_some(),
        Err(_) => false,
    }
}

pub fn url_origin_key(url: &reqwest::Url) -> Option<(String, String, u16)> {
    let scheme = url.scheme().to_ascii_lowercase();
    let host = url.host_str()?.to_ascii_lowercase();
    let port = url.port_or_known_default()?;
    Some((scheme, host, port))
}

pub fn is_same_origin_url(a: &reqwest::Url, b: &reqwest::Url) -> bool {
    match (url_origin_key(a), url_origin_key(b)) {
        (Some(ka), Some(kb)) => ka == kb,
        _ => false,
    }
}

pub fn is_same_origin(a: &str, b: &str) -> bool {
    let Ok(ua) = reqwest::Url::parse(a.trim()) else {
        return false;
    };
    let Ok(ub) = reqwest::Url::parse(b.trim()) else {
        return false;
    };
    is_same_origin_url(&ua, &ub)
}

pub fn is_non_public_ip(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => is_non_public_v4(v4),
        IpAddr::V6(v6) => is_non_public_v6(v6),
    }
}

fn is_non_public_v4(ip: Ipv4Addr) -> bool {
    let [a, b, c, _] = ip.octets();
    ip.is_loopback()
        || ip.is_private()
        || ip.is_link_local()
        || ip.is_unspecified()
        || ip.is_broadcast()
        || ip.is_multicast()
        || ip.is_documentation()
        // Shared / CGNAT (100.64.0.0/10)
        || (a == 100 && (64..=127).contains(&b))
        // IETF protocol assignments (192.0.0.0/24)
        || (a == 192 && b == 0 && c == 0)
        // Benchmarking (198.18.0.0/15)
        || (a == 198 && (b == 18 || b == 19))
        // Reserved / future use (240.0.0.0/4)
        || a >= 240
}

fn is_non_public_v6(ip: Ipv6Addr) -> bool {
    if let Some(v4) = ip.to_ipv4_mapped() {
        return is_non_public_v4(v4);
    }
    let segs = ip.segments();
    ip.is_loopback()
        || ip.is_unspecified()
        || ip.is_multicast()
        // Unique Local Addresses (fc00::/7)
        || (segs[0] & 0xfe00) == 0xfc00
        // Link-local unicast (fe80::/10)
        || (segs[0] & 0xffc0) == 0xfe80
        // Site-local deprecated (fec0::/10)
        || (segs[0] & 0xffc0) == 0xfec0
        // Documentation (2001:db8::/32)
        || (segs[0] == 0x2001 && segs[1] == 0x0db8)
}

pub fn url_has_non_public_literal(url: &reqwest::Url) -> bool {
    let Some(host) = url.host_str() else {
        return true;
    };
    let trimmed = host.trim_start_matches('[').trim_end_matches(']');
    if let Ok(ip) = trimmed.parse::<IpAddr>() {
        return is_non_public_ip(ip);
    }
    let lower = trimmed.trim_end_matches('.').to_ascii_lowercase();
    lower.is_empty()
        || lower == "localhost"
        || lower.ends_with(".localhost")
        || lower.ends_with(".local")
        || lower.ends_with(".internal")
}

pub async fn url_resolves_to_non_public_ip(url: &reqwest::Url) -> Result<bool, String> {
    if url_has_non_public_literal(url) {
        return Ok(true);
    }
    let host = url
        .host_str()
        .ok_or_else(|| "URL is missing a host".to_string())?;
    let port = url.port_or_known_default().unwrap_or(80);
    let addrs = tokio::net::lookup_host((host, port))
        .await
        .map_err(|e| format!("DNS resolution failed for {}: {}", host, e))?;
    Ok(addrs.into_iter().any(|addr| is_non_public_ip(addr.ip())))
}

/// Executes an HTTP request using a client configured with `Policy::none()` and
/// handles redirects manually so we can:
/// 1. Strip `Cookie`, `Referer`, and HTTP `Basic` credentials whenever a
///    redirect leaves the initial origin.
/// 2. Block `https://` -> `http://` scheme downgrades.
/// 3. Block redirects from public origins into loopback, link-local, or private
///    network addresses (SSRF protection).
/// 4. Optionally enforce same-host redirects (for Site Grabber page crawls).
pub async fn send_with_safe_redirects(
    client: &reqwest::Client,
    initial_url_str: &str,
    opts: &SafeRequestOptions<'_>,
) -> Result<reqwest::Response, SafeRedirectError> {
    let initial_url = reqwest::Url::parse(initial_url_str.trim())
        .map_err(|e| SafeRedirectError::Policy(format!("Invalid URL: {}", e)))?;
    if initial_url.scheme() != "http" && initial_url.scheme() != "https" {
        return Err(SafeRedirectError::Policy(
            "Only http:// and https:// URLs are supported".to_string(),
        ));
    }

    let initial_is_non_public = url_resolves_to_non_public_ip(&initial_url)
        .await
        .unwrap_or_else(|_| url_has_non_public_literal(&initial_url));

    if opts.block_non_public_initial && initial_is_non_public {
        return Err(SafeRedirectError::Policy(
            "Blocked request to loopback or private network address".to_string(),
        ));
    }

    let mut current_url = initial_url.clone();
    let mut current_method = opts.method.clone();
    let auth_user = opts.auth_username.map(str::trim).filter(|u| !u.is_empty());

    for hop in 0..=opts.max_redirects {
        let mut req_headers = opts.headers.clone();
        let same_origin = is_same_origin_url(&initial_url, &current_url);

        if same_origin {
            if let Some(c) = opts.cookie {
                if let Ok(val) = HeaderValue::from_str(c) {
                    req_headers.insert("Cookie", val);
                }
            }
            if let Some(r) = opts.referer {
                if let Ok(val) = HeaderValue::from_str(r) {
                    req_headers.insert("Referer", val);
                }
            }
        }

        let mut req = client
            .request(current_method.clone(), current_url.clone())
            .headers(req_headers);

        if same_origin {
            if let Some(u) = auth_user {
                req = req.basic_auth(u, opts.auth_password);
            }
        }

        let resp = req
            .send()
            .await
            .map_err(|e| SafeRedirectError::Transport(e.to_string()))?;

        let status = resp.status();
        let is_redirect = matches!(
            status,
            reqwest::StatusCode::MOVED_PERMANENTLY
                | reqwest::StatusCode::FOUND
                | reqwest::StatusCode::SEE_OTHER
                | reqwest::StatusCode::TEMPORARY_REDIRECT
                | reqwest::StatusCode::PERMANENT_REDIRECT
        );

        if !is_redirect {
            return Ok(resp);
        }

        if hop == opts.max_redirects {
            return Err(SafeRedirectError::Policy(format!(
                "Too many redirects (exceeded {})",
                opts.max_redirects
            )));
        }

        let location = resp
            .headers()
            .get(LOCATION)
            .and_then(|v| v.to_str().ok())
            .ok_or_else(|| {
                SafeRedirectError::Policy("Redirect response missing Location header".to_string())
            })?;

        let next_url = current_url.join(location).map_err(|e| {
            SafeRedirectError::Policy(format!("Invalid redirect Location '{}': {}", location, e))
        })?;

        if next_url.scheme() != "http" && next_url.scheme() != "https" {
            return Err(SafeRedirectError::Policy(format!(
                "Blocked redirect to non-HTTP(S) scheme: {}",
                next_url.scheme()
            )));
        }

        if current_url.scheme() == "https" && next_url.scheme() == "http" {
            return Err(SafeRedirectError::Policy(
                "Blocked insecure HTTPS-to-HTTP redirect downgrade".to_string(),
            ));
        }

        if let Some(required_host) = opts.enforce_same_host {
            let host_matches = next_url
                .host_str()
                .map(|h| h.eq_ignore_ascii_case(required_host))
                .unwrap_or(false);
            if !host_matches {
                return Err(SafeRedirectError::Policy(
                    "Blocked cross-host redirect outside crawl scope".to_string(),
                ));
            }
        }

        if !initial_is_non_public {
            let next_is_non_public = url_resolves_to_non_public_ip(&next_url)
                .await
                .map_err(SafeRedirectError::Transport)?;
            if next_is_non_public {
                return Err(SafeRedirectError::Policy(
                    "Blocked redirect to loopback or private network address".to_string(),
                ));
            }
        }

        if status == reqwest::StatusCode::SEE_OTHER && current_method != reqwest::Method::HEAD {
            current_method = reqwest::Method::GET;
        }
        current_url = next_url;
    }

    Err(SafeRedirectError::Policy("Too many redirects".to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::str::FromStr;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    use tokio::net::TcpListener;

    #[test]
    fn classifies_non_public_ips_accurately() {
        for addr in [
            "127.0.0.1",
            "10.0.0.1",
            "172.16.0.5",
            "192.168.1.1",
            "169.254.169.254",
            "100.64.0.1",
            "0.0.0.0",
            "::1",
            "fc00::1",
            "fd12::1",
            "fe80::1",
            "::ffff:127.0.0.1",
            "::ffff:169.254.169.254",
        ] {
            let ip = IpAddr::from_str(addr).unwrap();
            assert!(is_non_public_ip(ip), "expected {} to be non-public", addr);
        }

        for addr in ["1.1.1.1", "8.8.8.8", "93.184.216.34", "2606:4700:4700::1111"] {
            let ip = IpAddr::from_str(addr).unwrap();
            assert!(!is_non_public_ip(ip), "expected {} to be public", addr);
        }
    }

    #[test]
    fn compares_origins_strictly() {
        assert!(is_same_origin(
            "https://Example.COM/a.zip",
            "https://example.com:443/b.zip?token=1"
        ));
        assert!(!is_same_origin(
            "https://example.com/a.zip",
            "http://example.com/a.zip"
        ));
        assert!(!is_same_origin(
            "https://a.example.com/file",
            "https://b.example.com/file"
        ));
        assert!(!is_same_origin(
            "http://127.0.0.1:8080/file",
            "http://127.0.0.1:8081/file"
        ));
    }

    #[tokio::test]
    async fn strips_credentials_and_referer_on_cross_origin_redirect() {
        // Server B (target origin on a distinct port) records received headers.
        let listener_b = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port_b = listener_b.local_addr().unwrap().port();
        let captured = std::sync::Arc::new(tokio::sync::Mutex::new(String::new()));
        let captured_clone = captured.clone();

        tokio::spawn(async move {
            if let Ok((mut sock, _)) = listener_b.accept().await {
                let mut buf = vec![0u8; 4096];
                let n = sock.read(&mut buf).await.unwrap_or(0);
                *captured_clone.lock().await = String::from_utf8_lossy(&buf[..n]).to_string();
                let resp = "HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\nok";
                let _ = sock.write_all(resp.as_bytes()).await;
            }
        });

        // Server A redirects to Server B (different port => different origin).
        let listener_a = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port_a = listener_a.local_addr().unwrap().port();
        tokio::spawn(async move {
            if let Ok((mut sock, _)) = listener_a.accept().await {
                let mut buf = vec![0u8; 4096];
                let _ = sock.read(&mut buf).await;
                let resp = format!(
                    "HTTP/1.1 302 Found\r\nLocation: http://127.0.0.1:{}/final.bin\r\nContent-Length: 0\r\nConnection: close\r\n\r\n",
                    port_b
                );
                let _ = sock.write_all(resp.as_bytes()).await;
            }
        });

        let client = reqwest::Client::builder()
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .unwrap();
        let headers = HeaderMap::new();
        let opts = SafeRequestOptions {
            method: reqwest::Method::GET,
            headers: &headers,
            cookie: Some("session=topsecret"),
            referer: Some("https://origin-a.example/page"),
            auth_username: Some("alice"),
            auth_password: Some("s3cr3t"),
            max_redirects: 5,
            enforce_same_host: None,
            block_non_public_initial: false,
        };

        let resp = send_with_safe_redirects(
            &client,
            &format!("http://127.0.0.1:{}/start", port_a),
            &opts,
        )
        .await
        .expect("redirect to second origin should succeed without credentials");
        assert_eq!(resp.status(), reqwest::StatusCode::OK);

        let raw_b = captured.lock().await.to_ascii_lowercase();
        assert!(!raw_b.contains("topsecret"), "cookie leaked across origins: {}", raw_b);
        assert!(!raw_b.contains("authorization:"), "auth leaked across origins: {}", raw_b);
        assert!(!raw_b.contains("referer:"), "referer leaked across origins: {}", raw_b);
    }

    #[tokio::test]
    async fn blocks_non_public_initial_when_requested() {
        let client = reqwest::Client::builder()
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .unwrap();
        let headers = HeaderMap::new();
        let opts = SafeRequestOptions {
            method: reqwest::Method::HEAD,
            headers: &headers,
            cookie: None,
            referer: None,
            auth_username: None,
            auth_password: None,
            max_redirects: 5,
            enforce_same_host: None,
            block_non_public_initial: true,
        };
        let err = send_with_safe_redirects(&client, "http://127.0.0.1:41789/api/health", &opts)
            .await
            .unwrap_err();
        assert!(err.is_policy());
    }
}
