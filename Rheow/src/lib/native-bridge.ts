import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { downloadDir } from '@tauri-apps/api/path';
import type {
  AddDownloadParams,
  BrowserAddBatchPayload,
  BrowserAddDownloadPayload,
  DiskFullPayload,
  DownloadProgressPayload,
  DownloadRecord,
  DownloadResumeCheckedPayload,
  DownloadSpeedLimitChangedPayload,
  DownloadStatusChangedPayload,
  GrabbedSiteItem,
  PartitionInfo,
  ProbeDownloadParams,
  ProbeResult,
  SiteGrabberProgress,
  UpdateDownloadUrlParams,
} from '../types/download';
import type {
  BrowserIntegrationStatus,
  BrowserLaunchInfo,
  CreateQueueParams,
  ExtensionSetupInfo,
  LoadedSettings,
  QueueDetails,
  QueueRecord,
  QueueStatusChangedPayload,
  RheowSettings,
  SchedulerActionOnFinish,
  SchedulerEventPayload,
  SchedulerPostFinishCountdownPayload,
  SchedulerSettings,
  UpdateQueueParams,
} from '../types/settings';
import type { UpdateProgress, UpdateState, UpdaterSettings } from '../types/updater';
import { getMockScenario, mockInvoke, mockListen } from './mock-bridge';

/**
 * Exhaustive map of all 18 Tauri events emitted by the Rust backend.
 */
export interface RheowEventMap {
  'download-progress': DownloadProgressPayload;
  'download-status-changed': DownloadStatusChangedPayload;
  'download-speed-limit-changed': DownloadSpeedLimitChangedPayload;
  'download-resume-checked': DownloadResumeCheckedPayload;
  'download-disk-full': DiskFullPayload;
  'browser-add-download': BrowserAddDownloadPayload;
  'browser-add-batch': BrowserAddBatchPayload;
  'trigger-refresh-link': string;
  'queues-updated': Record<string, never>;
  'queue-status-changed': QueueStatusChangedPayload;
  'scheduler-event': SchedulerEventPayload;
  'scheduler-settings-changed': SchedulerSettings;
  'scheduler-post-finish-countdown': SchedulerPostFinishCountdownPayload;
  'scheduler-post-finish-countdown-cancelled': Record<string, never>;
  'site-grabber-item': GrabbedSiteItem;
  'site-grabber-progress': SiteGrabberProgress;
  'rheow-update-status': UpdateState;
  'rheow-update-progress': UpdateProgress;
}

export type RheowEventName = keyof RheowEventMap;

/**
 * Returns true when running inside the real Tauri v2 WebView2 shell and NOT
 * overridden by a dev/Playwright `?__mock=<slug>` fixture query parameter.
 */
export function isTauriRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  if (import.meta.env.DEV && getMockScenario() !== null) return false;
  return '__TAURI_INTERNALS__' in window;
}

async function callCommand<T>(
  command: string,
  args?: Record<string, unknown>
): Promise<T> {
  if (!isTauriRuntime()) {
    return mockInvoke<T>(command, args);
  }
  return invoke<T>(command, args);
}

/**
 * Subscribes to any of the 18 typed Tauri backend events. Automatically
 * delegates to the in-memory mock event bus when running outside Tauri.
 */
export async function onNativeEvent<K extends RheowEventName>(
  event: K,
  handler: (payload: RheowEventMap[K]) => void
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) {
    return mockListen<RheowEventMap[K]>(event, handler);
  }
  return listen<RheowEventMap[K]>(event, (tauriEvent) => {
    handler(tauriEvent.payload);
  });
}

/** Resolves the OS Downloads directory via `@tauri-apps/api/path`, or `null` outside Tauri. */
export async function getOsDownloadDir(): Promise<string | null> {
  if (!isTauriRuntime()) {
    return 'C:\\Users\\USER\\Downloads\\Rheow';
  }
  try {
    const dir = await downloadDir();
    return dir || null;
  } catch {
    return null;
  }
}

