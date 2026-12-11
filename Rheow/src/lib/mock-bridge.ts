import type {
  AddDownloadParams,
  BatchDownloadItem,
  BrowserAddDownloadPayload,
  DiskFullPayload,
  DownloadItem,
  DownloadRecord,
  DownloadSegment,
  GrabbedSiteItem,
  PartitionInfo,
  ProbeDownloadParams,
  ProbeResult,
  SiteGrabberProgress,
  UpdateDownloadUrlParams,
} from '../types/download';
import {
  extractDomainFromUrl,
  normalizeDownloadCategory,
} from '../types/download';
import type {
  ActiveView,
  BrowserIntegrationStatus,
  BrowserLaunchInfo,
  CreateQueueParams,
  ExtensionSetupInfo,
  LoadedSettings,
  QueueDetails,
  QueueRecord,
  RheowSettings,
  SchedulerActionOnFinish,
  SchedulerSettings,
  SortDirection,
  SortField,
  StatusViewFilter,
  UpdateQueueParams,
} from '../types/settings';
import {
  DEFAULT_CATEGORY_SUBFOLDERS,
  DEFAULT_SCHEDULER_SETTINGS,
  DEFAULT_SETTINGS,
  resolveCategoryPathPreview,
  withSettingsDefaults,
} from '../types/settings';
import type { UpdateState, UpdaterSettings } from '../types/updater';
import { DEFAULT_UPDATER_SETTINGS } from '../types/updater';

const KB = 1024;
const MB = 1024 * 1024;
const GB = 1024 * 1024 * 1024;

export const MOCK_FRAME_SLUGS = [
  'rheow-dashboard-option-1-polished',
  'rheow-01a-multi-select',
  'rheow-01b-update-banner-context-menu',
  'rheow-01c-collapsed-sidebar',
  'rheow-01d-empty-downloads-view',
  'rheow-01e-empty-search-results',
  'rheow-01f-feedback-update-notice-toast',
  'rheow-01g-min-width-1000x600',
  'rheow-02a-queues-running',
  'rheow-02b-queues-idle',
  'rheow-02c-queues-empty',
  'rheow-03a-scheduler-active',
  'rheow-03b-scheduler-off',
  'rheow-03c-scheduler-empty-queue',
  'rheow-03d-scheduler-timepicker-popover',
  'rheow-04a-site-grabber-ready',
  'rheow-04b-site-grabber-scanning',
  'rheow-04c-site-grabber-results',
  'rheow-05a-settings-default',
  'rheow-05b-settings-browser-offline-update-68',
  'rheow-05c-settings-disclosures-expanded',
  'rheow-06a-add-url-modal',
  'rheow-06b-file-info-modal',
  'rheow-06c-batch-add-modal',
  'rheow-06d-speed-limiter-modal',
  'rheow-06e-browser-setup-wizard',
  'rheow-06f-refresh-expired-link',
  'rheow-06g-link-expired-prompt',
  'rheow-06h-disk-full-modal',
  'rheow-06i-delete-confirmation-modal',
  'rheow-06j-update-install-dialog',
  'rheow-06k-batch-add-step-1',
  'rheow-06l-add-url-error-state',
  'rheow-06m-file-info-single-stream',
  'rheow-06n-browser-setup-step-1-waiting',
  'rheow-06o-browser-setup-complete',
  'rheow-06p-refresh-link-size-mismatch',
  'rheow-06q-what-s-new-release-notes',
  'rheow-06r-pre-flight-disk-warning',
  'rheow-06s-post-finish-shutdown-countdown',
  'rheow-06t-new-queue-modal',
  'rheow-06u-refresh-link-verified-match',
  'rheow-06v-refresh-link-probe-error',
  'rheow-06w-properties-downloading',
  'rheow-06x-properties-lanes-cookie',
  'rheow-06y-properties-error',
  'rheow-06z-properties-completed',
] as const;

export type MockFrameSlug = (typeof MOCK_FRAME_SLUGS)[number];

export interface MockSidebarCountsOverride {
  all: number;
  downloading: number;
  completed: number;
  paused: number;
  queued: number;
  queuesBadge: number;
}

export type MockModalDescriptor =
  | {
      kind: 'add-url';
      initialUrl: string;
      useAuth: boolean;
      username?: string;
      password?: string;
      error?: string;
    }
  | {
      kind: 'file-info';
      data: BrowserAddDownloadPayload;
      categoryLabel?: string;
      probing?: boolean;
      supportsRange: boolean;
      sizeUnknown?: boolean;
      openFolderOnFinish: boolean;
      diskWarning?: {
        requiredBytes: number;
        freeBytes: number;
        driveLabel: string;
      };
    }
  | {
      kind: 'batch-add';
      step: 'input' | 'review';
      rawUrls: string[];
      saveFolder: string;
      items: BatchDownloadItem[];
    }
  | {
      kind: 'speed-limiter';
      downloadId: string;
      speedLimit: number;
      unit: 'KBytes/sec' | 'MBytes/sec';
      hasActiveLimit: boolean;
    }
  | {
      kind: 'browser-setup';
      step: 'waiting' | 'connected-step1' | 'complete';
      browserName: string;
      extensionsUrl: string;
      extensionPath: string;
      extensionVersion: string;
    }
  | {
      kind: 'refresh-link';
      download: DownloadItem;
      state: 'listening' | 'verified' | 'size-mismatch' | 'probe-error';
      sourcePage: string;
      freshUrl: string;
      capturedFromBrowser?: string;
      probedSize?: number;
      supportsRange?: boolean;
      errorMessage?: string;
    }
  | {
      kind: 'link-expired';
      download: DownloadItem;
      errorMessage: string;
    }
  | {
      kind: 'disk-full';
      payload: DiskFullPayload;
      driveLabel: string;
    }
  | {
      kind: 'delete-confirm';
      items: DownloadItem[];
      deleteFilesFromDisk: boolean;
      confirmBeforeDeleting: boolean;
    }
  | {
      kind: 'update-install';
      version: string;
      activeDownloads: number;
      notes: string;
    }
  | {
      kind: 'update-notes';
      version: string;
      notes: string;
    }
  | {
      kind: 'shutdown-countdown';
      action: SchedulerActionOnFinish;
      seconds: number;
      queueName: string;
      completedCount: number;
    }
  | {
      kind: 'new-queue';
      name: string;
      maxConcurrent: number;
      autoStart: boolean;
      downloadOrder: 'fifo' | 'smallest';
    }
  | {
      kind: 'properties';
      download: DownloadItem;
      scrollToBottom?: boolean;
    };

export interface MockGrabberScenario {
  urlInput: string;
  maxDepth: number;
  filter: string;
  activeFilters?: string[];
  items: GrabbedSiteItem[];
  selectedIds: string[];
  progress: SiteGrabberProgress;
  progressPercent: number;
}

export interface MockScenario {
  slug: MockFrameSlug;
  name: string;
  viewport: { width: number; height: number };
  activeView: ActiveView;
  statusFilter: StatusViewFilter;
  sidebarCollapsed: boolean;
  searchQuery: string;
  sortField: SortField | null;
  sortDirection: SortDirection;
  selectedId?: string;
  selectedIds: string[];
  sidebarCountsOverride?: MockSidebarCountsOverride;
  openModal: MockModalDescriptor | null;
  contextMenu?: { downloadId: string; x: number; y: number } | null;
  timePickerOpen?: 'start' | 'stop' | null;
  toastMessage?: string | null;
  showUpdateBanner?: boolean;
  showUpdateNotice?: boolean;
  settingsExpanded?: {
    categorySubfolders: boolean;
    advancedEngine: boolean;
  };
  settingsScrollAnchor?: 'top' | 'browser' | 'storage' | 'updates';
  settingsHiddenSections?: Array<'desktop' | 'browser'>;
  schedulerSavedIndicator?: boolean;
  downloads: DownloadItem[];
  queues: QueueRecord[];
  activeQueueId: string;
  queueDetails: QueueDetails;
  scheduler: SchedulerSettings;
  grabber: MockGrabberScenario;
  settings: RheowSettings;
  updater: UpdateState;
  partitions: PartitionInfo[];
  browserStatus: BrowserIntegrationStatus;
  detectedBrowser: BrowserLaunchInfo | null;
  probeResponses?: Record<string, ProbeResult | { error: string }>;
  freeDiskSpaceByDrive?: Record<string, number>;
}

function makeLaneSegments(totalSize: number, percents: number[]): DownloadSegment[] {
  const count = Math.max(1, percents.length);
  const safeTotal = Math.max(count, Math.round(totalSize));
  const chunkSize = Math.floor(safeTotal / count);
  return percents.map((rawPct, idx) => {
    const startOffset = idx * chunkSize;
    const endOffset = idx === count - 1 ? safeTotal - 1 : (idx + 1) * chunkSize - 1;
    const span = Math.max(1, endOffset - startOffset + 1);
    const pct = Math.min(100, Math.max(0, rawPct));
    const done = pct >= 100 ? span : Math.round((span * pct) / 100);
    return {
      id: idx,
      segmentIndex: idx,
      startOffset,
      endOffset,
      currentOffset: startOffset + done,
      isCompleted: pct >= 100,
      progressPercentage: pct,
    };
  });
}

function makeSegments(totalSize: number, progressPct: number, count = 8): DownloadSegment[] {
  const safeTotal = Math.max(count, Math.round(totalSize));
  const chunkSize = Math.floor(safeTotal / count);
  return Array.from({ length: count }, (_, idx) => {
    const startOffset = idx * chunkSize;
    const endOffset = idx === count - 1 ? safeTotal - 1 : (idx + 1) * chunkSize - 1;
    const span = Math.max(1, endOffset - startOffset + 1);
    // Subtle deterministic variation across segments so the 8-lane strip mirrors FigCraft
    const laneFactor =
      progressPct >= 100
        ? 1
        : progressPct <= 0
          ? 0
          : Math.min(1, Math.max(0.02, (progressPct / 100) * (1 + ((idx % 3) - 1) * 0.12)));
    const done = Math.round(span * laneFactor);
    return {
      id: idx,
      segmentIndex: idx,
      startOffset,
      endOffset,
      currentOffset: startOffset + done,
      isCompleted: done >= span,
      progressPercentage: Number((laneFactor * 100).toFixed(1)),
    };
  });
}

function defaultPartitions(): PartitionInfo[] {
  return [
    {
      letter: 'C:',
      name: 'OS (C:)',
      total_bytes: Math.round(465 * GB),
      free_bytes: Math.round(29 * GB),
      used_bytes: Math.round(437 * GB),
      free_display: '29 GB free',
      used_display: '437 / 465 GB',
      usage_percentage: 94,
    },
    {
      letter: 'D:',
      name: 'Volume (D:)',
      total_bytes: Math.round(476 * GB),
      free_bytes: Math.round(142 * GB),
      used_bytes: Math.round(334 * GB),
      free_display: '142 GB free',
      used_display: '334 / 476 GB',
      usage_percentage: 70,
    },
  ];
}

function defaultSidebarCounts(): MockSidebarCountsOverride {
  return {
    all: 5,
    downloading: 5,
    completed: 0,
    paused: 0,
    queued: 0,
    queuesBadge: 1,
  };
}

