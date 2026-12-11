export type ConnectionSpeedPreset = 'high_speed' | 'medium_speed' | 'low_speed';

export const CATEGORY_SUBFOLDER_KEYS = [
  'Compressed',
  'Programs',
  'Video',
  'Documents',
  'Music',
  'Other',
] as const;

export type CategorySubfolderKey = (typeof CATEGORY_SUBFOLDER_KEYS)[number];

export const DEFAULT_CATEGORY_SUBFOLDERS: Record<CategorySubfolderKey, string> = {
  Compressed: 'Compressed',
  Programs: 'Programs',
  Video: 'Video',
  Documents: 'Documents',
  Music: 'Music',
  Other: 'General',
};

export type SpeedLimiterMode = 'per_download' | 'global';
export type SegmentationMode = 'dynamic' | 'fixed';

/** Matches Rust `settings::EngineSettings` (`#[serde(rename_all = "camelCase")]`). */
export interface RheowSettings {
  maxConnections: number; // 1, 2, 4, 8, 16, 24, 32
  connectionSpeedPreset: ConnectionSpeedPreset;
  defaultDownloadPath: string;
  connectionTimeoutSeconds: number;
  maxRetries: number;
  preallocateDiskSpace: boolean;
  openFolderOnFinishDefault: boolean;
  confirmDeletePrompt: boolean;
  deleteFileFromDiskDefault: boolean;
  autostartEnabled: boolean;
  closeToTray: boolean;
  startMinimized: boolean;
  /** Category -> subfolder name (relative) or absolute folder path. Empty means no subfolder. */
  categorySubfolders: Record<string, string>;
  /** Speed limiter mode: 'per_download' or 'global'. */
  speedLimiterMode: SpeedLimiterMode;
  /** Global speed limit in KB/s when speedLimiterMode === 'global'. */
  globalSpeedLimitKb?: number | null;
  enableSpeedLimiterOnStartup: boolean;
  notifyOnCompletion: boolean;
  segmentationMode: SegmentationMode;
  validateResumeHeaders: boolean;
}

/** Return shape of Rust `load_settings` (`LoadedSettings`). */
export interface LoadedSettings {
  settings: RheowSettings;
  stored: boolean;
}

export type SchedulerActionOnFinish = 'none' | 'shutdown' | 'sleep' | 'quit';

/** Matches Rust `settings::SchedulerSettings` (`#[serde(rename_all = "camelCase")]`). */
export interface SchedulerSettings {
  enabled: boolean;
  startTime: string; // "HH:MM" e.g. "02:00"
  stopTime?: string | null; // "HH:MM" e.g. "06:00"
  days: number[]; // 1 = Mon ... 7 = Sun, empty = everyday
  actionOnFinish: SchedulerActionOnFinish;
  maxConcurrentQueue: number; // 1 to 10
  targetQueueId: string;
}

export const DEFAULT_SCHEDULER_SETTINGS: SchedulerSettings = {
  enabled: false,
  startTime: '02:00',
  stopTime: '06:00',
  days: [],
  actionOnFinish: 'none',
  maxConcurrentQueue: 2,
  targetQueueId: 'main',
};

export type QueueDownloadOrder = 'fifo' | 'smallest';

/** Matches Rust `db::QueueRecord` (`#[serde(rename_all = "camelCase")]`). */
export interface QueueRecord {
  id: string;
  name: string;
  maxConcurrent: number;
  autoStart: boolean;
  downloadOrder: QueueDownloadOrder;
  isRunning: boolean;
  createdAt: string;
}

/** Matches Rust `QueueDetails` (`#[serde(rename_all = "camelCase")]`). */
export interface QueueDetails {
  isRunning: boolean;
  activeCount: number;
  queuedCount: number;
  maxConcurrent: number;
}

/** Arguments for Rust `create_queue`. */
export interface CreateQueueParams {
  name: string;
  maxConcurrent: number;
  autoStart: boolean;
  downloadOrder: QueueDownloadOrder;
}