// ============================================================================
// All 57 Registered Rust `#[tauri::command]` Wrappers (48 main.rs + 9 updater.rs)
// ============================================================================

// --- Disk & Storage (Commands 1–2) ---

/** #1 `get_partitions` (fixes ENG-01: previously miscalled `get_system_partitions`). */
export function getPartitions(): Promise<PartitionInfo[]> {
  return callCommand<PartitionInfo[]>('get_partitions');
}

/** #2 `get_free_disk_space` */
export function getFreeDiskSpace(path: string): Promise<number> {
  return callCommand<number>('get_free_disk_space', { path });
}

// --- Probe & Destination Resolution (Commands 3–4) ---

/** #3 `probe_download` (fixes ENG-01: previously miscalled `probe_url`). */
export function probeDownload(params: ProbeDownloadParams): Promise<ProbeResult> {
  return callCommand<ProbeResult>('probe_download', {
    url: params.url,
    cookie: params.cookie ?? null,
    referer: params.referer ?? null,
    timeoutSeconds: params.timeoutSeconds ?? null,
    username: params.username ?? null,
    password: params.password ?? null,
  });
}

export interface GetDefaultDestinationParams {
  category: string;
  filename: string;
  basePath?: string | null;
  categorySubfolders?: Record<string, string> | null;
}

/** #4 `get_default_destination` */
export function getDefaultDestination(
  params: GetDefaultDestinationParams
): Promise<string> {
  return callCommand<string>('get_default_destination', {
    category: params.category,
    filename: params.filename,
    basePath: params.basePath ?? null,
    categorySubfolders: params.categorySubfolders ?? null,
  });
}

// --- Engine Settings (Commands 5–6) ---

/** #5 `load_settings` */
export function loadSettings(): Promise<LoadedSettings> {
  return callCommand<LoadedSettings>('load_settings');
}

/** #6 `save_settings` */
export function saveSettings(settings: RheowSettings): Promise<void> {
  return callCommand<void>('save_settings', { settings });
}

// --- Browser Extension Integration (Commands 7–11) ---

/** #7 `get_browser_integration_status` */
export function getBrowserIntegrationStatus(): Promise<BrowserIntegrationStatus> {
  return callCommand<BrowserIntegrationStatus>('get_browser_integration_status');
}

/** #8 `prepare_browser_extension` (fixes ENG-01: previously miscalled `prepare_extension_setup`). */
export function prepareBrowserExtension(): Promise<ExtensionSetupInfo> {
  return callCommand<ExtensionSetupInfo>('prepare_browser_extension');
}

/** #9 `open_extension_folder` */
export function openExtensionFolder(): Promise<ExtensionSetupInfo> {
  return callCommand<ExtensionSetupInfo>('open_extension_folder');
}

/** #10 `open_browser_for_extension` (fixes ENG-01: replaces invalid `open_url_in_browser` for chrome:// / edge://). */
export function openBrowserForExtension(): Promise<BrowserLaunchInfo> {
  return callCommand<BrowserLaunchInfo>('open_browser_for_extension');
}

/** #11 `detect_browser_for_extension` */
export function detectBrowserForExtension(): Promise<BrowserLaunchInfo | null> {
  return callCommand<BrowserLaunchInfo | null>('detect_browser_for_extension');
}

// --- Clipboard (Commands 12–13) ---

/** #12 `copy_text_to_clipboard` */
export function copyTextToClipboard(text: string): Promise<void> {
  return callCommand<void>('copy_text_to_clipboard', { text });
}

/** #13 `read_clipboard_text` */
export function readClipboardText(): Promise<string> {
  return callCommand<string>('read_clipboard_text');
}

// --- Download Lifecycle & Controls (Commands 14–24, 38, 48) ---

