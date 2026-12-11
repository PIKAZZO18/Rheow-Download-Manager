use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Component, Path, PathBuf};
use std::time::Duration;

/// Categories whose destination subfolder can be customized from Settings.
pub const CATEGORY_KEYS: [&str; 6] = [
    "Compressed",
    "Programs",
    "Video",
    "Documents",
    "Music",
    "Other",
];

/// Engine-related preferences shared by the Tauri commands, the SQLite layer,
/// and the download engine. Field names are serialized as camelCase so the
/// React settings object can be sent through `invoke` unchanged.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct EngineSettings {
    pub max_connections: u32,
    pub default_download_path: String,
    pub connection_timeout_seconds: u64,
    pub max_retries: u32,
    pub preallocate_disk_space: bool,
    pub open_folder_on_finish_default: bool,
    pub confirm_delete_prompt: bool,
    pub delete_file_from_disk_default: bool,
    /// Desktop integration preferences. `autostart_enabled` mirrors the
    /// Windows startup registration, `close_to_tray` keeps the app (and its
    /// downloads) alive when the main window is closed, and `start_minimized`
    /// only applies when Windows starts the app with `--hidden`.
    pub autostart_enabled: bool,
    pub close_to_tray: bool,
    pub start_minimized: bool,
    /// Optional per-category override for the destination folder. A relative
    /// value is joined to `default_download_path`, an absolute value is used
    /// as-is, and an empty value writes straight into the base folder.
    pub category_subfolders: HashMap<String, String>,
    /// Speed limiter mode: "per_download" (Hero Active / individual download limiter)
    /// or "global" (enforces total speed limit across all concurrent downloads).
    pub speed_limiter_mode: String,
    /// Global speed limit in KB/s when `speed_limiter_mode` is "global".
    pub global_speed_limit_kb: Option<i64>,
    /// Re-apply the global speed limiter automatically when Rheow launches.
    pub enable_speed_limiter_on_startup: bool,
    /// Show native desktop notifications when a download finishes.
    pub notify_on_completion: bool,
    /// Chunk allocation strategy: "dynamic" (work-stealing) or "fixed".
    pub segmentation_mode: String,
    /// Verify ETag and Last-Modified headers before resuming saved segments.
    pub validate_resume_headers: bool,
    /// Connection speed preset selected in Settings ("high_speed", "medium_speed", or "low_speed").
    #[serde(default)]
    pub connection_speed_preset: Option<String>,
}

impl Default for EngineSettings {
    fn default() -> Self {
        Self {
            max_connections: 8,
            default_download_path: default_downloads_dir().to_string_lossy().to_string(),
            connection_timeout_seconds: 30,
            max_retries: 10,
            preallocate_disk_space: true,
            open_folder_on_finish_default: true,
            confirm_delete_prompt: true,
            delete_file_from_disk_default: false,
            autostart_enabled: true,
            close_to_tray: true,
            start_minimized: false,
            category_subfolders: HashMap::new(),
            speed_limiter_mode: "per_download".to_string(),
            global_speed_limit_kb: None,
            enable_speed_limiter_on_startup: false,
            notify_on_completion: true,
            segmentation_mode: "dynamic".to_string(),
            validate_resume_headers: true,
            connection_speed_preset: None,
        }
    }
}

impl EngineSettings {
    /// Settings come from a user-editable JSON object, so clamp them to sane
    /// values before handing them to the engine.
    pub fn sanitized(&self) -> Self {
        Self {
            max_connections: self.max_connections.clamp(1, 32),
            default_download_path: self.default_download_path.clone(),
            connection_timeout_seconds: self.connection_timeout_seconds.clamp(5, 300),
            max_retries: self.max_retries.min(50),
            preallocate_disk_space: self.preallocate_disk_space,
            open_folder_on_finish_default: self.open_folder_on_finish_default,
            confirm_delete_prompt: self.confirm_delete_prompt,
            delete_file_from_disk_default: self.delete_file_from_disk_default,
            autostart_enabled: self.autostart_enabled,
            close_to_tray: self.close_to_tray,
            start_minimized: self.start_minimized,
            category_subfolders: sanitize_category_subfolders(&self.category_subfolders),
            speed_limiter_mode: if self.speed_limiter_mode == "global" {
                "global".to_string()
            } else {
                "per_download".to_string()
            },
            global_speed_limit_kb: self
                .global_speed_limit_kb
                .filter(|&k| k > 0)
                .map(|k| k.min(10_000_000)),
            enable_speed_limiter_on_startup: self.enable_speed_limiter_on_startup,
            notify_on_completion: self.notify_on_completion,
            segmentation_mode: if self.segmentation_mode.eq_ignore_ascii_case("fixed") {
                "fixed".to_string()
            } else {
                "dynamic".to_string()
            },
            validate_resume_headers: self.validate_resume_headers,
            connection_speed_preset: self.connection_speed_preset.as_deref().and_then(|preset| {
                match preset.trim() {
                    "high_speed" => Some("high_speed".to_string()),
                    "medium_speed" => Some("medium_speed".to_string()),
                    "low_speed" => Some("low_speed".to_string()),
                    _ => None,
                }
            }),
        }
    }