function defaultSettings(): RheowSettings {
  return withSettingsDefaults({
    ...DEFAULT_SETTINGS,
    maxConnections: 8,
    defaultDownloadPath: 'C:\\Users\\USER\\Downloads\\Rheow',
    speedLimiterMode: 'per_download',
    globalSpeedLimitKb: null,
    enableSpeedLimiterOnStartup: false,
    autostartEnabled: true,
    startMinimized: false,
    closeToTray: true,
    notifyOnCompletion: true,
    preallocateDiskSpace: true,
    validateResumeHeaders: true,
    segmentationMode: 'dynamic',
    connectionTimeoutSeconds: 30,
    maxRetries: 10,
    categorySubfolders: { ...DEFAULT_CATEGORY_SUBFOLDERS },
  });
}

function defaultBrowserStatus(connected = true, bridgeRunning = true): BrowserIntegrationStatus {
  return {
    bridge: {
      running: bridgeRunning,
      host: '127.0.0.1',
      port: 41789,
      endpoint: 'http://127.0.0.1:41789',
      request_count: connected ? 14 : 0,
      extension_connected: connected,
      last_request: connected
        ? {
            method: 'GET',
            path: '/api/health',
            at: '2026-12-09T14:20:00Z',
          }
        : null,
    },
    extension_path: 'C:\\Users\\USER\\AppData\\Local\\com.rheow.app\\browser-extension',
    extension_setup_path: 'C:\\Users\\USER\\AppData\\Local\\com.rheow.app\\browser-extension',
    extension_version: '1.4.2',
  };
}

function defaultDetectedBrowser(): BrowserLaunchInfo {
  return {
    browser: 'Microsoft Edge',
    extensions_url: 'edge://extensions',
  };
}

const RELEASE_NOTES_150_BULLETS = [
  '• Faster dynamic segment handoff on HTTP/2 mirrors',
  '• Preserved resume checkpoints after expired 403 links',
  '• Dark Mode UI overhaul & accessible keyboard navigation',
].join('\n');

const RELEASE_NOTES_150_SECTIONS = [
  'Added',
  'Dark Mode visual overhaul aligned with Mintify Bites & Apple fluid motion',
  '',
  'Fixed',
  'Preserved resume checkpoints after temporary HTTP 403 link expiration',
  '',
  'Changed',
  'Adaptive dynamic segment splitting reduces tail latency across mirrors',
].join('\n');

function defaultUpdateState(): UpdateState {
  return {
    phase: 'upToDate',
    currentVersion: '1.4.0',
    info: null,
    progress: null,
    activeDownloads: 0,
    error: null,
    manual: false,
    settings: {
      ...DEFAULT_UPDATER_SETTINGS,
      autoCheck: true,
      lastCheckAt: '2026-12-09T14:00:00Z',
    },
    dismissed: false,
  };
}

function defaultQueues(mainRunning = false, mainConcurrency = 2): QueueRecord[] {
  return [
    {
      id: 'main',
      name: 'Main Queue',
      maxConcurrent: mainConcurrency,
      autoStart: false,
      downloadOrder: 'fifo',
      isRunning: mainRunning,
      createdAt: '2026-12-01T10:00:00Z',
    },
    {
      id: 'games',
      name: 'Games',
      maxConcurrent: 1,
      autoStart: false,
      downloadOrder: 'fifo',
      isRunning: false,
      createdAt: '2026-12-02T10:00:00Z',
    },
    {
      id: 'courses',
      name: 'Courses',
      maxConcurrent: 3,
      autoStart: true,
      downloadOrder: 'smallest',
      isRunning: false,
      createdAt: '2026-12-03T10:00:00Z',
    },
  ];
}

// --- Canonical Reusable Download Fixtures Matching FigCraft Exact Text ---

const DL_GO: DownloadItem = {
  id: 'dl-go',
  url: 'https://dl.google.com/go/go1.23.2.windows-amd64.zip',
  fileName: 'go1.23.2.windows-amd64.zip',
  category: 'Compressed',
  destinationPath: 'D:\\Downloads\\Compressed\\go1.23.2.windows-amd64.zip',
  totalSize: Math.round(78.13 * MB),
  downloadedSize: Math.round(1.28 * MB),
  progressPercentage: 2,
  speedBytesPerSecond: Math.round(420.9 * KB),
  eta: '03:06',
  status: 'downloading',
  openFolderOnFinish: true,
  createdAt: '2026-12-09T14:10:00Z',
  domain: 'dl.google.com',
  segmentCount: 8,
  supportsRange: true,
  queueId: 'main',
  segments: makeSegments(78.13 * MB, 2, 8),
};

const DL_FIREFOX: DownloadItem = {
  id: 'dl-firefox',
  url: 'https://ftp.mozilla.org/pub/firefox/releases/130.0/win64/en-US/Firefox%20Setup%20130.0.exe',
  fileName: 'Firefox Setup 130.0.exe',
  category: 'Programs',
  destinationPath: 'D:\\Downloads\\Programs\\Firefox Setup 130.0.exe',
  totalSize: Math.round(63.4 * MB),
  downloadedSize: Math.round(1.72 * MB),
  progressPercentage: 3,
  speedBytesPerSecond: Math.round(604.5 * KB),
  eta: '01:44',
  status: 'downloading',
  openFolderOnFinish: true,
  createdAt: '2026-12-09T14:11:00Z',
  domain: 'ftp.mozilla.org',
  segmentCount: 8,
  supportsRange: true,
  queueId: 'main',
  segments: makeLaneSegments(63.4 * MB, [100, 32, 0, 0, 0, 0, 0, 0]),
};

const DL_NODE: DownloadItem = {
  id: 'dl-node',
  url: 'https://nodejs.org/dist/v20.18.0/node-v20.18.0-x64.msi',
  fileName: 'node-v20.18.0-x64.msi',
  category: 'Programs',
  destinationPath: 'D:\\Downloads\\Programs\\node-v20.18.0-x64.msi',
  totalSize: Math.round(25.39 * MB),
  downloadedSize: Math.round(3.82 * MB),
  progressPercentage: 15,
  speedBytesPerSecond: Math.round(928.6 * KB),
  eta: '00:23',
  status: 'downloading',
  openFolderOnFinish: true,
  createdAt: '2026-12-09T14:12:00Z',
  domain: 'nodejs.org',
  segmentCount: 8,
  supportsRange: true,
  queueId: 'main',
  segments: makeSegments(25.39 * MB, 15, 8),
};

const DL_PYTHON_ACTIVE: DownloadItem = {
  id: 'dl-python-active',
  url: 'https://www.python.org/ftp/python/3.12.0/python-3.12.0-embed-amd64.zip',
  fileName: 'python-3.12.0-embed-amd64.zip',
  category: 'Compressed',
  destinationPath: 'D:\\Downloads\\Compressed\\python-3.12.0-embed-amd64.zip',
  totalSize: Math.round(10.52 * MB),
  downloadedSize: Math.round(943.1 * KB),
  progressPercentage: 9,
  speedBytesPerSecond: Math.round(336.5 * KB),
  eta: '00:29',
  status: 'downloading',
  openFolderOnFinish: true,
  createdAt: '2026-12-09T14:13:00Z',
  domain: 'www.python.org',
  segmentCount: 8,
  supportsRange: true,
  queueId: 'main',
  segments: makeSegments(10.52 * MB, 9, 8),
};

const DL_PYTHON_PAUSED: DownloadItem = {
  id: 'dl-python-paused',
  url: 'https://www.python.org/ftp/python/3.12.0/python-3.12.0-embed-amd64.zip',
  fileName: 'python-3.12.0-embed-amd64.zip',
  category: 'Compressed',
  destinationPath: 'D:\\Downloads\\Compressed\\python-3.12.0-embed-amd64.zip',
  totalSize: Math.round(96.0 * MB),
  downloadedSize: Math.round(48.2 * MB),
  progressPercentage: 50,
  speedBytesPerSecond: 0,
  eta: '—',
  status: 'paused',
  openFolderOnFinish: true,
  createdAt: '2026-12-09T14:09:00Z',
  domain: 'www.python.org',
  segmentCount: 8,
  supportsRange: true,
  queueId: 'main',
  segments: makeSegments(96.0 * MB, 50, 8),
};

const DL_SQLITE_ACTIVE: DownloadItem = {
  id: 'dl-sqlite-active',
  url: 'https://www.sqlite.org/2024/sqlite-tools-win-x64-3460100.zip',
  fileName: 'sqlite-tools-win-x64-3460100.zip',
  category: 'Compressed',
  destinationPath: 'D:\\Downloads\\Compressed\\sqlite-tools-win-x64-3460100.zip',
  totalSize: Math.round(4.8 * MB),
  downloadedSize: 0,
  progressPercentage: 0,
  speedBytesPerSecond: 0,
  eta: '—',
  status: 'downloading',
  openFolderOnFinish: true,
  createdAt: '2026-12-09T14:14:00Z',
  domain: 'www.sqlite.org',
  segmentCount: 8,
  supportsRange: true,
  queueId: 'main',
  segments: makeSegments(4.8 * MB, 0, 8),
};

const DL_SQLITE_QUEUED: DownloadItem = {
  ...DL_SQLITE_ACTIVE,
  id: 'dl-sqlite-queued',
  status: 'queued',
  eta: 'Queue #1',
};

const DL_RFC_COMPLETED: DownloadItem = {
  id: 'dl-rfc',
  url: 'https://www.rfc-editor.org/rfc/rfc9110.pdf',
  fileName: 'rfc-9110-http-semantics.pdf',
  category: 'Documents',
  destinationPath: 'D:\\Downloads\\Documents\\rfc-9110-http-semantics.pdf',
  totalSize: Math.round(4.8 * MB),
  downloadedSize: Math.round(4.8 * MB),
  progressPercentage: 100,
  speedBytesPerSecond: Math.round(12.1 * MB),
  eta: 'Done',
  status: 'completed',
  openFolderOnFinish: true,
  createdAt: '2026-12-09T14:05:00Z',
  domain: 'www.rfc-editor.org',
  segmentCount: 8,
  supportsRange: true,
  queueId: 'main',
  segments: makeSegments(4.8 * MB, 100, 8),
};

const DL_DAVINCI_FAILED: DownloadItem = {
  id: 'dl-davinci',
  url: 'https://cdn-eu.blackmagic.com/DaVinci_Resolve_19_Win.zip',
  fileName: 'davinci-resolve-studio-19.zip',
  category: 'Compressed',
  destinationPath: 'D:\\Downloads\\Compressed\\davinci-resolve-studio-19.zip',
  totalSize: Math.round(2.94 * GB),
  downloadedSize: Math.round(1.12 * GB),
  progressPercentage: 38,
  speedBytesPerSecond: 0,
  eta: 'HTTP 403',
  status: 'error',
  errorMessage: 'HTTP 403 Expired Link',
  referer: 'https://www.blackmagicdesign.com/support/family/davinci',
  openFolderOnFinish: true,
  createdAt: '2026-12-09T13:45:00Z',
  domain: 'cdn-eu.blackmagic.com',
  segmentCount: 8,
  supportsRange: true,
  queueId: 'main',
  segments: makeLaneSegments(2.94 * GB, [100, 100, 85, 20, 0, 0, 0, 0]),
};

