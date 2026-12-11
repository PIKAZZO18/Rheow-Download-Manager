use std::collections::HashMap;
use std::fs::{self, File};
use std::path::{Component, Path, PathBuf};

const WINDOWS_RESERVED_STEMS: &[&str] = &[
    "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8",
    "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
];

fn is_windows_reserved_name(name: &str) -> bool {
    let stem = name.split('.').next().unwrap_or(name).trim();
    WINDOWS_RESERVED_STEMS
        .iter()
        .any(|reserved| stem.eq_ignore_ascii_case(reserved))
}

/// Sanitizes an untrusted filename into a safe single-component Windows leaf
/// name: extracts the final segment after `/` or `\`, replaces illegal NTFS
/// characters (including ADS `:`) and control characters, trims trailing dots
/// and spaces, rejects `.`/`..`, and prefixes reserved DOS device names.
pub fn sanitize_filename_component(raw: &str) -> String {
    let leaf = raw
        .rsplit(['/', '\\'])
        .find(|part| !part.is_empty())
        .unwrap_or("");

    let cleaned: String = leaf
        .chars()
        .map(|c| {
            if c.is_control()
                || matches!(c, '\\' | '/' | ':' | '*' | '?' | '"' | '<' | '>' | '|')
            {
                '_'
            } else {
                c
            }
        })
        .collect();

    let trimmed = cleaned.trim().trim_end_matches(['.', ' ']).trim();
    if trimmed.is_empty() || trimmed == "." || trimmed == ".." {
        return "download.bin".to_string();
    }

    if is_windows_reserved_name(trimmed) {
        format!("_{}", trimmed)
    } else {
        trimmed.to_string()
    }
}

/// Validates a caller-supplied destination file path before creating,
/// truncating, or deleting files on disk.
/// Rejects empty paths, UNC shares, relative or traversal (`..`) paths,
/// control characters, NTFS Alternate Data Stream colons (`:`) outside the
/// drive prefix, Windows reserved device names, and existing symlinks.
pub fn validate_destination_path(path: &Path) -> Result<PathBuf, String> {
    let raw = path
        .to_str()
        .ok_or_else(|| "Destination path contains invalid UTF-8".to_string())?
        .trim();

    if raw.is_empty() {
        return Err("Destination path cannot be empty".to_string());
    }
    if raw.chars().any(|c| c.is_control()) {
        return Err("Destination path contains control characters".to_string());
    }
    if raw.starts_with("\\\\") || raw.starts_with("//") {
        return Err("UNC network destination paths are not allowed".to_string());
    }

    let normalized = PathBuf::from(raw);
    if !normalized.is_absolute() {
        return Err("Destination path must be an absolute path".to_string());
    }

    let mut has_normal_component = false;
    for comp in normalized.components() {
        match comp {
            Component::ParentDir => {
                return Err("Destination path cannot contain parent directory traversal (..)".to_string());
            }
            Component::CurDir => {
                return Err("Destination path cannot contain relative (.) components".to_string());
            }
            Component::Prefix(_) | Component::RootDir => {}
            Component::Normal(os_part) => {
                has_normal_component = true;
                let part = os_part.to_string_lossy();
                if part.contains(':') {
                    return Err("Destination path cannot contain NTFS stream colons (:)".to_string());
                }
                if is_windows_reserved_name(&part) {
                    return Err(format!("Destination path uses reserved Windows name: {}", part));
                }
            }
        }
    }

    if !has_normal_component || normalized.file_name().is_none() {
        return Err("Destination path must include a valid filename".to_string());
    }

    if let Ok(meta) = fs::symlink_metadata(&normalized) {
        if meta.file_type().is_symlink() {
            return Err("Refusing to write to or delete a symbolic link destination".to_string());
        }
    }

    Ok(normalized)
}

/// Built-in subfolder for a category when the user has not overridden it.
pub fn default_subfolder(category: &str) -> &'static str {
    match category {
        "Compressed" => "Compressed",
        "Programs" => "Programs",
        "Video" => "Video",
        "Documents" => "Documents",
        "Music" => "Music",
        _ => "General",
    }
}

pub fn resolve_category_destination(
    base_dir: &Path,
    category: &str,
    filename: &str,
    overrides: &HashMap<String, String>,
) -> std::io::Result<PathBuf> {
    // 1. Resolve the destination folder: user override (relative or absolute),
    //    no subfolder at all, or the built-in category name.
    let target_dir = match overrides.get(category) {
        Some(value) => {
            let value = value.trim();
            if value.is_empty() {
                base_dir.to_path_buf()
            } else {
                let path = Path::new(value);
                if path.is_absolute() {
                    if path
                        .components()
                        .any(|c| matches!(c, Component::ParentDir))
                    {
                        base_dir.join(default_subfolder(category))
                    } else {
                        path.to_path_buf()
                    }
                } else if path.components().any(|c| {
                    matches!(
                        c,
                        Component::ParentDir | Component::RootDir | Component::Prefix(_)
                    )
                }) {
                    base_dir.join(default_subfolder(category))
                } else {
                    base_dir.join(path)
                }
            }
        }
        None => base_dir.join(default_subfolder(category)),
    };

    // 2. Requirement: If folder exists, use it directly. If not, auto-create it!
    if !target_dir.exists() {
        fs::create_dir_all(&target_dir)?;
    }

    // 3. Resolve filename collision safely (e.g. filename (1).ext)
    let final_path = resolve_collision(&target_dir, filename);

    Ok(final_path)
}