/** Arguments for Rust `update_queue`. */
export interface UpdateQueueParams {
  id: string;
  name?: string | null;
  maxConcurrent?: number | null;
  autoStart?: boolean | null;
  downloadOrder?: QueueDownloadOrder | null;
}

/** Exact snake_case serde DTO from Rust `server::BridgeLastRequest`. */
export interface BridgeLastRequest {
  method: string;
  path: string;
  at: string;
}

/** Exact snake_case serde DTO from Rust `server::BridgeStatus`. */
export interface BridgeStatus {
  running: boolean;
  host: string;
  port: number;
  endpoint: string;
  request_count: number;
  extension_connected: boolean;
  last_request: BridgeLastRequest | null;
}

/** Exact snake_case serde DTO from Rust `get_browser_integration_status`. */
export interface BrowserIntegrationStatus {
  bridge: BridgeStatus;
  extension_path: string | null;
  extension_setup_path: string | null;
  extension_version: string | null;
}

/** Exact snake_case serde DTO from Rust `prepare_browser_extension` / `open_extension_folder`. */
export interface ExtensionSetupInfo {
  path: string;
  version: string | null;
  copied: boolean;
}

/** Exact snake_case serde DTO from Rust `detect_browser_for_extension` / `open_browser_for_extension`. */
export interface BrowserLaunchInfo {
  browser: string;
  extensions_url: string;
}

/** Payload emitted by Rust `queue-status-changed` event. */
export interface QueueStatusChangedPayload {
  queueId?: string;
  isRunning?: boolean;
  maxConcurrent?: number;
  queuedCount?: number;
}

/** Payload emitted by Rust `scheduler-event` event. */
export interface SchedulerEventPayload {
  type: 'started' | 'stopped' | 'all_completed' | string;
  time: string;
  message: string;
}

/** Payload emitted by Rust `scheduler-post-finish-countdown` event. */
export interface SchedulerPostFinishCountdownPayload {
  action: SchedulerActionOnFinish;
  seconds: number;
}

export type ActiveView = 'downloads' | 'queues' | 'scheduler' | 'grabber' | 'settings';
export type StatusViewFilter = 'all' | 'downloading' | 'completed' | 'paused' | 'queued';
export type SortField =
  | 'speed'
  | 'name'
  | 'size'
  | 'progress'
  | 'date'
  | 'status'
  | 'timeLeft'
  | 'createdAt';
export type SortDirection = 'asc' | 'desc';

export const DEFAULT_SETTINGS: RheowSettings = {
  maxConnections: 8,
  connectionSpeedPreset: 'high_speed',
  defaultDownloadPath: '',
  connectionTimeoutSeconds: 30,
  maxRetries: 10,
  preallocateDiskSpace: true,
  openFolderOnFinishDefault: true,
  confirmDeletePrompt: true,
  deleteFileFromDiskDefault: false,
  autostartEnabled: true,
  closeToTray: true,
  startMinimized: false,
  categorySubfolders: { ...DEFAULT_CATEGORY_SUBFOLDERS },
  speedLimiterMode: 'per_download',
  globalSpeedLimitKb: null,
  enableSpeedLimiterOnStartup: false,
  notifyOnCompletion: true,
  segmentationMode: 'dynamic',
  validateResumeHeaders: true,
};

export const CONNECTION_COUNT_OPTIONS = [1, 2, 4, 8, 16, 24, 32] as const;