const DL_WWDC_COMPLETED: DownloadItem = {
  id: 'dl-wwdc-completed',
  url: 'https://devstreaming-cdn.apple.com/videos/wwdc/2024/10146/4/hd.mp4',
  fileName: 'WWDC24-Fluid-Interfaces.mp4',
  category: 'Video',
  destinationPath: 'D:\\Downloads\\Video\\WWDC24-Fluid-Interfaces.mp4',
  totalSize: Math.round(842 * MB),
  downloadedSize: Math.round(842 * MB),
  progressPercentage: 100,
  speedBytesPerSecond: Math.round(31.4 * MB),
  eta: 'Done',
  status: 'completed',
  openFolderOnFinish: true,
  createdAt: '2026-12-09T13:30:00Z',
  domain: 'devstreaming-cdn.apple.com',
  segmentCount: 8,
  supportsRange: true,
  queueId: 'main',
  segments: makeSegments(842 * MB, 100, 8),
};

const DL_UBUNTU_ACTIVE: DownloadItem = {
  id: 'dl-ubuntu',
  url: 'https://releases.ubuntu.com/24.04/ubuntu-24.04.1-desktop-amd64.iso',
  fileName: 'ubuntu-24.04.1-desktop-amd64.iso',
  category: 'Programs',
  destinationPath: 'D:\\Downloads\\Programs\\ubuntu-24.04.1-desktop-amd64.iso',
  totalSize: Math.round(5.72 * GB),
  downloadedSize: Math.round(1.84 * GB),
  progressPercentage: 32,
  speedBytesPerSecond: Math.round(14.2 * MB),
  eta: '04:39',
  status: 'downloading',
  openFolderOnFinish: true,
  createdAt: '2026-12-09T14:00:00Z',
  domain: 'releases.ubuntu.com',
  segmentCount: 8,
  supportsRange: true,
  queueId: 'main',
  segments: makeSegments(5.72 * GB, 32, 8),
};

const DL_BLENDER_ACTIVE: DownloadItem = {
  id: 'dl-blender',
  url: 'https://download.blender.org/release/Blender4.2/blender-4.2.1-windows-x64.msi',
  fileName: 'blender-4.2.1-windows-x64.msi',
  category: 'Programs',
  destinationPath: 'D:\\Downloads\\Programs\\blender-4.2.1-windows-x64.msi',
  totalSize: Math.round(338 * MB),
  downloadedSize: Math.round(118 * MB),
  progressPercentage: 35,
  speedBytesPerSecond: Math.round(6.8 * MB),
  eta: '00:32',
  status: 'downloading',
  openFolderOnFinish: true,
  createdAt: '2026-12-09T14:01:00Z',
  domain: 'download.blender.org',
  segmentCount: 8,
  supportsRange: true,
  queueId: 'main',
  segments: makeSegments(338 * MB, 35, 8),
};

const DL_FFMPEG_QUEUED: DownloadItem = {
  id: 'dl-ffmpeg-queued',
  url: 'https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.7z',
  fileName: 'ffmpeg-release-essentials.7z',
  category: 'Compressed',
  destinationPath: 'D:\\Downloads\\Compressed\\ffmpeg-release-essentials.7z',
  totalSize: Math.round(28.4 * MB),
  downloadedSize: 0,
  progressPercentage: 0,
  speedBytesPerSecond: 0,
  eta: 'Queue #2',
  status: 'queued',
  openFolderOnFinish: true,
  createdAt: '2026-12-09T14:02:00Z',
  domain: 'www.gyan.dev',
  segmentCount: 8,
  supportsRange: true,
  queueId: 'main',
  segments: [],
};

const DL_WWDC_QUEUED: DownloadItem = {
  id: 'dl-wwdc-queued',
  url: 'https://devstreaming-cdn.apple.com/videos/wwdc/2024/10146/4/hd.mp4',
  fileName: 'WWDC24-Fluid-Interfaces.mp4',
  category: 'Video',
  destinationPath: 'D:\\Downloads\\Video\\WWDC24-Fluid-Interfaces.mp4',
  totalSize: Math.round(842 * MB),
  downloadedSize: 0,
  progressPercentage: 0,
  speedBytesPerSecond: 0,
  eta: 'Queue #3',
  status: 'queued',
  openFolderOnFinish: true,
  createdAt: '2026-12-09T14:03:00Z',
  domain: 'devstreaming-cdn.apple.com',
  segmentCount: 8,
  supportsRange: true,
  queueId: 'main',
  segments: [],
};

// Background list used behind most modal frames (06A–06J): Go, Firefox, Python Paused
const MODAL_BG_3_DOWNLOADS: DownloadItem[] = [DL_GO, DL_FIREFOX, DL_PYTHON_PAUSED];
// Background list used behind 06K–06V modal frames: Go, Firefox
const MODAL_BG_2_DOWNLOADS: DownloadItem[] = [DL_GO, DL_FIREFOX];

function defaultGrabber(): MockGrabberScenario {
  return {
    urlInput: 'https://releases.ubuntu.com/24.04/',
    maxDepth: 2,
    filter: 'all',
    activeFilters: ['Compressed', 'Programs'],
    items: [],
    selectedIds: [],
    progress: {
      running: false,
      pagesScanned: 0,
      filesFound: 0,
      currentUrl: '',
      done: false,
      error: null,
    },
    progressPercent: 0,
  };
}

const GRABBER_SCANNING_ITEMS: GrabbedSiteItem[] = [
  {
    id: 'grab-1',
    url: 'https://releases.ubuntu.com/24.04/ubuntu-24.04.1-desktop-amd64.iso',
    filename: 'ubuntu-24.04.1-desktop-amd64.iso',
    category: 'Programs',
    size: Math.round(5.724 * GB),
    mimeType: 'x-iso9660',
    depth: 1,
    sourcePage: '/24.04/ubuntu-24.04.1-desktop-amd64.iso',
  },
  {
    id: 'grab-2',
    url: 'https://releases.ubuntu.com/24.04/ubuntu-24.04.1-live-server-amd64.iso',
    filename: 'ubuntu-24.04.1-live-server-amd64.iso',
    category: 'Programs',
    size: Math.round(2.644 * GB),
    mimeType: 'x-iso9660',
    depth: 1,
    sourcePage: '/24.04/ubuntu-24.04.1-live-server-amd64.iso',
  },
  {
    id: 'grab-3',
    url: 'https://releases.ubuntu.com/24.04/SHA256SUMS.gpg',
    filename: 'SHA256SUMS.gpg',
    category: 'Documents',
    size: Math.round(1.2 * KB),
    mimeType: 'pgp-sig',
    depth: 1,
    sourcePage: '/24.04/SHA256SUMS.gpg',
  },
];

const GRABBER_RESULT_ITEMS: GrabbedSiteItem[] = [
  GRABBER_SCANNING_ITEMS[0],
  GRABBER_SCANNING_ITEMS[1],
  {
    id: 'grab-4',
    url: 'https://releases.ubuntu.com/24.04/netboot/amd64.tar.gz',
    filename: 'ubuntu-24.04-netboot-amd64.tar.gz',
    category: 'Compressed',
    size: Math.round(148 * MB),
    mimeType: 'application/gzip',
    depth: 2,
    sourcePage: '/24.04/netboot/amd64.tar.gz',
  },
  {
    id: 'grab-5',
    url: 'https://releases.ubuntu.com/24.04/RELEASE-NOTES.txt',
    filename: 'RELEASE-NOTES.txt',
    category: 'Documents',
    size: Math.round(14.6 * KB),
    mimeType: 'text/plain',
    depth: 1,
    sourcePage: '/24.04/RELEASE-NOTES.txt',
  },
];

const BATCH_4_URLS = [
  'https://releases.ubuntu.com/24.04/ubuntu-24.04.1-desktop-amd64.iso',
  'https://dl.google.com/go/go1.23.2.windows-amd64.zip',
  'https://www.python.org/ftp/python/3.12.0/python-3.12.0-embed-amd64.zip',
  'https://releases.ubuntu.com/24.04/SHA256SUMS.txt',
];

const BATCH_4_ITEMS: BatchDownloadItem[] = [
  {
    id: 'batch-1',
    url: BATCH_4_URLS[0],
    filename: 'ubuntu-24.04.1-desktop-amd64.iso',
    category: 'Programs',
    totalSize: Math.round(5.72 * GB),
    destinationPath: 'D:\\Downloads\\Rheow\\ubuntu-24.04.1-desktop-amd64.iso',
    selected: true,
    supportsRange: true,
  },
  {
    id: 'batch-2',
    url: BATCH_4_URLS[1],
    filename: 'go1.23.2.windows-amd64.zip',
    category: 'Compressed',
    totalSize: Math.round(78.13 * MB),
    destinationPath: 'D:\\Downloads\\Rheow\\go1.23.2.windows-amd64.zip',
    selected: true,
    supportsRange: true,
  },
  {
    id: 'batch-3',
    url: BATCH_4_URLS[2],
    filename: 'python-3.12.0-embed-amd64.zip',
    category: 'Compressed',
    totalSize: Math.round(10.52 * MB),
    destinationPath: 'D:\\Downloads\\Rheow\\python-3.12.0-embed-amd64.zip',
    selected: true,
    supportsRange: true,
  },
  {
    id: 'batch-4',
    url: BATCH_4_URLS[3],
    filename: 'SHA256SUMS.txt',
    category: 'Documents',
    totalSize: Math.round(2.1 * KB),
    destinationPath: 'D:\\Downloads\\Rheow\\SHA256SUMS.txt',
    selected: false,
    supportsRange: true,
  },
];

function createBaseScenario(
  slug: MockFrameSlug,
  name: string,
  overrides: Partial<MockScenario> = {}
): MockScenario {
  return {
    slug,
    name,
    viewport: { width: 1200, height: 750 },
    activeView: 'downloads',
    statusFilter: 'all',
    sidebarCollapsed: false,
    searchQuery: '',
    sortField: null,
    sortDirection: 'desc',
    selectedId: DL_FIREFOX.id,
    selectedIds: [],
    sidebarCountsOverride: defaultSidebarCounts(),
    openModal: null,
    contextMenu: null,
    timePickerOpen: null,
    toastMessage: null,
    showUpdateBanner: false,
    showUpdateNotice: false,
    settingsExpanded: { categorySubfolders: false, advancedEngine: false },
    settingsScrollAnchor: 'top',
    schedulerSavedIndicator: false,
    downloads: [DL_GO, DL_FIREFOX, DL_NODE, DL_PYTHON_ACTIVE, DL_SQLITE_ACTIVE],
    queues: defaultQueues(false, 2),
    activeQueueId: 'main',
    queueDetails: {
      isRunning: false,
      activeCount: 0,
      queuedCount: 0,
      maxConcurrent: 2,
    },
    scheduler: { ...DEFAULT_SCHEDULER_SETTINGS },
    grabber: defaultGrabber(),
    settings: defaultSettings(),
    updater: defaultUpdateState(),
    partitions: defaultPartitions(),
    browserStatus: defaultBrowserStatus(true, true),
    detectedBrowser: defaultDetectedBrowser(),
    ...overrides,
  };
}

