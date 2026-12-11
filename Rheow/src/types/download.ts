export type DownloadCategory =
  | 'All'
  | 'Compressed'
  | 'Programs'
  | 'Video'
  | 'Documents'
  | 'Music'
  | 'Other';

export type DownloadStatus =
  | 'downloading'
  | 'paused'
  | 'completed'
  | 'queued'
  | 'cancelled'
  | 'error';

/** Frontend camelCase representation of a single download byte-range segment. */
export interface DownloadSegment {
  id: number;
  segmentIndex: number;
  startOffset: number;
  endOffset: number;
  currentOffset: number;
  isCompleted: boolean;
  progressPercentage: number;
}

/** Exact snake_case serde payload emitted by Rust `engine::SegmentState`. */
export interface SegmentStateDto {
  id: number;
  segment_index: number;
  start_offset: number;
  end_offset: number;
  current_offset: number;
  is_completed: boolean;
  progress_percentage: number;
}

/** Exact snake_case serde DTO returned by Rust `get_all_downloads` (`db::DownloadRecord`). */
export interface DownloadRecord {
  id: string;
  url: string;
  filename: string;
  category: string;
  destination_path: string;
  total_size: number;
  downloaded_size: number;
  speed: number;
  eta_seconds: number;
  status: string;
  etag: string | null;
  last_modified: string | null;
  open_folder_on_finish: boolean;
  created_at: string;
  completed_at: string | null;
  cookie: string | null;
  referer: string | null;
  speed_limit_kb: number | null;
  segment_count: number | null;
  supports_range: boolean;
  queue_id: string;
  auth_username?: string | null;
  page_url?: string | null;
  description?: string | null;
  last_try_at?: string | null;
  last_result?: string | null;
  segments?: SegmentStateDto[];
}

export interface DownloadItem {
  id: string;
  url: string;
  fileName: string;
  category: DownloadCategory;
  destinationPath: string;
  totalSize: number;
  downloadedSize: number;
  progressPercentage: number;
  speedBytesPerSecond: number;
  eta: string;
  status: DownloadStatus;
  eTag?: string;
  openFolderOnFinish: boolean;
  createdAt: string;
  completedAt?: string;
  domain: string;
  cookie?: string;
  referer?: string;
  lastModified?: string;
  speedLimitKb?: number;
  segmentCount?: number;
  supportsRange?: boolean;
  queueId?: string;
  authUsername?: string;
  pageUrl?: string;
  description?: string;
  lastTryAt?: string;
  lastResult?: string;
  errorMessage?: string;
  segments: DownloadSegment[];
}

/** Exact snake_case serde DTO returned by Rust `probe_download` (`engine::probe::ProbeResult`). */
export interface ProbeResult {
  url: string;
  filename: string;
  category: string;
  total_size: number;
  supports_range: boolean;
  etag: string | null;
  last_modified: string | null;
}

/** Exact snake_case serde DTO returned by Rust `get_partitions` (`disk::PartitionInfo`). */
export interface PartitionInfo {
  letter: string;
  name: string;
  total_bytes: number;
  free_bytes: number;
  used_bytes: number;
  free_display: string;
  used_display: string;
  usage_percentage: number;
}

/** Arguments for Rust `add_and_start_download` (camelCase per Tauri v2 command binding). */
export interface AddDownloadParams {
  url: string;
  filename: string;
  category: DownloadCategory | string;
  destinationPath: string;
  totalSize: number;
  segmentCount: number;
  openFolderOnFinish: boolean;
  cookie?: string | null;
  referer?: string | null;
  etag?: string | null;
  lastModified?: string | null;
  speedLimitKb?: number | null;
  downloadLater?: boolean | null;
  supportsRange?: boolean | null;
  queueId?: string | null;
  username?: string | null;
  password?: string | null;
  pageUrl?: string | null;
  description?: string | null;
}

/** Arguments for Rust `update_download_url` (camelCase per Tauri v2 command binding). */
export interface UpdateDownloadUrlParams {
  id: string;
  url: string;
  cookie?: string | null;
  referer?: string | null;
  etag?: string | null;
  lastModified?: string | null;
  autoResume?: boolean | null;
}

/** Arguments for Rust `probe_download`. */
export interface ProbeDownloadParams {
  url: string;
  cookie?: string | null;
  referer?: string | null;
  timeoutSeconds?: number | null;
  username?: string | null;
  password?: string | null;
  pageUrl?: string | null;
  description?: string | null;
}

/** Payload emitted by Rust `download-progress` event (`engine::DownloadProgressPayload`). */
export interface DownloadProgressPayload {
  id: string;
  total_size: number;
  downloaded_size: number;
  progress_percentage: number;
  speed_bytes_per_second: number;
  eta: string;
  status: string;
  segments: SegmentStateDto[];
  supports_range?: boolean;
  segment_count?: number;
  error?: string;
}

/** Payload emitted by Rust `download-status-changed` event. */
export interface DownloadStatusChangedPayload {
  id: string;
  status: DownloadStatus | 'deleted';
  error?: string | null;
  url?: string;
  supports_range?: boolean;
  segment_count?: number;
  downloaded_bytes?: number;
  progress?: number;
  speed?: number;
  eta?: string;
  last_try_at?: string | null;
  last_result?: string | null;
}

/** Payload emitted by Rust `download-speed-limit-changed` event. */
export interface DownloadSpeedLimitChangedPayload {
  id: string;
  speed_limit_kb: number | null;
}