/** #14 `add_and_start_download` */
export function addAndStartDownload(params: AddDownloadParams): Promise<string> {
  return callCommand<string>('add_and_start_download', {
    url: params.url,
    filename: params.filename,
    category: params.category,
    destinationPath: params.destinationPath,
    totalSize: params.totalSize,
    segmentCount: params.segmentCount,
    openFolderOnFinish: params.openFolderOnFinish,
    cookie: params.cookie ?? null,
    referer: params.referer ?? null,
    etag: params.etag ?? null,
    lastModified: params.lastModified ?? null,
    speedLimitKb: params.speedLimitKb ?? null,
    downloadLater: params.downloadLater ?? false,
    supportsRange: params.supportsRange !== false,
    queueId: params.queueId ?? 'main',
    username: params.username ?? null,
    password: params.password ?? null,
    pageUrl: params.pageUrl ?? null,
    description: params.description ?? null,
  });
}

/** #15 `check_resume_support` */
export function checkResumeSupport(id: string): Promise<boolean> {
  return callCommand<boolean>('check_resume_support', { id });
}

/** #16 `resume_download` */
export function resumeDownload(id: string): Promise<void> {
  return callCommand<void>('resume_download', { id });
}

/** #17 `resume_downloads` */
export function resumeDownloads(ids: string[]): Promise<void> {
  return callCommand<void>('resume_downloads', { ids });
}

/** #18 `pause_download` */
export function pauseDownload(id: string): Promise<void> {
  return callCommand<void>('pause_download', { id });
}

/** #19 `cancel_download` */
export function cancelDownload(id: string): Promise<void> {
  return callCommand<void>('cancel_download', { id });
}

/** #20 `delete_download` */
export function deleteDownload(id: string, deleteFile = false): Promise<void> {
  return callCommand<void>('delete_download', { id, deleteFile });
}

/** #21 `redownload` */
export function redownload(id: string): Promise<void> {
  return callCommand<void>('redownload', { id });
}

/** #22 `set_download_speed_limit` */
export function setDownloadSpeedLimit(
  id: string,
  speedLimitKb: number | null
): Promise<void> {
  return callCommand<void>('set_download_speed_limit', { id, speedLimitKb });
}

/** #23 `pause_all_downloads` */
export function pauseAllDownloads(): Promise<void> {
  return callCommand<void>('pause_all_downloads');
}

/** #24 `resume_all_downloads` */
export function resumeAllDownloads(): Promise<void> {
  return callCommand<void>('resume_all_downloads');
}

// --- Multi-Queue Management (Commands 25–35) ---

/** #25 `start_queue` */
export function startQueue(queueId?: string | null): Promise<void> {
  return callCommand<void>('start_queue', { queueId: queueId ?? 'main' });
}

/** #26 `pause_queue` */
export function pauseQueue(queueId?: string | null): Promise<void> {
  return callCommand<void>('pause_queue', { queueId: queueId ?? 'main' });
}

/** #27 `stop_all_queues` */
export function stopAllQueues(): Promise<void> {
  return callCommand<void>('stop_all_queues');
}

/** #28 `get_queues` */
export function getQueues(): Promise<QueueRecord[]> {
  return callCommand<QueueRecord[]>('get_queues');
}

/** #29 `create_queue` */
export function createQueue(params: CreateQueueParams): Promise<QueueRecord> {
  return callCommand<QueueRecord>('create_queue', {
    name: params.name,
    maxConcurrent: params.maxConcurrent,
    autoStart: params.autoStart,
    downloadOrder: params.downloadOrder,
  });
}

/** #30 `update_queue` */
export function updateQueue(params: UpdateQueueParams): Promise<QueueRecord> {
  return callCommand<QueueRecord>('update_queue', {
    id: params.id,
    name: params.name ?? null,
    maxConcurrent: params.maxConcurrent ?? null,
    autoStart: params.autoStart ?? null,
    downloadOrder: params.downloadOrder ?? null,
  });
}

/** #31 `delete_queue` */
export function deleteQueue(id: string): Promise<void> {
  return callCommand<void>('delete_queue', { id });
}