function buildScenarioBySlug(slug: MockFrameSlug): MockScenario {
  switch (slug) {
    case 'rheow-dashboard-option-1-polished':
      return createBaseScenario(slug, 'Rheow — Dashboard (Option 1 · Polished)');

    case 'rheow-01a-multi-select':
      return createBaseScenario(slug, 'Rheow — 01A Multi-Select', {
        downloads: [
          DL_FIREFOX,
          DL_PYTHON_PAUSED,
          DL_NODE,
          DL_RFC_COMPLETED,
          DL_DAVINCI_FAILED,
        ],
        selectedId: DL_FIREFOX.id,
        selectedIds: [DL_FIREFOX.id, DL_PYTHON_PAUSED.id],
      });

    case 'rheow-01b-update-banner-context-menu':
      return createBaseScenario(slug, 'Rheow — 01B Update Banner & Context Menu', {
        downloads: [DL_FIREFOX, DL_DAVINCI_FAILED, DL_PYTHON_PAUSED, DL_RFC_COMPLETED],
        selectedId: DL_DAVINCI_FAILED.id,
        showUpdateBanner: true,
        contextMenu: { downloadId: DL_DAVINCI_FAILED.id, x: 957, y: 397 },
        updater: {
          ...defaultUpdateState(),
          phase: 'ready',
          info: {
            version: '1.5.0',
            notes: RELEASE_NOTES_150_BULLETS,
            publishedAt: '2026-12-05T10:00:00Z',
          },
          progress: {
            downloaded: Math.round(28.6 * MB),
            total: Math.round(28.6 * MB),
            percent: 100,
          },
          activeDownloads: 1,
        },
      });

    case 'rheow-01c-collapsed-sidebar':
      return createBaseScenario(slug, 'Rheow — 01C Collapsed Sidebar', {
        sidebarCollapsed: true,
        downloads: [DL_GO, DL_FIREFOX, DL_NODE, DL_WWDC_COMPLETED, DL_SQLITE_QUEUED],
        selectedId: DL_FIREFOX.id,
      });

    case 'rheow-01d-empty-downloads-view':
      return createBaseScenario(slug, 'Rheow — 01D Empty Downloads View', {
        downloads: [],
        selectedId: undefined,
      });

    case 'rheow-01e-empty-search-results':
      return createBaseScenario(slug, 'Rheow — 01E Empty Search Results', {
        searchQuery: 'ubuntu-25',
        selectedId: undefined,
      });

    case 'rheow-01f-feedback-update-notice-toast':
      return createBaseScenario(slug, 'Rheow — 01F Feedback, Update Notice & Toast', {
        downloads: [DL_GO, DL_FIREFOX, DL_PYTHON_PAUSED, DL_RFC_COMPLETED],
        selectedId: undefined,
        showUpdateBanner: true,
        showUpdateNotice: true,
        toastMessage: 'Download link copied to clipboard',
        updater: {
          ...defaultUpdateState(),
          phase: 'downloading',
          info: {
            version: '1.5.0',
            notes: '• Faster HTTP/2 segment handoff\n• Dark Mode UI & layout polish',
            publishedAt: '2026-12-05T10:00:00Z',
          },
          progress: {
            downloaded: Math.round(18.4 * MB),
            total: Math.round(28.6 * MB),
            percent: 64,
          },
          activeDownloads: 2,
        },
      });

    case 'rheow-01g-min-width-1000x600':
      return createBaseScenario(slug, 'Rheow — 01G Min-Width 1000×600', {
        viewport: { width: 1000, height: 600 },
        sidebarCollapsed: true,
        downloads: [DL_FIREFOX, DL_NODE, DL_PYTHON_PAUSED, DL_RFC_COMPLETED],
        selectedId: DL_FIREFOX.id,
      });

    case 'rheow-02a-queues-running':
      return createBaseScenario(slug, 'Rheow — 02A Queues Running', {
        activeView: 'queues',
        selectedId: undefined,
        activeQueueId: 'main',
        queues: defaultQueues(true, 2),
        queueDetails: {
          isRunning: true,
          activeCount: 2,
          queuedCount: 3,
          maxConcurrent: 2,
        },
        downloads: [
          DL_UBUNTU_ACTIVE,
          DL_BLENDER_ACTIVE,
          DL_SQLITE_QUEUED,
          DL_FFMPEG_QUEUED,
          DL_WWDC_QUEUED,
        ],
      });

    case 'rheow-02b-queues-idle':
      return createBaseScenario(slug, 'Rheow — 02B Queues Idle', {
        activeView: 'queues',
        selectedId: undefined,
        activeQueueId: 'main',
        queues: defaultQueues(false, 3),
        queueDetails: {
          isRunning: false,
          activeCount: 0,
          queuedCount: 3,
          maxConcurrent: 3,
        },
        downloads: [DL_SQLITE_QUEUED, DL_FFMPEG_QUEUED, DL_WWDC_QUEUED],
      });

    case 'rheow-02c-queues-empty':
      return createBaseScenario(slug, 'Rheow — 02C Queues Empty', {
        activeView: 'queues',
        selectedId: undefined,
        activeQueueId: 'main',
        queues: [defaultQueues(false, 3)[0]],
        queueDetails: {
          isRunning: false,
          activeCount: 0,
          queuedCount: 0,
          maxConcurrent: 3,
        },
        downloads: [],
      });

    case 'rheow-03a-scheduler-active':
      return createBaseScenario(slug, 'Rheow — 03A Scheduler Active', {
        activeView: 'scheduler',
        selectedId: undefined,
        schedulerSavedIndicator: true,
        queues: defaultQueues(true, 3),
        queueDetails: {
          isRunning: true,
          activeCount: 0,
          queuedCount: 2,
          maxConcurrent: 3,
        },
        scheduler: {
          enabled: true,
          startTime: '02:00',
          stopTime: '06:00',
          days: [],
          actionOnFinish: 'sleep',
          maxConcurrentQueue: 3,
          targetQueueId: 'main',
        },
        downloads: [DL_SQLITE_QUEUED, DL_FFMPEG_QUEUED],
      });

    case 'rheow-03b-scheduler-off':
      return createBaseScenario(slug, 'Rheow — 03B Scheduler Off', {
        activeView: 'scheduler',
        selectedId: undefined,
        schedulerSavedIndicator: false,
        queues: defaultQueues(false, 3),
        queueDetails: {
          isRunning: false,
          activeCount: 0,
          queuedCount: 2,
          maxConcurrent: 3,
        },
        scheduler: {
          enabled: false,
          startTime: '02:00',
          stopTime: '06:00',
          days: [],
          actionOnFinish: 'sleep',
          maxConcurrentQueue: 3,
          targetQueueId: 'main',
        },
        downloads: [DL_SQLITE_QUEUED, DL_FFMPEG_QUEUED],
      });

    case 'rheow-03c-scheduler-empty-queue':
      return createBaseScenario(slug, 'Rheow — 03C Scheduler Empty Queue', {
        activeView: 'scheduler',
        selectedId: undefined,
        schedulerSavedIndicator: true,
        queues: defaultQueues(false, 3),
        queueDetails: {
          isRunning: false,
          activeCount: 0,
          queuedCount: 0,
          maxConcurrent: 3,
        },
        scheduler: {
          enabled: true,
          startTime: '02:00',
          stopTime: '06:00',
          days: [],
          actionOnFinish: 'sleep',
          maxConcurrentQueue: 3,
          targetQueueId: 'main',
        },
        downloads: [],
      });

    case 'rheow-03d-scheduler-timepicker-popover':
      return createBaseScenario(slug, 'Rheow — 03D Scheduler TimePicker Popover', {
        activeView: 'scheduler',
        selectedId: undefined,
        timePickerOpen: 'start',
        queues: defaultQueues(true, 3),
        queueDetails: {
          isRunning: true,
          activeCount: 0,
          queuedCount: 2,
          maxConcurrent: 3,
        },
        scheduler: {
          enabled: true,
          startTime: '02:00',
          stopTime: '06:00',
          days: [],
          actionOnFinish: 'sleep',
          maxConcurrentQueue: 3,
          targetQueueId: 'main',
        },
        downloads: [DL_SQLITE_QUEUED, DL_FFMPEG_QUEUED],
      });

    case 'rheow-04a-site-grabber-ready':
      return createBaseScenario(slug, 'Rheow — 04A Site Grabber Ready', {
        activeView: 'grabber',
        selectedId: undefined,
        grabber: defaultGrabber(),
      });

    case 'rheow-04b-site-grabber-scanning':
      return createBaseScenario(slug, 'Rheow — 04B Site Grabber Scanning', {
        activeView: 'grabber',
        selectedId: undefined,
        grabber: {
          urlInput: 'https://releases.ubuntu.com/24.04/',
          maxDepth: 2,
          filter: 'all',
          activeFilters: ['Compressed', 'Programs'],
          items: GRABBER_SCANNING_ITEMS,
          selectedIds: ['grab-1', 'grab-2'],
          progress: {
            running: true,
            pagesScanned: 42,
            filesFound: 18,
            currentUrl: 'https://releases.ubuntu.com/24.04/',
            done: false,
            error: null,
          },
          progressPercent: 48,
        },
      });

    case 'rheow-04c-site-grabber-results':
      return createBaseScenario(slug, 'Rheow — 04C Site Grabber Results', {
        activeView: 'grabber',
        selectedId: undefined,
        grabber: {
          urlInput: 'https://releases.ubuntu.com/24.04/',
          maxDepth: 2,
          filter: 'all',
          activeFilters: ['Compressed', 'Programs'],
          items: GRABBER_RESULT_ITEMS,
          selectedIds: ['grab-1', 'grab-2', 'grab-4'],
          progress: {
            running: false,
            pagesScanned: 64,
            filesFound: 18,
            currentUrl: '',
            done: true,
            error: null,
          },
          progressPercent: 100,
        },
      });

    case 'rheow-05a-settings-default':
      return createBaseScenario(slug, 'Rheow — 05A Settings (Default)', {
        activeView: 'settings',
        selectedId: undefined,
        settingsScrollAnchor: 'top',
        settingsExpanded: { categorySubfolders: false, advancedEngine: false },
        settings: {
          ...defaultSettings(),
          speedLimiterMode: 'global',
          globalSpeedLimitKb: 2048,
          enableSpeedLimiterOnStartup: true,
          startMinimized: true,
        },
        browserStatus: defaultBrowserStatus(true, true),
      });

    case 'rheow-05b-settings-browser-offline-update-68':
      return createBaseScenario(
        slug,
        'Rheow — 05B Settings (Browser Offline & Update 68%)',
        {
          activeView: 'settings',
          selectedId: undefined,
          settingsScrollAnchor: 'browser',
          settingsExpanded: { categorySubfolders: false, advancedEngine: false },
          settings: {
            ...defaultSettings(),
            speedLimiterMode: 'global',
            globalSpeedLimitKb: 2048,
            enableSpeedLimiterOnStartup: true,
            startMinimized: true,
          },
          browserStatus: {
            ...defaultBrowserStatus(false, false),
            extension_path: '%LOCALAPPDATA%\\com.rheow.app\\browser-extension',
            extension_setup_path: '%LOCALAPPDATA%\\com.rheow.app\\browser-extension',
          },
          updater: {
            ...defaultUpdateState(),
            phase: 'downloading',
            currentVersion: '1.4.0',
            info: {
              version: '1.5.0',
              notes: RELEASE_NOTES_150_BULLETS,
              publishedAt: '2026-12-05T00:00:00Z',
            },
            progress: {
              downloaded: Math.round(19.4 * MB),
              total: Math.round(28.6 * MB),
              percent: 68,
            },
            activeDownloads: 0,
          },
        }
      );

    case 'rheow-05c-settings-disclosures-expanded':
      return createBaseScenario(
        slug,
        'Rheow — 05C Settings (Disclosures Expanded)',
        {
          activeView: 'settings',
          selectedId: undefined,
          settingsScrollAnchor: 'storage',
          settingsHiddenSections: ['desktop', 'browser'],
          settingsExpanded: { categorySubfolders: true, advancedEngine: true },
          settings: {
            ...defaultSettings(),
            speedLimiterMode: 'global',
            globalSpeedLimitKb: 2048,
            categorySubfolders: {
              ...DEFAULT_CATEGORY_SUBFOLDERS,
              Other: 'Other',
            },
          },
          updater: {
            ...defaultUpdateState(),
            phase: 'upToDate',
            currentVersion: '1.4.0',
          },
        }
      );

    case 'rheow-06a-add-url-modal':
      return createBaseScenario(slug, 'Rheow — 06A Add URL Modal', {
        downloads: MODAL_BG_3_DOWNLOADS,
        openModal: {
          kind: 'add-url',
          initialUrl: 'https://releases.ubuntu.com/24.04/ubuntu-24.04.1-desktop-amd64.iso',
          useAuth: true,
          username: 'build-runner',
          password: '••••••••••••',
        },
      });

    case 'rheow-06b-file-info-modal':
      return createBaseScenario(slug, 'Rheow — 06B File Info Modal', {
        downloads: MODAL_BG_3_DOWNLOADS,
        openModal: {
          kind: 'file-info',
          data: {
            url: 'https://devstreaming-cdn.apple.com/videos/wwdc/2024/10146/4/hd.mp4',
            filename: 'WWDC24-Fluid-Interfaces.mp4',
            totalSize: Math.round(842 * MB),
            destinationPath: 'D:\\Downloads\\Video\\WWDC24-Fluid-Interfaces.mp4',
          },
          categoryLabel: 'Video & Media',
          supportsRange: true,
          openFolderOnFinish: true,
        },
      });

    case 'rheow-06c-batch-add-modal':
      return createBaseScenario(slug, 'Rheow — 06C Batch Add Modal', {
        downloads: MODAL_BG_3_DOWNLOADS,
        openModal: {
          kind: 'batch-add',
          step: 'review',
          rawUrls: BATCH_4_URLS,
          saveFolder: 'D:\\Downloads\\Rheow',
          items: BATCH_4_ITEMS,
        },
      });

    case 'rheow-06d-speed-limiter-modal':
      return createBaseScenario(slug, 'Rheow — 06D Speed Limiter Modal', {
        downloads: MODAL_BG_3_DOWNLOADS,
        openModal: {
          kind: 'speed-limiter',
          downloadId: DL_FIREFOX.id,
          speedLimit: 500,
          unit: 'KBytes/sec',
          hasActiveLimit: true,
        },
      });

    case 'rheow-06e-browser-setup-wizard':
      return createBaseScenario(slug, 'Rheow — 06E Browser Setup Wizard', {
        downloads: MODAL_BG_3_DOWNLOADS,
        browserStatus: defaultBrowserStatus(true, true),
        openModal: {
          kind: 'browser-setup',
          step: 'connected-step1',
          browserName: 'Microsoft Edge',
          extensionsUrl: 'edge://extensions',
          extensionPath: 'C:\\Users\\USER\\AppData\\Local\\com.rheow.app\\browser-extension',
          extensionVersion: '1.4.2',
        },
      });

    case 'rheow-06f-refresh-expired-link':
      return createBaseScenario(slug, 'Rheow — 06F Refresh Expired Link', {
        downloads: MODAL_BG_2_DOWNLOADS,
        openModal: {
          kind: 'refresh-link',
          download: DL_DAVINCI_FAILED,
          state: 'listening',
          sourcePage: 'https://www.blackmagicdesign.com/support/family/davinci',
          freshUrl: '',
        },
      });

    case 'rheow-06g-link-expired-prompt':
      return createBaseScenario(slug, 'Rheow — 06G Link Expired Prompt', {
        downloads: MODAL_BG_3_DOWNLOADS,
        openModal: {
          kind: 'link-expired',
          download: DL_DAVINCI_FAILED,
          errorMessage:
            'Temporary link expired (HTTP 403). Refresh the download link to resume your 38% progress.',
        },
      });

    case 'rheow-06h-disk-full-modal':
      return createBaseScenario(slug, 'Rheow — 06H Disk Full Modal', {
        downloads: MODAL_BG_3_DOWNLOADS,
        freeDiskSpaceByDrive: { 'C:': Math.round(3.62 * GB) },
        openModal: {
          kind: 'disk-full',
          driveLabel: 'OS (C:)',
          payload: {
            id: DL_UBUNTU_ACTIVE.id,
            filename: 'ubuntu-24.04.1-desktop-amd64.iso',
            destinationPath: 'C:\\Users\\USER\\Downloads\\Programs',
            requiredBytes: Math.round(5.72 * GB),
            freeBytes: Math.round(3.62 * GB),
          },
        },
      });

    case 'rheow-06i-delete-confirmation-modal':
      return createBaseScenario(slug, 'Rheow — 06I Delete Confirmation Modal', {
        downloads: MODAL_BG_3_DOWNLOADS,
        openModal: {
          kind: 'delete-confirm',
          items: [DL_FIREFOX, DL_PYTHON_PAUSED],
          deleteFilesFromDisk: true,
          confirmBeforeDeleting: false,
        },
      });

    case 'rheow-06j-update-install-dialog':
      return createBaseScenario(slug, 'Rheow — 06J Update Install Dialog', {
        downloads: MODAL_BG_3_DOWNLOADS,
        updater: {
          ...defaultUpdateState(),
          phase: 'needsPause',
          info: {
            version: '1.5.0',
            notes: [
              '• Faster dynamic segment handoff on HTTP/2 mirrors',
              '• Preserved resume checkpoints after expired 403 links',
              '• Dark Mode UI & accessible keyboard navigation',
            ].join('\n'),
            publishedAt: '2026-12-05T10:00:00Z',
          },
          activeDownloads: 2,
        },
        openModal: {
          kind: 'update-install',
          version: '1.5.0',
          activeDownloads: 2,
          notes: [
            '• Faster dynamic segment handoff on HTTP/2 mirrors',
            '• Preserved resume checkpoints after expired 403 links',
            '• Dark Mode UI & accessible keyboard navigation',
          ].join('\n'),
        },
      });

    case 'rheow-06k-batch-add-step-1':
      return createBaseScenario(slug, 'Rheow — 06K Batch Add Step 1', {
        downloads: MODAL_BG_2_DOWNLOADS,
        openModal: {
          kind: 'batch-add',
          step: 'input',
          rawUrls: BATCH_4_URLS,
          saveFolder: 'D:\\Downloads\\Rheow',
          items: BATCH_4_ITEMS,
        },
      });

    case 'rheow-06l-add-url-error-state':
      return createBaseScenario(slug, 'Rheow — 06L Add URL Error State', {
        downloads: MODAL_BG_2_DOWNLOADS,
        openModal: {
          kind: 'add-url',
          initialUrl: 'not-a-valid-download-url',
          useAuth: false,
          error: 'Enter a valid HTTP, HTTPS, or FTP URL.',
        },
      });

    case 'rheow-06m-file-info-single-stream':
      return createBaseScenario(slug, 'Rheow — 06M File Info Single-Stream', {
        downloads: MODAL_BG_2_DOWNLOADS,
        openModal: {
          kind: 'file-info',
          data: {
            url: 'https://mirror.example.org/nightlies/latest.tar.gz',
            filename: 'nightly-snapshot-latest.tar.gz',
            totalSize: -1,
            destinationPath: 'D:\\Downloads\\Compressed\\nightly-snapshot-latest.tar.gz',
          },
          probing: true,
          supportsRange: false,
          sizeUnknown: true,
          openFolderOnFinish: false,
        },
      });

    case 'rheow-06n-browser-setup-step-1-waiting':
      return createBaseScenario(slug, 'Rheow — 06N Browser Setup Step 1 Waiting', {
        downloads: MODAL_BG_2_DOWNLOADS,
        browserStatus: defaultBrowserStatus(false, true),
        openModal: {
          kind: 'browser-setup',
          step: 'waiting',
          browserName: 'Edge',
          extensionsUrl: 'edge://extensions',
          extensionPath: 'C:\\Users\\USER\\AppData\\Local\\com.rheow.app\\browser-extension',
          extensionVersion: '1.4.2',
        },
      });

    case 'rheow-06o-browser-setup-complete':
      return createBaseScenario(slug, 'Rheow — 06O Browser Setup Complete', {
        downloads: MODAL_BG_2_DOWNLOADS,
        browserStatus: defaultBrowserStatus(true, true),
        openModal: {
          kind: 'browser-setup',
          step: 'complete',
          browserName: 'Microsoft Edge',
          extensionsUrl: 'edge://extensions',
          extensionPath: 'C:\\Users\\USER\\AppData\\Local\\com.rheow.app\\browser-extension',
          extensionVersion: '1.4.2',
        },
      });

    case 'rheow-06p-refresh-link-size-mismatch':
      return createBaseScenario(slug, 'Rheow — 06P Refresh Link Size Mismatch', {
        downloads: MODAL_BG_2_DOWNLOADS,
        openModal: {
          kind: 'refresh-link',
          download: DL_DAVINCI_FAILED,
          state: 'size-mismatch',
          sourcePage: 'https://www.blackmagicdesign.com/support/family/davinci',
          freshUrl: 'https://cdn-eu.blackmagic.com/DaVinci_Resolve_19.0.2_Win.zip',
          capturedFromBrowser: 'Edge',
          probedSize: Math.round(3.01 * GB),
          supportsRange: true,
        },
        probeResponses: {
          'https://cdn-eu.blackmagic.com/DaVinci_Resolve_19.0.2_Win.zip': {
            url: 'https://cdn-eu.blackmagic.com/DaVinci_Resolve_19.0.2_Win.zip',
            filename: 'DaVinci_Resolve_19.0.2_Win.zip',
            category: 'Compressed',
            total_size: Math.round(3.01 * GB),
            supports_range: true,
            etag: '"v19-0-2"',
            last_modified: 'Thu, 05 Dec 2026 10:00:00 GMT',
          },
        },
      });

    case 'rheow-06q-what-s-new-release-notes':
      return createBaseScenario(slug, 'Rheow — 06Q What’s New Release Notes', {
        downloads: MODAL_BG_2_DOWNLOADS,
        openModal: {
          kind: 'update-notes',
          version: '1.5.0',
          notes: RELEASE_NOTES_150_SECTIONS,
        },
      });

    case 'rheow-06r-pre-flight-disk-warning':
      return createBaseScenario(slug, 'Rheow — 06R Pre-flight Disk Warning', {
        downloads: MODAL_BG_2_DOWNLOADS,
        freeDiskSpaceByDrive: { 'C:': Math.round(3.62 * GB) },
        openModal: {
          kind: 'file-info',
          data: {
            url: 'https://releases.ubuntu.com/24.04/ubuntu-24.04.1-desktop-amd64.iso',
            filename: 'ubuntu-24.04.1-desktop-amd64.iso',
            totalSize: Math.round(5.72 * GB),
            destinationPath: 'C:\\Users\\USER\\Downloads\\Programs\\ubuntu-24.04.1-desktop-amd64.iso',
          },
          supportsRange: true,
          openFolderOnFinish: true,
          diskWarning: {
            requiredBytes: Math.round(5.72 * GB),
            freeBytes: Math.round(3.62 * GB),
            driveLabel: 'OS (C:)',
          },
        },
      });

    case 'rheow-06s-post-finish-shutdown-countdown':
      return createBaseScenario(slug, 'Rheow — 06S Post-Finish Shutdown Countdown', {
        downloads: MODAL_BG_2_DOWNLOADS,
        openModal: {
          kind: 'shutdown-countdown',
          action: 'shutdown',
          seconds: 48,
          queueName: 'Main Queue',
          completedCount: 2,
        },
      });

    case 'rheow-06t-new-queue-modal':
      return createBaseScenario(slug, 'Rheow — 06T New Queue Modal', {
        downloads: MODAL_BG_2_DOWNLOADS,
        openModal: {
          kind: 'new-queue',
          name: 'Courses & Lectures',
          maxConcurrent: 3,
          autoStart: true,
          downloadOrder: 'fifo',
        },
      });

    case 'rheow-06u-refresh-link-verified-match':
      return createBaseScenario(slug, 'Rheow — 06U Refresh Link Verified Match', {
        downloads: MODAL_BG_2_DOWNLOADS,
        openModal: {
          kind: 'refresh-link',
          download: DL_DAVINCI_FAILED,
          state: 'verified',
          sourcePage: 'https://www.blackmagicdesign.com/support/family/davinci',
          freshUrl: 'https://cdn-eu.blackmagic.com/DaVinci_Resolve_19_Win.zip?tok=f9a2',
          capturedFromBrowser: 'Edge',
          probedSize: Math.round(2.94 * GB),
          supportsRange: true,
        },
        probeResponses: {
          'https://cdn-eu.blackmagic.com/DaVinci_Resolve_19_Win.zip?tok=f9a2': {
            url: 'https://cdn-eu.blackmagic.com/DaVinci_Resolve_19_Win.zip?tok=f9a2',
            filename: 'davinci-resolve-studio-19.zip',
            category: 'Compressed',
            total_size: Math.round(2.94 * GB),
            supports_range: true,
            etag: '"v19-verified"',
            last_modified: 'Thu, 05 Dec 2026 10:00:00 GMT',
          },
        },
      });

    case 'rheow-06v-refresh-link-probe-error':
      return createBaseScenario(slug, 'Rheow — 06V Refresh Link Probe Error', {
        downloads: MODAL_BG_2_DOWNLOADS,
        openModal: {
          kind: 'refresh-link',
          download: DL_DAVINCI_FAILED,
          state: 'probe-error',
          sourcePage: 'https://www.blackmagicdesign.com/support/family/davinci',
          freshUrl: 'https://cdn-eu.blackmagic.com/DaVinci_Resolve_19.zip?expired=1',
          supportsRange: false,
          errorMessage: 'Server returned HTTP 403. Open source page or paste another URL.',
        },
        probeResponses: {
          'https://cdn-eu.blackmagic.com/DaVinci_Resolve_19.zip?expired=1': {
            error: 'Server returned HTTP 403. Open source page or paste another URL.',
          },
        },
      });

    case 'rheow-06w-properties-downloading':
    case 'rheow-06x-properties-lanes-cookie': {
      const totalBytes = Math.round(63.4 * MB);
      const laneBytes = Math.floor(totalBytes / 8);
      const lanePcts = [100, 32, 18, 12, 8, 0, 0, 0];
      const propsDownloading: DownloadItem = {
        ...DL_FIREFOX,
        eTag: '"a7f3-9c10e42b-11"',
        lastModified: 'Tue, 08 Dec 2026 14:22:00 GMT',
        createdAt: '2026-12-10T21:14:03',
        lastTryAt: '2026-12-10T21:18:42',
        pageUrl: 'https://www.mozilla.org/en-US/firefox/new/',
        referer: 'https://www.mozilla.org/',
        description: 'Official Windows x64 installer — workstation build',
        lastResult: 'HTTP 206 Partial Content · 5 of 8 streams active',
        segments: lanePcts.map((pct, i) => {
          const start = i * laneBytes;
          const end = i === 7 ? totalBytes - 1 : start + laneBytes - 1;
          const span = end - start + 1;
          const cur = pct >= 100 ? end : start + Math.round((span * pct) / 100);
          return {
            id: i + 1,
            segmentIndex: i,
            startOffset: start,
            endOffset: end,
            currentOffset: cur,
            isCompleted: pct >= 100,
            progressPercentage: pct,
          };
        }),
      };
      const isScrolled = slug === 'rheow-06x-properties-lanes-cookie';
      return createBaseScenario(
        slug,
        isScrolled
          ? 'Rheow — 06X Properties & Segments (Scrolled)'
          : 'Rheow — 06W Properties & Segments (Downloading)',
        {
          downloads: [propsDownloading, ...MODAL_BG_2_DOWNLOADS.slice(1)],
          openModal: {
            kind: 'properties',
            download: propsDownloading,
            scrollToBottom: isScrolled,
          },
        }
      );
    }

    case 'rheow-06y-properties-error': {
      const propsError: DownloadItem = {
        ...DL_DAVINCI_FAILED,
        eTag: '"bm-dr19-88c1a"',
        authUsername: 'studio_pro',
        speedLimitKb: 2048,
        pageUrl: 'https://www.blackmagicdesign.com/products/davinciresolve',
        referer: 'https://cdn-eu.blackmagic.com/',
        description: 'Studio 19 archive — backup before workstation upgrade',
        lastTryAt: '2026-12-10T21:05:19',
        lastResult: 'HTTP 403 Forbidden · Token rejected on lanes #3–#4 (38% saved)',
        errorMessage: 'HTTP 403 Expired Link across 4 segments — refresh URL to resume.',
      };
      return createBaseScenario(slug, 'Rheow — 06Y Properties & Segments (Error)', {
        downloads: [propsError, ...MODAL_BG_2_DOWNLOADS.filter((d) => d.id !== DL_DAVINCI_FAILED.id)],
        openModal: {
          kind: 'properties',
          download: propsError,
        },
      });
    }

    case 'rheow-06z-properties-completed': {
      const propsCompleted: DownloadItem = {
        ...DL_GO,
        status: 'completed',
        downloadedSize: DL_GO.totalSize,
        progressPercentage: 100,
        speedBytesPerSecond: 0,
        eta: 'Done',
        createdAt: '2026-12-10T21:11:04',
        completedAt: '2026-12-10T21:11:19',
        lastTryAt: '2026-12-10T21:11:04',
        lastResult: 'Transfer complete · All 8 segments verified on disk',
        eTag: '"8b4c-go1232-win"',
        lastModified: 'Thu, 01 Oct 2026 18:05:00 GMT',
        segments: makeSegments(78.13 * MB, 100, 8),
      };
      return createBaseScenario(slug, 'Rheow — 06Z Properties & Segments (Completed)', {
        downloads: [propsCompleted, ...MODAL_BG_2_DOWNLOADS],
        openModal: {
          kind: 'properties',
          download: propsCompleted,
        },
      });
    }
  }
}