    pub fn connect_timeout(&self) -> Duration {
        Duration::from_secs(self.sanitized().connection_timeout_seconds)
    }

    pub fn retry_limit(&self) -> u32 {
        self.sanitized().max_retries
    }
}

/// Keeps only known categories, trims values, and rejects relative paths that
/// would escape the configured download root. Empty values are preserved on
/// purpose: they mean "no category subfolder".
pub fn sanitize_category_subfolders(raw: &HashMap<String, String>) -> HashMap<String, String> {
    raw.iter()
        .filter_map(|(category, value)| {
            let category = category.trim();
            if !CATEGORY_KEYS.contains(&category) {
                return None;
            }

            let value = value.trim();
            if value.chars().any(|c| c.is_control()) {
                return None;
            }
            let path = Path::new(value);
            if !value.is_empty() {
                if path.is_absolute() {
                    if path
                        .components()
                        .any(|c| matches!(c, Component::ParentDir))
                    {
                        return None;
                    }
                } else if path.components().any(|c| {
                    matches!(
                        c,
                        Component::ParentDir | Component::RootDir | Component::Prefix(_)
                    )
                }) {
                    return None;
                }
            }

            Some((
                category.to_string(),
                value.chars().take(260).collect::<String>(),
            ))
        })
        .collect()
}

pub fn default_downloads_dir() -> PathBuf {
    std::env::var_os("USERPROFILE")
        .or_else(|| std::env::var_os("HOME"))
        .map(PathBuf::from)
        .map(|p| p.join("Downloads"))
        .unwrap_or_else(|| PathBuf::from("C:\\Downloads"))
}

/// Auto-update preferences persisted as a single JSON blob. `last_check_at`
/// records the last attempt (successful or not) so the UI can show "last
/// checked"; `dismissed_version` hides the update notice for one release
/// without disabling update checks.
///
/// `pending_notes_version` and `pending_notes` are written right before the
/// installer runs. After the restart the running version matches the pending
/// version, so the app can show that release's notes once and then clear them.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", default)]
pub struct UpdaterSettings {
    pub auto_check: bool,
    pub last_check_at: Option<String>,
    pub dismissed_version: Option<String>,
    pub pending_notes_version: Option<String>,
    pub pending_notes: Option<String>,
}

impl Default for UpdaterSettings {
    fn default() -> Self {
        Self {
            auto_check: true,
            last_check_at: None,
            dismissed_version: None,
            pending_notes_version: None,
            pending_notes: None,
        }
    }
}

/// Settings for automated queue scheduling.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", default)]
pub struct SchedulerSettings {
    pub enabled: bool,
    pub start_time: String,
    pub stop_time: Option<String>,
    pub days: Vec<u8>,
    pub action_on_finish: String,
    pub max_concurrent_queue: usize,
    pub target_queue_id: String,
}

impl Default for SchedulerSettings {
    fn default() -> Self {
        Self {
            enabled: false,
            start_time: "02:00".to_string(),
            stop_time: Some("06:00".to_string()),
            days: Vec::new(),
            action_on_finish: "none".to_string(),
            max_concurrent_queue: 2,
            target_queue_id: "main".to_string(),
        }
    }
}

impl SchedulerSettings {
    pub fn sanitized(&self) -> Self {
        let valid_actions = ["none", "shutdown", "sleep", "quit"];
        let action = if valid_actions.contains(&self.action_on_finish.as_str()) {
            self.action_on_finish.clone()
        } else {
            "none".to_string()
        };

        let start_time = sanitize_time(&self.start_time).unwrap_or_else(|| "02:00".to_string());
        let stop_time = self.stop_time.as_ref().and_then(|t| sanitize_time(t));

        let mut days = self.days.clone();
        days.retain(|&d| (1..=7).contains(&d));
        days.sort_unstable();
        days.dedup();

        let trimmed_queue = self.target_queue_id.trim();
        let target_queue_id = if trimmed_queue.is_empty() {
            "main".to_string()
        } else {
            trimmed_queue.to_string()
        };

        Self {
            enabled: self.enabled,
            start_time,
            stop_time,
            days,
            action_on_finish: action,
            max_concurrent_queue: self.max_concurrent_queue.clamp(1, 10),
            target_queue_id,
        }
    }
}