/** #32 `move_downloads_to_queue` */
export function moveDownloadsToQueue(ids: string[], queueId: string): Promise<void> {
  return callCommand<void>('move_downloads_to_queue', { ids, queueId });
}

/** #33 `get_queue_status` */
export function getQueueStatus(): Promise<boolean> {
  return callCommand<boolean>('get_queue_status');
}

/** #34 `get_queue_details` */
export function getQueueDetails(): Promise<QueueDetails> {
  return callCommand<QueueDetails>('get_queue_details');
}

/** #35 `set_queue_max_concurrent` */
export function setQueueMaxConcurrent(
  count: number,
  queueId?: string | null
): Promise<void> {
  return callCommand<void>('set_queue_max_concurrent', {
    count,
    queueId: queueId ?? null,
  });
}

// --- Scheduler (Commands 36–37, 45–46) ---

/** #36 `get_scheduler_settings` */
export function getSchedulerSettings(): Promise<SchedulerSettings> {
  return callCommand<SchedulerSettings>('get_scheduler_settings');
}

/** #37 `save_scheduler_settings` */
export function saveSchedulerSettings(settings: SchedulerSettings): Promise<void> {
  return callCommand<void>('save_scheduler_settings', { settings });
}

/** #38 `get_all_downloads` */
export function getAllDownloads(): Promise<DownloadRecord[]> {
  return callCommand<DownloadRecord[]>('get_all_downloads');
}

// --- Native File System & OS Shell (Commands 39–42, 47) ---

/** #39 `pick_destination_folder` */
export function pickDestinationFolder(): Promise<string | null> {
  return callCommand<string | null>('pick_destination_folder');
}

/** #40 `open_file` */
export function openFile(path: string): Promise<void> {
  return callCommand<void>('open_file', { path });
}

/** #41 `open_folder` */
export function openFolder(path: string): Promise<void> {
  return callCommand<void>('open_folder', { path });
}

/** #42 `open_app_data_folder` */
export function openAppDataFolder(): Promise<void> {
  return callCommand<void>('open_app_data_folder');
}

// --- Site Grabber (Commands 43–44) ---

export interface StartSiteGrabParams {
  url: string;
  maxDepth: number;
  filter?: string | null;
}

/** #43 `start_site_grab` */
export function startSiteGrab(params: StartSiteGrabParams): Promise<void> {
  return callCommand<void>('start_site_grab', {
    url: params.url,
    maxDepth: params.maxDepth,
    filter: params.filter ?? null,
  });
}

/** #44 `stop_site_grab` */
export function stopSiteGrab(): Promise<void> {
  return callCommand<void>('stop_site_grab');
}

/** #45 `cancel_scheduled_action` */
export function cancelScheduledAction(): Promise<void> {
  return callCommand<void>('cancel_scheduled_action');
}

/** #46 `execute_scheduled_action_now` */
export function executeScheduledActionNow(
  action?: SchedulerActionOnFinish | null
): Promise<void> {
  return callCommand<void>('execute_scheduled_action_now', {
    action: action ?? null,
  });
}

/** #47 `open_browser_url` (strictly `http://` / `https://`; fixes ENG-01 `open_url_in_browser`). */
export function openBrowserUrl(url: string): Promise<void> {
  return callCommand<void>('open_browser_url', { url });
}

/** #48 `update_download_url` (fixes ENG-01: previously miscalled `refresh_download_link`). */
export function updateDownloadUrl(params: UpdateDownloadUrlParams): Promise<void> {
  return callCommand<void>('update_download_url', {
    id: params.id,
    url: params.url,
    cookie: params.cookie ?? null,
    referer: params.referer ?? null,
    etag: params.etag ?? null,
    lastModified: params.lastModified ?? null,
    autoResume: params.autoResume ?? true,
  });
}

/** #49 `update_download_description` */
export function updateDownloadDescription(
  id: string,
  description: string | null
): Promise<void> {
  return callCommand<void>('update_download_description', {
    id,
    description,
  });
}