const SLUG_SET: ReadonlySet<string> = new Set<string>(MOCK_FRAME_SLUGS);

export function isMockFrameSlug(value: string | null | undefined): value is MockFrameSlug {
  return Boolean(value && SLUG_SET.has(value));
}

/**
 * Resolves the active `?__mock=<frame-slug>` fixture scenario when running in
 * browser dev or Playwright verification. Returns `null` when no valid mock
 * query parameter is present.
 */
export function getMockScenario(slugOverride?: string | null): MockScenario | null {
  let candidate = slugOverride ?? null;
  if (!candidate && typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    candidate = params.get('__mock');
  }
  if (!isMockFrameSlug(candidate)) return null;
  return buildScenarioBySlug(candidate);
}

// ============================================================================
// In-Memory Stateful Mock Runtime (handles all 57 commands + 18 events outside Tauri)
// ============================================================================

type EventListenerFn<T = unknown> = (payload: T) => void;

interface MockRuntimeState {
  initializedForSlug: string | null;
  scenario: MockScenario;
  downloads: DownloadRecord[];
  queues: QueueRecord[];
  queueDetails: QueueDetails;
  settings: RheowSettings;
  scheduler: SchedulerSettings;
  updater: UpdateState;
  partitions: PartitionInfo[];
  browserStatus: BrowserIntegrationStatus;
  detectedBrowser: BrowserLaunchInfo | null;
  clipboardText: string;
  listeners: Map<string, Set<EventListenerFn>>;
}