/** Payload emitted by Rust `download-resume-checked` event. */
export interface DownloadResumeCheckedPayload {
  id: string;
  supports_range: boolean;
}

/** Payload emitted by Rust `download-disk-full` event. */
export interface DiskFullPayload {
  id: string;
  filename: string;
  destinationPath: string;
  freeBytes: number;
  requiredBytes: number;
}

/** Payload emitted by Rust `browser-add-download` event (`server::BrowserAddPayload`). */
export interface BrowserAddDownloadPayload {
  url: string;
  filename?: string | null;
  cookie?: string | null;
  referer?: string | null;
  totalSize?: number;
  destinationPath?: string;
  username?: string;
  password?: string;
  pageUrl?: string | null;
}

/** Payload emitted by Rust `browser-add-batch` event (`server::BrowserBatchAddPayload`). */
export interface BrowserAddBatchPayload {
  urls: string[];
  referer?: string | null;
}

/** Exact camelCase serde DTO emitted by Rust `site-grabber-item` (`grabber::GrabbedAssetPayload`). */
export interface GrabbedSiteItem {
  id: string;
  url: string;
  filename: string;
  category: DownloadCategory;
  size: number;
  mimeType: string;
  depth: number;
  sourcePage: string;
}

/** Exact camelCase serde DTO emitted by Rust `site-grabber-progress` (`grabber::GrabberProgressPayload`). */
export interface SiteGrabberProgress {
  running: boolean;
  pagesScanned: number;
  filesFound: number;
  currentUrl: string;
  done: boolean;
  error?: string | null;
}

/** Batch item structure shared by BatchAddModal and useDownloads. */
export interface BatchDownloadItem {
  id: string;
  url: string;
  filename: string;
  category: DownloadCategory;
  totalSize: number;
  destinationPath: string;
  selected: boolean;
  probing?: boolean;
  supportsRange?: boolean;
  etag?: string | null;
  lastModified?: string | null;
  referer?: string | null;
}

/** Legacy system disk info type kept for backward compatibility. */
export interface SystemDiskInfo {
  driveLetter: string;
  freeBytes: number;
  totalBytes: number;
  usedBytes: number;
  activeConnections: number;
}

const VALID_CATEGORIES: ReadonlySet<string> = new Set<DownloadCategory>([
  'All',
  'Compressed',
  'Programs',
  'Video',
  'Documents',
  'Music',
  'Other',
]);

const VALID_STATUSES: ReadonlySet<string> = new Set<DownloadStatus>([
  'downloading',
  'paused',
  'completed',
  'queued',
  'cancelled',
  'error',
]);

export function normalizeDownloadCategory(raw: string): DownloadCategory {
  return VALID_CATEGORIES.has(raw) ? (raw as DownloadCategory) : 'Other';
}

export function normalizeDownloadStatus(raw: string): DownloadStatus {
  return VALID_STATUSES.has(raw) ? (raw as DownloadStatus) : 'paused';
}

export function formatEtaSeconds(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs
      .toString()
      .padStart(2, '0')}`;
  }
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export function extractDomainFromUrl(url: string): string {
  try {
    return new URL(url).hostname || 'unknown';
  } catch {
    return 'unknown';
  }
}

export function mapSegmentDtoToSegment(dto: SegmentStateDto): DownloadSegment {
  return {
    id: dto.id,
    segmentIndex: dto.segment_index,
    startOffset: dto.start_offset,
    endOffset: dto.end_offset,
    currentOffset: dto.current_offset,
    isCompleted: dto.is_completed,
    progressPercentage: dto.progress_percentage,
  };
}

export function mapDownloadRecordToItem(record: DownloadRecord): DownloadItem {
  const status = normalizeDownloadStatus(record.status);
  const pct =
    record.total_size > 0
      ? Math.min(100, (record.downloaded_size / record.total_size) * 100)
      : status === 'completed'
        ? 100
        : 0;

  let eta = '—';
  if (record.eta_seconds > 0) {
    eta = formatEtaSeconds(record.eta_seconds);
  } else if (status === 'completed') {
    eta = 'Done';
  } else if (status === 'paused') {
    eta = '—';
  } else if (status === 'queued') {
    eta = 'Queued';
  } else if (status === 'cancelled') {
    eta = 'Cancelled';
  } else if (status === 'error') {
    eta = 'Failed';
  }

  return {
    id: record.id,
    url: record.url,
    fileName: record.filename,
    category: normalizeDownloadCategory(record.category),
    destinationPath: record.destination_path,
    totalSize: record.total_size,
    downloadedSize: record.downloaded_size,
    progressPercentage: pct,
    speedBytesPerSecond: record.speed,
    eta,
    status,
    eTag: record.etag ?? undefined,
    openFolderOnFinish: record.open_folder_on_finish,
    createdAt: record.created_at,
    completedAt: record.completed_at ?? undefined,
    domain: extractDomainFromUrl(record.url),
    cookie: record.cookie ?? undefined,
    referer: record.referer ?? undefined,
    lastModified: record.last_modified ?? undefined,
    speedLimitKb: record.speed_limit_kb ?? undefined,
    segmentCount: record.segment_count ?? undefined,
    supportsRange: record.supports_range,
    queueId: record.queue_id || 'main',
    authUsername: record.auth_username ?? undefined,
    pageUrl: record.page_url ?? undefined,
    description: record.description ?? undefined,
    lastTryAt: record.last_try_at ?? undefined,
    lastResult: record.last_result ?? undefined,
    segments: Array.isArray(record.segments)
      ? record.segments.map(mapSegmentDtoToSegment)
      : [],
  };
}