/** Merges persisted settings with defaults, including the nested category map. */
export function withSettingsDefaults(
  partial?: Partial<RheowSettings> | null
): RheowSettings {
  let defaultDownloadPath =
    partial?.defaultDownloadPath?.trim() ?? DEFAULT_SETTINGS.defaultDownloadPath;
  if (defaultDownloadPath.toLowerCase() === 'c:\\downloads') {
    defaultDownloadPath = '';
  }

  return {
    ...DEFAULT_SETTINGS,
    ...(partial ?? {}),
    defaultDownloadPath,
    confirmDeletePrompt: partial?.confirmDeletePrompt ?? DEFAULT_SETTINGS.confirmDeletePrompt,
    deleteFileFromDiskDefault:
      partial?.deleteFileFromDiskDefault ?? DEFAULT_SETTINGS.deleteFileFromDiskDefault,
    autostartEnabled: partial?.autostartEnabled ?? DEFAULT_SETTINGS.autostartEnabled,
    closeToTray: partial?.closeToTray ?? DEFAULT_SETTINGS.closeToTray,
    startMinimized: partial?.startMinimized ?? DEFAULT_SETTINGS.startMinimized,
    speedLimiterMode: partial?.speedLimiterMode ?? DEFAULT_SETTINGS.speedLimiterMode,
    globalSpeedLimitKb: partial?.globalSpeedLimitKb ?? DEFAULT_SETTINGS.globalSpeedLimitKb,
    enableSpeedLimiterOnStartup:
      partial?.enableSpeedLimiterOnStartup ?? DEFAULT_SETTINGS.enableSpeedLimiterOnStartup,
    notifyOnCompletion: partial?.notifyOnCompletion ?? DEFAULT_SETTINGS.notifyOnCompletion,
    segmentationMode:
      partial?.segmentationMode === 'fixed' ? 'fixed' : DEFAULT_SETTINGS.segmentationMode,
    validateResumeHeaders:
      partial?.validateResumeHeaders ?? DEFAULT_SETTINGS.validateResumeHeaders,
    categorySubfolders: {
      ...DEFAULT_CATEGORY_SUBFOLDERS,
      ...(partial?.categorySubfolders ?? {}),
    },
  };
}

const WINDOWS_RESERVED_NAME_RE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i;

/**
 * Sanitizes an untrusted filename into a safe single-component leaf filename:
 * extracts the final path segment, strips control chars and NTFS illegal chars
 * (including ADS colons), trims trailing dots/spaces, rejects '.'/'..', and
 * prefixes Windows reserved device names.
 */
export function sanitizeDownloadFilename(raw: string): string {
  const leaf = raw
    .split(/[\\/]/)
    .filter((part) => part.length > 0)
    .pop() ?? '';

  const cleaned = Array.from(leaf)
    .map((ch) => {
      const code = ch.charCodeAt(0);
      if (code < 0x20 || code === 0x7f || /[\\/:*?"<>|]/.test(ch)) {
        return '_';
      }
      return ch;
    })
    .join('')
    .trim()
    .replace(/[. ]+$/, '')
    .trim();

  if (!cleaned || cleaned === '.' || cleaned === '..') {
    return 'download.bin';
  }
  return WINDOWS_RESERVED_NAME_RE.test(cleaned) ? `_${cleaned}` : cleaned;
}

/** Mirrors the backend path resolution for the browser-only fallback preview. */
export function resolveCategoryPathPreview(
  basePath: string,
  category: string,
  filename: string,
  subfolders?: Record<string, string>
): string {
  const safeFilename = sanitizeDownloadFilename(filename);
  const base = basePath.trim();
  const raw =
    subfolders?.[category] ??
    DEFAULT_CATEGORY_SUBFOLDERS[category as CategorySubfolderKey] ??
    'General';
  const sub = raw.trim();

  if (!base) {
    return sub ? `${sub}\\${safeFilename}` : safeFilename;
  }
  if (!sub) return `${base}\\${safeFilename}`;
  if (/^[a-zA-Z]:[\\/]/.test(sub) || sub.startsWith('\\\\')) {
    return `${sub.replace(/[\\/]+$/, '')}\\${safeFilename}`;
  }
  const safeSub = sub
    .split(/[\\/]/)
    .filter((seg) => seg && seg !== '.' && seg !== '..')
    .join('\\');
  if (!safeSub) return `${base}\\${safeFilename}`;
  return `${base}\\${safeSub}\\${safeFilename}`;
}