function itemToRecord(item: DownloadItem): DownloadRecord {
  return {
    id: item.id,
    url: item.url,
    filename: item.fileName,
    category: item.category,
    destination_path: item.destinationPath,
    total_size: item.totalSize,
    downloaded_size: item.downloadedSize,
    speed: item.speedBytesPerSecond,
    eta_seconds: 0,
    status: item.status,
    etag: item.eTag ?? null,
    last_modified: item.lastModified ?? null,
    open_folder_on_finish: item.openFolderOnFinish,
    created_at: item.createdAt,
    completed_at: item.status === 'completed' ? item.createdAt : null,
    cookie: item.cookie ?? null,
    referer: item.referer ?? null,
    speed_limit_kb: item.speedLimitKb ?? null,
    segment_count: item.segmentCount ?? 8,
    supports_range: item.supportsRange !== false,
    queue_id: item.queueId || 'main',
    segments: item.segments.map((s) => ({
      id: s.id,
      segment_index: s.segmentIndex,
      start_offset: s.startOffset,
      end_offset: s.endOffset,
      current_offset: s.currentOffset,
      is_completed: s.isCompleted,
      progress_percentage: s.progressPercentage,
    })),
  };
}

let runtime: MockRuntimeState | null = null;

function ensureRuntime(): MockRuntimeState {
  const activeScenario =
    getMockScenario() ?? buildScenarioBySlug('rheow-dashboard-option-1-polished');

  if (runtime && runtime.initializedForSlug === activeScenario.slug) {
    return runtime;
  }

  runtime = {
    initializedForSlug: activeScenario.slug,
    scenario: activeScenario,
    downloads: activeScenario.downloads.map(itemToRecord),
    queues: activeScenario.queues.map((q) => ({ ...q })),
    queueDetails: { ...activeScenario.queueDetails },
    settings: withSettingsDefaults(activeScenario.settings),
    scheduler: { ...activeScenario.scheduler, days: [...activeScenario.scheduler.days] },
    updater: {
      ...activeScenario.updater,
      settings: { ...activeScenario.updater.settings },
    },
    partitions: activeScenario.partitions.map((p) => ({ ...p })),
    browserStatus: {
      ...activeScenario.browserStatus,
      bridge: { ...activeScenario.browserStatus.bridge },
    },
    detectedBrowser: activeScenario.detectedBrowser ? { ...activeScenario.detectedBrowser } : null,
    clipboardText: 'https://releases.ubuntu.com/24.04/ubuntu-24.04.1-desktop-amd64.iso',
    listeners: new Map(),
  };

  return runtime;
}