/**
 * High-level helper for Refresh Expired Link (ENG-01 #3):
 * updates the URL/headers in SQLite, and either resumes in place or restarts
 * from byte 0 via `redownload` when `restartFromBeginning` is requested.
 */
export async function refreshDownloadLink(
  params: Omit<UpdateDownloadUrlParams, 'autoResume'> & {
    restartFromBeginning?: boolean;
  }
): Promise<void> {
  const { restartFromBeginning = false, ...updateParams } = params;
  await updateDownloadUrl({
    ...updateParams,
    autoResume: !restartFromBeginning,
  });
  if (restartFromBeginning) {
    await redownload(params.id);
  }
}

// --- Signed Auto-Updater (Commands 49–57) ---

/** #49 `get_update_state` */
export function getUpdateState(): Promise<UpdateState> {
  return callCommand<UpdateState>('get_update_state');
}

/** #50 `check_for_update` */
export function checkForUpdate(manual: boolean): Promise<UpdateState> {
  return callCommand<UpdateState>('check_for_update', { manual });
}

/** #51 `download_update` */
export function downloadUpdate(): Promise<UpdateState> {
  return callCommand<UpdateState>('download_update');
}

/** #52 `install_update` */
export function installUpdate(pauseAll: boolean): Promise<UpdateState> {
  return callCommand<UpdateState>('install_update', { pauseAll });
}

/** #53 `get_updater_settings` */
export function getUpdaterSettings(): Promise<UpdaterSettings> {
  return callCommand<UpdaterSettings>('get_updater_settings');
}

/** #54 `save_updater_settings` */
export function saveUpdaterSettings(
  settings: UpdaterSettings
): Promise<UpdaterSettings> {
  return callCommand<UpdaterSettings>('save_updater_settings', { settings });
}

/** #55 `dismiss_update` */
export function dismissUpdate(version: string): Promise<void> {
  return callCommand<void>('dismiss_update', { version });
}

/** #56 `acknowledge_update_notes` */
export function acknowledgeUpdateNotes(): Promise<void> {
  return callCommand<void>('acknowledge_update_notes');
}

/** #57 `get_latest_release_notes` */
export function getLatestReleaseNotes(): Promise<string> {
  return callCommand<string>('get_latest_release_notes');
}

/** Grouped convenience object exposing all 57 commands + event subscription helper. */
export const nativeBridge = {
  isTauriRuntime,
  onEvent: onNativeEvent,
  getOsDownloadDir,
  getPartitions,
  getFreeDiskSpace,
  probeDownload,
  getDefaultDestination,
  loadSettings,
  saveSettings,
  getBrowserIntegrationStatus,
  prepareBrowserExtension,
  openExtensionFolder,
  openBrowserForExtension,
  detectBrowserForExtension,
  copyTextToClipboard,
  readClipboardText,
  addAndStartDownload,
  checkResumeSupport,
  resumeDownload,
  resumeDownloads,
  pauseDownload,
  cancelDownload,
  deleteDownload,
  redownload,
  setDownloadSpeedLimit,
  pauseAllDownloads,
  resumeAllDownloads,
  startQueue,
  pauseQueue,
  stopAllQueues,
  getQueues,
  createQueue,
  updateQueue,
  deleteQueue,
  moveDownloadsToQueue,
  getQueueStatus,
  getQueueDetails,
  setQueueMaxConcurrent,
  getSchedulerSettings,
  saveSchedulerSettings,
  getAllDownloads,
  pickDestinationFolder,
  openFile,
  openFolder,
  openAppDataFolder,
  startSiteGrab,
  stopSiteGrab,
  cancelScheduledAction,
  executeScheduledActionNow,
  openBrowserUrl,
  updateDownloadUrl,
  refreshDownloadLink,
  getUpdateState,
  checkForUpdate,
  downloadUpdate,
  installUpdate,
  getUpdaterSettings,
  saveUpdaterSettings,
  dismissUpdate,
  acknowledgeUpdateNotes,
  getLatestReleaseNotes,
} as const;