fn sanitize_time(raw: &str) -> Option<String> {
    let parts: Vec<&str> = raw.trim().split(':').collect();
    if parts.len() != 2 {
        return None;
    }
    let h: u32 = parts[0].parse().ok()?;
    let m: u32 = parts[1].parse().ok()?;
    if h < 24 && m < 60 {
        Some(format!("{:02}:{:02}", h, m))
    } else {
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitizes_category_subfolders() {
        let mut raw = HashMap::new();
        raw.insert("Video".to_string(), "  Media\\Video  ".to_string());
        raw.insert("Music".to_string(), "".to_string());
        raw.insert("Unknown".to_string(), "elsewhere".to_string());
        raw.insert("Documents".to_string(), "..\\escape".to_string());
        raw.insert("Programs".to_string(), "\\root-escape".to_string());
        raw.insert("Compressed".to_string(), "C:drive-relative".to_string());

        let settings = EngineSettings {
            category_subfolders: raw,
            ..Default::default()
        }
        .sanitized();

        assert_eq!(
            settings
                .category_subfolders
                .get("Video")
                .map(String::as_str),
            Some("Media\\Video")
        );
        assert!(!settings.category_subfolders.contains_key("Documents"));
        assert!(!settings.category_subfolders.contains_key("Programs"));
        assert!(!settings.category_subfolders.contains_key("Compressed"));
        assert_eq!(
            settings
                .category_subfolders
                .get("Music")
                .map(String::as_str),
            Some("")
        );
        assert!(!settings.category_subfolders.contains_key("Unknown"));
        assert!(!settings.category_subfolders.contains_key("Documents"));
    }

    #[test]
    fn old_settings_json_without_category_map_still_loads() {
        let parsed: EngineSettings =
            serde_json::from_str(r#"{"maxConnections":4,"defaultDownloadPath":"D:\\Downloads"}"#)
                .expect("old settings JSON should deserialize");

        assert_eq!(parsed.max_connections, 4);
        assert!(parsed.category_subfolders.is_empty());
    }

    #[test]
    fn old_settings_json_without_desktop_fields_uses_defaults() {
        let parsed: EngineSettings =
            serde_json::from_str(r#"{"maxConnections":4,"defaultDownloadPath":"D:\\Downloads"}"#)
                .expect("old settings JSON should deserialize");

        assert!(parsed.autostart_enabled);
        assert!(parsed.close_to_tray);
        assert!(!parsed.start_minimized);
    }

    #[test]
    fn desktop_fields_roundtrip_as_camel_case() {
        let settings = EngineSettings {
            autostart_enabled: true,
            close_to_tray: false,
            start_minimized: true,
            ..Default::default()
        };

        let json = serde_json::to_value(&settings).expect("settings should serialize");
        assert_eq!(json.get("autostartEnabled"), Some(&serde_json::json!(true)));
        assert_eq!(json.get("closeToTray"), Some(&serde_json::json!(false)));
        assert_eq!(json.get("startMinimized"), Some(&serde_json::json!(true)));

        let parsed: EngineSettings =
            serde_json::from_value(json).expect("settings should deserialize");
        assert!(parsed.autostart_enabled);
        assert!(!parsed.close_to_tray);
        assert!(parsed.start_minimized);
    }

    #[test]
    fn speed_limiter_fields_roundtrip_and_sanitize() {
        let settings = EngineSettings {
            speed_limiter_mode: "global".to_string(),
            global_speed_limit_kb: Some(2048),
            ..Default::default()
        };

        let json = serde_json::to_value(&settings).expect("settings should serialize");
        assert_eq!(
            json.get("speedLimiterMode"),
            Some(&serde_json::json!("global"))
        );
        assert_eq!(
            json.get("globalSpeedLimitKb"),
            Some(&serde_json::json!(2048))
        );

        let parsed: EngineSettings =
            serde_json::from_value(json).expect("settings should deserialize");
        assert_eq!(parsed.speed_limiter_mode, "global");
        assert_eq!(parsed.global_speed_limit_kb, Some(2048));

        // Unknown mode falls back to per_download, negative kb clamped to None
        let invalid = EngineSettings {
            speed_limiter_mode: "invalid_mode".to_string(),
            global_speed_limit_kb: Some(-100),
            ..Default::default()
        }
        .sanitized();

        assert_eq!(invalid.speed_limiter_mode, "per_download");
        assert_eq!(invalid.global_speed_limit_kb, None);
    }

    #[test]
    fn updater_settings_roundtrip_and_old_json_still_loads() {
        let settings = UpdaterSettings {
            auto_check: false,
            last_check_at: Some("2026-10-28T09:00:00Z".to_string()),
            dismissed_version: Some("1.0.1".to_string()),
            pending_notes_version: Some("1.0.2".to_string()),
            pending_notes: Some("- Added update notes".to_string()),
        };

        let json = serde_json::to_value(&settings).expect("updater settings should serialize");
        assert_eq!(json.get("autoCheck"), Some(&serde_json::json!(false)));
        assert_eq!(
            json.get("pendingNotesVersion"),
            Some(&serde_json::json!("1.0.2"))
        );
        assert_eq!(
            json.get("pendingNotes"),
            Some(&serde_json::json!("- Added update notes"))
        );

        let parsed: UpdaterSettings =
            serde_json::from_value(json).expect("updater settings should deserialize");
        assert_eq!(parsed, settings);

        // Settings written by an older build have no pending-notes fields.
        let legacy: UpdaterSettings = serde_json::from_str(
            r#"{"autoCheck":true,"lastCheckAt":null,"dismissedVersion":null}"#,
        )
        .expect("legacy updater settings should deserialize");
        assert!(legacy.auto_check);
        assert!(legacy.pending_notes_version.is_none());
        assert!(legacy.pending_notes.is_none());
    }

    #[test]
    fn scheduler_settings_roundtrip_and_sanitize() {
        let settings = SchedulerSettings {
            enabled: true,
            start_time: "03:30".to_string(),
            stop_time: Some("07:15".to_string()),
            days: vec![1, 2, 3, 4, 5],
            action_on_finish: "shutdown".to_string(),
            max_concurrent_queue: 3,
            target_queue_id: "media-queue".to_string(),
        };

        let json = serde_json::to_value(&settings).expect("scheduler settings should serialize");
        assert_eq!(json.get("enabled"), Some(&serde_json::json!(true)));
        assert_eq!(json.get("startTime"), Some(&serde_json::json!("03:30")));
        assert_eq!(
            json.get("actionOnFinish"),
            Some(&serde_json::json!("shutdown"))
        );
        assert_eq!(json.get("maxConcurrentQueue"), Some(&serde_json::json!(3)));
        assert_eq!(
            json.get("targetQueueId"),
            Some(&serde_json::json!("media-queue"))
        );

        let parsed: SchedulerSettings =
            serde_json::from_value(json).expect("scheduler settings should deserialize");
        assert_eq!(parsed, settings);

        // Sanitize handles invalid times, actions, concurrency bounds, and blank queue id
        let invalid = SchedulerSettings {
            enabled: true,
            start_time: "99:99".to_string(),
            stop_time: Some("invalid".to_string()),
            days: vec![0, 2, 2, 8],
            action_on_finish: "explode".to_string(),
            max_concurrent_queue: 50,
            target_queue_id: "   ".to_string(),
        }
        .sanitized();

        assert_eq!(invalid.start_time, "02:00");
        assert_eq!(invalid.stop_time, None);
        assert_eq!(invalid.days, vec![2]);
        assert_eq!(invalid.action_on_finish, "none");
        assert_eq!(invalid.max_concurrent_queue, 10);
        assert_eq!(invalid.target_queue_id, "main");
    }

    #[test]
    fn engine_settings_new_fields_default_on_legacy_json_and_sanitize() {
        let legacy: EngineSettings = serde_json::from_str(r#"{"maxConnections":6}"#)
            .expect("legacy json should deserialize cleanly");
        assert!(!legacy.enable_speed_limiter_on_startup);
        assert!(legacy.notify_on_completion);
        assert_eq!(legacy.segmentation_mode, "dynamic");
        assert!(legacy.validate_resume_headers);

        let sanitized = EngineSettings {
            segmentation_mode: "FIXED".to_string(),
            enable_speed_limiter_on_startup: true,
            notify_on_completion: false,
            validate_resume_headers: false,
            ..Default::default()
        }
        .sanitized();
        assert_eq!(sanitized.segmentation_mode, "fixed");
        assert!(sanitized.enable_speed_limiter_on_startup);
        assert!(!sanitized.notify_on_completion);
        assert!(!sanitized.validate_resume_headers);
        assert_eq!(legacy.connection_speed_preset, None);
    }

    #[test]
    fn connection_speed_preset_roundtrips_and_sanitizes() {
        let settings = EngineSettings {
            connection_speed_preset: Some("high_speed".to_string()),
            ..Default::default()
        }
        .sanitized();
        assert_eq!(
            settings.connection_speed_preset.as_deref(),
            Some("high_speed")
        );

        let json = serde_json::to_value(&settings).expect("settings should serialize");
        assert_eq!(
            json.get("connectionSpeedPreset"),
            Some(&serde_json::json!("high_speed"))
        );

        let parsed: EngineSettings =
            serde_json::from_value(json).expect("settings should deserialize");
        assert_eq!(
            parsed.connection_speed_preset.as_deref(),
            Some("high_speed")
        );

        let invalid = EngineSettings {
            connection_speed_preset: Some("warp_speed".to_string()),
            ..Default::default()
        }
        .sanitized();
        assert_eq!(invalid.connection_speed_preset, None);
    }
}