export function resetMockRuntime(slugOverride?: MockFrameSlug): void {
  runtime = null;
  if (slugOverride) {
    const s = buildScenarioBySlug(slugOverride);
    runtime = {
      initializedForSlug: s.slug,
      scenario: s,
      downloads: s.downloads.map(itemToRecord),
      queues: s.queues.map((q) => ({ ...q })),
      queueDetails: { ...s.queueDetails },
      settings: withSettingsDefaults(s.settings),
      scheduler: { ...s.scheduler, days: [...s.scheduler.days] },
      updater: { ...s.updater, settings: { ...s.updater.settings } },
      partitions: s.partitions.map((p) => ({ ...p })),
      browserStatus: { ...s.browserStatus, bridge: { ...s.browserStatus.bridge } },
      detectedBrowser: s.detectedBrowser ? { ...s.detectedBrowser } : null,
      clipboardText: 'https://releases.ubuntu.com/24.04/ubuntu-24.04.1-desktop-amd64.iso',
      listeners: new Map(),
    };
  }
}

export function emitMockEvent<T>(event: string, payload: T): void {
  const state = ensureRuntime();
  const bucket = state.listeners.get(event);
  if (!bucket) return;
  bucket.forEach((fn) => {
    fn(payload);
  });
}

export function mockListen<T>(event: string, handler: (payload: T) => void): () => void {
  const state = ensureRuntime();
  let bucket = state.listeners.get(event);
  if (!bucket) {
    bucket = new Set();
    state.listeners.set(event, bucket);
  }
  const wrapped: EventListenerFn = (payload) => handler(payload as T);
  bucket.add(wrapped);
  return () => {
    bucket?.delete(wrapped);
  };
}

function guessCategoryFromFilename(filename: string): string {
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  if (['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz', 'iso', 'tgz'].includes(ext)) {
    return 'Compressed';
  }
  if (['exe', 'msi', 'dmg', 'pkg', 'deb', 'rpm', 'apk'].includes(ext)) return 'Programs';
  if (['mp4', 'mkv', 'avi', 'mov', 'webm', 'flv', 'wmv'].includes(ext)) return 'Video';
  if (['pdf', 'docx', 'doc', 'xlsx', 'xls', 'pptx', 'txt', 'epub'].includes(ext)) {
    return 'Documents';
  }
  if (['mp3', 'flac', 'wav', 'aac', 'ogg', 'm4a'].includes(ext)) return 'Music';
  return 'Other';
}