fn resolve_collision(dir: &Path, filename: &str) -> PathBuf {
    let safe_name = sanitize_filename_component(filename);
    let mut candidate = dir.join(&safe_name);
    if !candidate.exists() {
        return candidate;
    }

    let stem = Path::new(&safe_name)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("file");
    let ext = Path::new(&safe_name)
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| format!(".{}", e))
        .unwrap_or_default();

    let mut counter = 1;
    while candidate.exists() {
        let new_name = format!("{} ({}){}", stem, counter, ext);
        candidate = dir.join(new_name);
        counter += 1;
    }

    candidate
}

pub fn preallocate_file(path: &Path, total_size: i64) -> std::io::Result<()> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }

    if total_size <= 0 {
        File::create(path)?;
        return Ok(());
    }

    let file = File::options().create(true).write(true).open(path)?;
    if file.metadata()?.len() != total_size as u64 {
        file.set_len(total_size as u64)?;
    }
    Ok(())
}

/// Discards any previous bytes before allocating the full file size.
/// Used when a resume attempt is rejected because the remote file changed.
pub fn truncate_and_preallocate(path: &Path, total_size: i64) -> std::io::Result<()> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }

    let file = File::options()
        .create(true)
        .write(true)
        .truncate(true)
        .open(path)?;

    if total_size > 0 {
        file.set_len(total_size as u64)?;
    }
    Ok(())
}

/// Prepares a brand-new destination file. When preallocation is disabled the
/// file is created empty and grows as segments write to their offsets.
pub fn create_destination(path: &Path, total_size: i64, preallocate: bool) -> std::io::Result<()> {
    if preallocate {
        truncate_and_preallocate(path, total_size)
    } else {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)?;
        }
        File::options()
            .create(true)
            .write(true)
            .truncate(true)
            .open(path)?;
        Ok(())
    }
}

/// Opens an existing destination file for a resumed download.
pub fn ensure_destination(path: &Path, total_size: i64, preallocate: bool) -> std::io::Result<()> {
    if preallocate {
        preallocate_file(path, total_size)
    } else {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)?;
        }
        File::options().create(true).write(true).open(path)?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn unique_dir(tag: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("system clock before epoch")
            .as_nanos();
        std::env::temp_dir().join(format!(
            "rheow-prealloc-{}-{}-{}",
            tag,
            std::process::id(),
            nanos
        ))
    }

    #[test]
    fn resolves_builtin_relative_absolute_and_empty_subfolders() {
        let base = unique_dir("base");
        let absolute = unique_dir("absolute");
        let mut overrides = HashMap::new();

        // Built-in default for a category without an override.
        let default_path =
            resolve_category_destination(&base, "Other", "note.bin", &overrides).unwrap();
        assert_eq!(default_path, base.join("General").join("note.bin"));

        // Relative override is joined to the base folder and created.
        overrides.insert("Video".to_string(), "Media\\Films".to_string());
        let relative_path =
            resolve_category_destination(&base, "Video", "movie.mp4", &overrides).unwrap();
        assert_eq!(relative_path, base.join("Media\\Films").join("movie.mp4"));
        assert!(relative_path.parent().unwrap().is_dir());

        // Absolute override ignores the base folder.
        overrides.insert("Music".to_string(), absolute.to_string_lossy().to_string());
        let absolute_path =
            resolve_category_destination(&base, "Music", "song.mp3", &overrides).unwrap();
        assert_eq!(absolute_path, absolute.join("song.mp3"));
        assert!(absolute_path.parent().unwrap().is_dir());

        // Empty override means "write directly into the base folder".
        overrides.insert("Documents".to_string(), "   ".to_string());
        let flat_path =
            resolve_category_destination(&base, "Documents", "report.pdf", &overrides).unwrap();
        assert_eq!(flat_path, base.join("report.pdf"));

        let _ = fs::remove_dir_all(&base);
        let _ = fs::remove_dir_all(&absolute);
    }

    #[test]
    fn prevents_path_traversal_in_filename() {
        let base = unique_dir("traversal");
        let overrides = HashMap::new();

        let path =
            resolve_category_destination(&base, "General", "..\\..\\evil.bat", &overrides).unwrap();
        assert_eq!(path, base.join("General").join("evil.bat"));
        assert!(path.starts_with(&base.join("General")));

        let path_slash =
            resolve_category_destination(&base, "General", "../../evil.sh", &overrides).unwrap();
        assert_eq!(path_slash, base.join("General").join("evil.sh"));
        assert!(path_slash.starts_with(&base.join("General")));

        let path_empty = resolve_category_destination(&base, "General", "..", &overrides).unwrap();
        assert_eq!(path_empty, base.join("General").join("download.bin"));

        let path_ads = resolve_category_destination(&base, "General", "safe.txt:evil.exe", &overrides).unwrap();
        assert_eq!(path_ads, base.join("General").join("safe.txt_evil.exe"));

        let path_reserved = resolve_category_destination(&base, "General", "CON.txt", &overrides).unwrap();
        assert_eq!(path_reserved, base.join("General").join("_CON.txt"));

        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn validates_destination_path_rejects_traversal_ads_and_unc() {
        assert!(validate_destination_path(Path::new(r"C:\Downloads\..\evil.exe")).is_err());
        assert!(validate_destination_path(Path::new(r"C:\Downloads\file.txt:stream")).is_err());
        assert!(validate_destination_path(Path::new(r"\\evil-server\share\file.exe")).is_err());
        assert!(validate_destination_path(Path::new(r"relative\file.bin")).is_err());
        assert!(validate_destination_path(Path::new(r"C:\Downloads\CON.txt")).is_err());
        assert!(validate_destination_path(Path::new(r"C:\Downloads\safe_file.zip")).is_ok());
    }
}
