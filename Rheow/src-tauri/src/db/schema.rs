pub const CREATE_DOWNLOADS_TABLE: &str = r#"
CREATE TABLE IF NOT EXISTS downloads (
    id TEXT PRIMARY KEY,
    url TEXT NOT NULL,
    filename TEXT NOT NULL,
    category TEXT NOT NULL,
    destination_path TEXT NOT NULL,
    total_size INTEGER DEFAULT 0,
    downloaded_size INTEGER DEFAULT 0,
    speed REAL DEFAULT 0.0,
    eta_seconds INTEGER DEFAULT 0,
    status TEXT NOT NULL,
    etag TEXT,
    last_modified TEXT,
    open_folder_on_finish INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    completed_at DATETIME,
    cookie TEXT,
    referer TEXT,
    speed_limit_kb INTEGER,
    segment_count INTEGER DEFAULT 8,
    supports_range INTEGER DEFAULT 1,
    queue_id TEXT NOT NULL DEFAULT 'main',
    auth_username TEXT,
    auth_password TEXT,
    page_url TEXT,
    description TEXT,
    last_try_at TEXT,
    last_result TEXT
);
"#;

pub const CREATE_QUEUES_TABLE: &str = r#"
CREATE TABLE IF NOT EXISTS queues (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    max_concurrent INTEGER NOT NULL DEFAULT 2,
    auto_start INTEGER NOT NULL DEFAULT 0,
    download_order TEXT NOT NULL DEFAULT 'fifo',
    is_running INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);
"#;

pub const CREATE_SEGMENTS_TABLE: &str = r#"
CREATE TABLE IF NOT EXISTS download_segments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    download_id TEXT NOT NULL,
    segment_index INTEGER NOT NULL,
    start_offset INTEGER NOT NULL,
    end_offset INTEGER NOT NULL,
    current_offset INTEGER NOT NULL,
    is_completed INTEGER DEFAULT 0,
    FOREIGN KEY(download_id) REFERENCES downloads(id) ON DELETE CASCADE
);
"#;

pub const CREATE_SETTINGS_TABLE: &str = r#"
CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
"#;