export async function mockInvoke<T>(
  command: string,
  args: Record<string, unknown> = {}
): Promise<T> {
  const state = ensureRuntime();

  switch (command) {
    case 'get_partitions':
      return state.partitions.map((p) => ({ ...p })) as T;

    case 'get_free_disk_space': {
      const path = String(args.path ?? 'C:\\');
      const driveMatch = path.match(/^([a-zA-Z]:)/);
      const letter = driveMatch ? driveMatch[1].toUpperCase() : 'C:';
      const custom = state.scenario.freeDiskSpaceByDrive?.[letter];
      if (custom !== undefined) return custom as T;
      const partition = state.partitions.find((p) => p.letter.toUpperCase() === letter);
      return (partition?.free_bytes ?? Math.round(142 * GB)) as T;
    }

    case 'probe_download': {
      const params = args as unknown as ProbeDownloadParams;
      // Accept optional Basic Auth credentials cleanly in mock mode
      void params.username;
      void params.password;
      const canned = state.scenario.probeResponses?.[params.url];
      if (canned) {
        if ('error' in canned) {
          throw new Error(canned.error);
        }
        return { ...canned } as T;
      }
      const filename = (() => {
        try {
          const parsed = new URL(params.url);
          const seg = parsed.pathname.split('/').filter(Boolean).pop();
          return seg ? decodeURIComponent(seg) : 'download.bin';
        } catch {
          return 'download.bin';
        }
      })();
      const result: ProbeResult = {
        url: params.url,
        filename,
        category: guessCategoryFromFilename(filename),
        total_size: Math.round(128 * MB),
        supports_range: true,
        etag: '"mock-etag-1"',
        last_modified: 'Thu, 05 Dec 2026 10:00:00 GMT',
      };
      return result as T;
    }

    case 'get_default_destination': {
      const category = String(args.category ?? 'Other');
      const filename = String(args.filename ?? 'file.bin');
      const basePath =
        (args.basePath as string | null | undefined) ?? state.settings.defaultDownloadPath;
      const subfolders =
        (args.categorySubfolders as Record<string, string> | null | undefined) ??
        state.settings.categorySubfolders;
      return resolveCategoryPathPreview(basePath || 'D:\\Downloads', category, filename, subfolders) as T;
    }

    case 'load_settings': {
      const loaded: LoadedSettings = {
        settings: withSettingsDefaults(state.settings),
        stored: true,
      };
      return loaded as T;
    }

    case 'save_settings': {
      const prevMax = state.settings.maxConnections;
      const next = withSettingsDefaults(args.settings as RheowSettings);
      state.settings = next;
      if (next.maxConnections !== prevMax) {
        const target = Math.min(32, Math.max(1, next.maxConnections));
        state.downloads = state.downloads.map((d) => {
          if (d.status !== 'downloading' || !d.supports_range || d.total_size <= 0) {
            return d;
          }
          const pct = d.total_size > 0 ? Math.round((d.downloaded_size / d.total_size) * 100) : 0;
          const rescaledSegments = makeSegments(d.total_size, pct, target).map((s) => ({
            id: s.id,
            segment_index: s.segmentIndex,
            start_offset: s.startOffset,
            end_offset: s.endOffset,
            current_offset: s.currentOffset,
            is_completed: s.isCompleted,
            progress_percentage: s.progressPercentage,
          }));
          const updated: DownloadRecord = {
            ...d,
            segment_count: target,
            segments: rescaledSegments,
          };
          emitMockEvent('download-status-changed', {
            id: d.id,
            status: 'downloading',
            segment_count: target,
          });
          emitMockEvent('download-progress', {
            id: d.id,
            total_size: d.total_size,
            downloaded_size: d.downloaded_size,
            progress_percentage: pct,
            speed_bytes_per_second: d.speed,
            eta: '01:44',
            status: 'downloading',
            segments: rescaledSegments,
            supports_range: d.supports_range,
            segment_count: target,
          });
          return updated;
        });
      }
      return undefined as T;
    }

    case 'get_browser_integration_status':
      return {
        ...state.browserStatus,
        bridge: { ...state.browserStatus.bridge },
      } as T;

    case 'prepare_browser_extension':
    case 'open_extension_folder': {
      const info: ExtensionSetupInfo = {
        path:
          state.browserStatus.extension_setup_path ??
          'C:\\Users\\USER\\AppData\\Local\\com.rheow.app\\browser-extension',
        version: state.browserStatus.extension_version ?? '1.4.2',
        copied: false,
      };
      return info as T;
    }

    case 'open_browser_for_extension': {
      const info = state.detectedBrowser ?? defaultDetectedBrowser();
      return { ...info } as T;
    }

    case 'detect_browser_for_extension':
      return (state.detectedBrowser ? { ...state.detectedBrowser } : null) as T;

    case 'copy_text_to_clipboard':
      state.clipboardText = String(args.text ?? '');
      return undefined as T;

    case 'read_clipboard_text':
      return state.clipboardText as T;

    case 'add_and_start_download': {
      const p = args as unknown as AddDownloadParams;
      void p.username;
      void p.password;
      const id = `mock-dl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const rec: DownloadRecord = {
        id,
        url: p.url,
        filename: p.filename,
        category: normalizeDownloadCategory(String(p.category)),
        destination_path: p.destinationPath,
        total_size: p.totalSize,
        downloaded_size: 0,
        speed: 0,
        eta_seconds: 0,
        status: p.downloadLater ? 'queued' : 'downloading',
        etag: p.etag ?? null,
        last_modified: p.lastModified ?? null,
        open_folder_on_finish: p.openFolderOnFinish,
        created_at: new Date().toISOString(),
        completed_at: null,
        cookie: p.cookie ?? null,
        referer: p.referer ?? null,
        speed_limit_kb: p.speedLimitKb ?? null,
        segment_count: p.segmentCount,
        supports_range: p.supportsRange !== false,
        queue_id: p.queueId || 'main',
        segments: [],
      };
      state.downloads = [rec, ...state.downloads];
      emitMockEvent('download-status-changed', { id, status: rec.status });
      return id as T;
    }

    case 'check_resume_support': {
      const id = String(args.id ?? '');
      const rec = state.downloads.find((d) => d.id === id);
      const supported = rec ? rec.supports_range : true;
      emitMockEvent('download-resume-checked', { id, supports_range: supported });
      return supported as T;
    }

    case 'resume_download': {
      const id = String(args.id ?? '');
      state.downloads = state.downloads.map((d) =>
        d.id === id ? { ...d, status: 'downloading' } : d
      );
      emitMockEvent('download-status-changed', { id, status: 'downloading' });
      return undefined as T;
    }

    case 'resume_downloads': {
      const ids = (args.ids as string[]) ?? [];
      const set = new Set(ids);
      state.downloads = state.downloads.map((d) =>
        set.has(d.id) ? { ...d, status: 'downloading' } : d
      );
      ids.forEach((id) => emitMockEvent('download-status-changed', { id, status: 'downloading' }));
      return undefined as T;
    }

    case 'pause_download': {
      const id = String(args.id ?? '');
      state.downloads = state.downloads.map((d) =>
        d.id === id ? { ...d, status: 'paused', speed: 0 } : d
      );
      emitMockEvent('download-status-changed', { id, status: 'paused' });
      return undefined as T;
    }

    case 'cancel_download': {
      const id = String(args.id ?? '');
      state.downloads = state.downloads.map((d) =>
        d.id === id ? { ...d, status: 'cancelled', speed: 0 } : d
      );
      emitMockEvent('download-status-changed', { id, status: 'cancelled' });
      return undefined as T;
    }

    case 'delete_download': {
      const id = String(args.id ?? '');
      state.downloads = state.downloads.filter((d) => d.id !== id);
      emitMockEvent('download-status-changed', { id, status: 'deleted' });
      return undefined as T;
    }

    case 'redownload': {
      const id = String(args.id ?? '');
      state.downloads = state.downloads.map((d) =>
        d.id === id
          ? { ...d, status: 'downloading', downloaded_size: 0, speed: 0, segments: [] }
          : d
      );
      emitMockEvent('download-status-changed', {
        id,
        status: 'downloading',
        downloaded_bytes: 0,
        progress: 0,
        speed: 0,
        eta: 'Queued',
      });
      return undefined as T;
    }

    case 'set_download_speed_limit': {
      const id = String(args.id ?? '');
      const limit = (args.speedLimitKb as number | null | undefined) ?? null;
      state.downloads = state.downloads.map((d) =>
        d.id === id ? { ...d, speed_limit_kb: limit } : d
      );
      emitMockEvent('download-speed-limit-changed', { id, speed_limit_kb: limit });
      return undefined as T;
    }

    case 'pause_all_downloads': {
      state.downloads = state.downloads.map((d) =>
        d.status === 'downloading' ? { ...d, status: 'paused', speed: 0 } : d
      );
      return undefined as T;
    }

    case 'resume_all_downloads': {
      state.downloads = state.downloads.map((d) =>
        d.status === 'paused' || d.status === 'cancelled' ? { ...d, status: 'queued' } : d
      );
      return undefined as T;
    }

    case 'start_queue': {
      const queueId = (args.queueId as string | null | undefined) || 'main';
      state.queues = state.queues.map((q) => (q.id === queueId ? { ...q, isRunning: true } : q));
      state.queueDetails = { ...state.queueDetails, isRunning: true };
      emitMockEvent('queue-status-changed', { queueId, isRunning: true });
      emitMockEvent('queues-updated', {});
      return undefined as T;
    }

    case 'pause_queue': {
      const queueId = (args.queueId as string | null | undefined) || 'main';
      state.queues = state.queues.map((q) => (q.id === queueId ? { ...q, isRunning: false } : q));
      state.queueDetails = {
        ...state.queueDetails,
        isRunning: state.queues.some((q) => q.isRunning),
      };
      emitMockEvent('queue-status-changed', { queueId, isRunning: false });
      emitMockEvent('queues-updated', {});
      return undefined as T;
    }

    case 'stop_all_queues': {
      state.queues = state.queues.map((q) => ({ ...q, isRunning: false }));
      state.queueDetails = { ...state.queueDetails, isRunning: false };
      emitMockEvent('queues-updated', {});
      return undefined as T;
    }

    case 'get_queues':
      return state.queues.map((q) => ({ ...q })) as T;

    case 'create_queue': {
      const p = args as unknown as CreateQueueParams;
      const created: QueueRecord = {
        id: `queue-${Date.now()}`,
        name: p.name.trim() || 'New Queue',
        maxConcurrent: Math.min(10, Math.max(1, p.maxConcurrent)),
        autoStart: p.autoStart,
        downloadOrder: p.downloadOrder,
        isRunning: false,
        createdAt: new Date().toISOString(),
      };
      state.queues = [...state.queues, created];
      emitMockEvent('queues-updated', {});
      return created as T;
    }

    case 'update_queue': {
      const p = args as unknown as UpdateQueueParams;
      let updated: QueueRecord | undefined;
      state.queues = state.queues.map((q) => {
        if (q.id !== p.id) return q;
        updated = {
          ...q,
          name: p.name ?? q.name,
          maxConcurrent: p.maxConcurrent ?? q.maxConcurrent,
          autoStart: p.autoStart ?? q.autoStart,
          downloadOrder: p.downloadOrder ?? q.downloadOrder,
        };
        return updated;
      });
      if (!updated) throw new Error('Queue not found');
      if (p.id === 'main' && p.maxConcurrent != null) {
        state.queueDetails = { ...state.queueDetails, maxConcurrent: p.maxConcurrent };
      }
      emitMockEvent('queues-updated', {});
      return updated as T;
    }

    case 'delete_queue': {
      const id = String(args.id ?? '');
      if (id === 'main') throw new Error('Cannot delete Main Queue');
      state.queues = state.queues.filter((q) => q.id !== id);
      state.downloads = state.downloads.map((d) =>
        d.queue_id === id ? { ...d, queue_id: 'main' } : d
      );
      emitMockEvent('queues-updated', {});
      return undefined as T;
    }

    case 'move_downloads_to_queue': {
      const ids = new Set((args.ids as string[]) ?? []);
      const queueId = String(args.queueId ?? 'main');
      state.downloads = state.downloads.map((d) =>
        ids.has(d.id) ? { ...d, queue_id: queueId } : d
      );
      emitMockEvent('queues-updated', {});
      return undefined as T;
    }

    case 'get_queue_status':
      return state.queueDetails.isRunning as T;

    case 'get_queue_details':
      return {
        ...state.queueDetails,
        activeCount: state.downloads.filter((d) => d.status === 'downloading').length,
        queuedCount: state.downloads.filter((d) => d.status === 'queued').length,
      } as T;

    case 'set_queue_max_concurrent': {
      const count = Math.min(10, Math.max(1, Number(args.count ?? 2)));
      const queueId = (args.queueId as string | null | undefined) || 'main';
      state.queues = state.queues.map((q) =>
        q.id === queueId ? { ...q, maxConcurrent: count } : q
      );
      if (queueId === 'main') {
        state.queueDetails = { ...state.queueDetails, maxConcurrent: count };
        state.scheduler = { ...state.scheduler, maxConcurrentQueue: count };
      }
      emitMockEvent('queue-status-changed', { queueId, maxConcurrent: count });
      emitMockEvent('queues-updated', {});
      return undefined as T;
    }

    case 'get_scheduler_settings':
      return { ...state.scheduler, days: [...state.scheduler.days] } as T;

    case 'save_scheduler_settings': {
      const next = args.settings as SchedulerSettings;
      state.scheduler = { ...next, days: [...next.days] };
      state.queueDetails = {
        ...state.queueDetails,
        maxConcurrent: next.maxConcurrentQueue,
      };
      emitMockEvent('scheduler-settings-changed', state.scheduler);
      return undefined as T;
    }

    case 'get_all_downloads':
      return state.downloads.map((d) => ({ ...d })) as T;

    case 'pick_destination_folder':
      return (state.settings.defaultDownloadPath || 'D:\\Downloads') as T;

    case 'open_file':
    case 'open_folder':
    case 'open_app_data_folder':
    case 'open_browser_url':
      return undefined as T;

    case 'start_site_grab': {
      const url = String(args.url ?? 'https://releases.ubuntu.com/24.04/');
      emitMockEvent('site-grabber-progress', {
        running: true,
        pagesScanned: 1,
        filesFound: GRABBER_RESULT_ITEMS.length,
        currentUrl: url,
        done: false,
        error: null,
      });
      GRABBER_RESULT_ITEMS.forEach((item) => emitMockEvent('site-grabber-item', item));
      emitMockEvent('site-grabber-progress', {
        running: false,
        pagesScanned: 12,
        filesFound: GRABBER_RESULT_ITEMS.length,
        currentUrl: '',
        done: true,
        error: null,
      });
      return undefined as T;
    }

    case 'stop_site_grab':
      emitMockEvent('site-grabber-progress', {
        running: false,
        pagesScanned: 0,
        filesFound: 0,
        currentUrl: '',
        done: true,
        error: null,
      });
      return undefined as T;

    case 'cancel_scheduled_action':
      emitMockEvent('scheduler-post-finish-countdown-cancelled', {});
      return undefined as T;

    case 'execute_scheduled_action_now':
      return undefined as T;

    case 'update_download_url': {
      const p = args as unknown as UpdateDownloadUrlParams;
      state.downloads = state.downloads.map((d) =>
        d.id === p.id
          ? {
              ...d,
              url: p.url,
              cookie: p.cookie ?? d.cookie,
              referer: p.referer ?? d.referer,
              etag: p.etag ?? d.etag,
              last_modified: p.lastModified ?? d.last_modified,
              status: p.autoResume === false ? 'paused' : 'downloading',
            }
          : d
      );
      emitMockEvent('download-status-changed', {
        id: p.id,
        status: p.autoResume === false ? 'paused' : 'downloading',
        url: p.url,
      });
      return undefined as T;
    }

    case 'update_download_description': {
      const id = String(args.id ?? '');
      const desc = typeof args.description === 'string' && args.description.trim() ? args.description.trim() : null;
      state.downloads = state.downloads.map((d) =>
        d.id === id ? { ...d, description: desc } : d
      );
      return undefined as T;
    }

    case 'get_update_state':
      return {
        ...state.updater,
        settings: { ...state.updater.settings },
      } as T;

    case 'check_for_update': {
      const manual = Boolean(args.manual);
      state.updater = {
        ...state.updater,
        manual,
        settings: {
          ...state.updater.settings,
          lastCheckAt: new Date().toISOString(),
        },
      };
      emitMockEvent('rheow-update-status', state.updater);
      return { ...state.updater } as T;
    }

    case 'download_update': {
      state.updater = {
        ...state.updater,
        phase: 'ready',
        progress: {
          downloaded: Math.round(28.6 * MB),
          total: Math.round(28.6 * MB),
          percent: 100,
        },
      };
      emitMockEvent('rheow-update-status', state.updater);
      return { ...state.updater } as T;
    }

    case 'install_update': {
      const pauseAll = Boolean(args.pauseAll);
      const active = state.downloads.filter((d) => d.status === 'downloading').length;
      state.updater = {
        ...state.updater,
        activeDownloads: active,
        phase: active > 0 && !pauseAll ? 'needsPause' : 'installing',
      };
      emitMockEvent('rheow-update-status', state.updater);
      return { ...state.updater } as T;
    }

    case 'get_updater_settings':
      return { ...state.updater.settings } as T;

    case 'save_updater_settings': {
      const next = args.settings as UpdaterSettings;
      state.updater = {
        ...state.updater,
        settings: { ...next },
      };
      emitMockEvent('rheow-update-status', state.updater);
      return { ...state.updater.settings } as T;
    }

    case 'dismiss_update': {
      const version = String(args.version ?? '');
      state.updater = {
        ...state.updater,
        dismissed: true,
        settings: { ...state.updater.settings, dismissedVersion: version },
      };
      emitMockEvent('rheow-update-status', state.updater);
      return undefined as T;
    }

    case 'acknowledge_update_notes': {
      state.updater = {
        ...state.updater,
        settings: {
          ...state.updater.settings,
          pendingNotes: null,
          pendingNotesVersion: null,
        },
      };
      emitMockEvent('rheow-update-status', state.updater);
      return undefined as T;
    }

    case 'get_latest_release_notes':
      return RELEASE_NOTES_150_SECTIONS as T;

    default: {
      // Defensive fallback so any unknown command fails loudly in dev
      throw new Error(`[mock-bridge] Unknown Tauri command: ${command} (${extractDomainFromUrl('')})`);
    }
  }
}
