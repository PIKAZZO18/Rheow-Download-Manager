import { useState, useEffect, useMemo, useRef } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { downloadDir } from '@tauri-apps/api/path';
import { Check } from 'lucide-react';
import { Header } from './components/Header';
import { Sidebar, type ActiveView, type StatusViewFilter } from './components/Sidebar';
import { HeroActiveCard } from './components/HeroActiveCard';
import {
  FilterToolbar,
  type ToolbarSortDirection,
  type ToolbarSortField,
} from './components/FilterToolbar';
import { DownloadTable } from './components/DownloadTable';
import { DownloadFileInfoModal } from './components/DownloadFileInfoModal';
import { AddUrlModal } from './components/AddUrlModal';
import { BatchAddModal, type BatchItem } from './components/BatchAddModal';
import { SpeedLimiterModal, type SpeedLimiterSettings } from './components/SpeedLimiterModal';
import { SettingsView } from './components/SettingsView';
import { BrowserSetupModal } from './components/BrowserSetupModal';
import { DeleteConfirmationModal } from './components/DeleteConfirmationModal';
import { RefreshLinkModal } from './components/RefreshLinkModal';
import { LinkExpiredPromptModal } from './components/LinkExpiredPromptModal';
import { DiskFullModal, type DiskFullItem } from './components/DiskFullModal';
import { QueuesView } from './components/QueuesView';
import { NewQueueModal } from './components/NewQueueModal';
import { SchedulerView } from './components/SchedulerView';
import { SiteGrabberView } from './components/SiteGrabberView';
import { ShutdownCountdownModal } from './components/ShutdownCountdownModal';
import { UpdateBanner } from './components/UpdateBanner';
import { UpdateInstallDialog } from './components/UpdateInstallDialog';
import { UpdateNotice } from './components/UpdateNotice';
import { UpdateNotesDialog } from './components/UpdateNotesDialog';
import { FALLBACK_RELEASE_NOTES } from './utils/releaseNotes';
import { APPLE_GENTLE, APPLE_SNAPPY } from './utils/motion';
import {
  type RheowSettings,
  type SchedulerSettings,
  type QueueDetails,
  type QueueRecord,
  type SchedulerActionOnFinish,
  DEFAULT_SETTINGS,
  DEFAULT_SCHEDULER_SETTINGS,
  withSettingsDefaults,
} from './types/settings';
import type { UpdateState, UpdateProgress, UpdaterSettings } from './types/updater';
import type {
  DownloadItem,
  DownloadCategory,
  DownloadStatus,
  GrabbedSiteItem,
  SiteGrabberProgress,
} from './types/download';

function readLocalSettings(): RheowSettings {
  const saved = localStorage.getItem('rheow_app_settings');
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      if (parsed.defaultDownloadPath?.toLowerCase() === 'c:\\downloads') {
        parsed.defaultDownloadPath = '';
      }
      return withSettingsDefaults(parsed);
    } catch {}
  }
  return withSettingsDefaults();
}

export function App() {
  const [downloads, setDownloads] = useState<DownloadItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | undefined>();
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [activeView, setActiveView] = useState<ActiveView>('downloads');
  const [statusFilter, setStatusFilter] = useState<StatusViewFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<ToolbarSortField | null>(null);
  const [sortDirection, setSortDirection] = useState<ToolbarSortDirection>('desc');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(
    () => localStorage.getItem('rheow_sidebar_collapsed') === '1'
  );

  // Queues state
  const [queues, setQueues] = useState<QueueRecord[]>([
    {
      id: 'main',
      name: 'Main Queue',
      maxConcurrent: 2,
      autoStart: false,
      downloadOrder: 'fifo',
      isRunning: false,
      createdAt: '',
    },
  ]);
  const [activeQueueId, setActiveQueueId] = useState<string>('main');
  const [isNewQueueOpen, setIsNewQueueOpen] = useState(false);

  // Site Grabber state
  const [grabberItems, setGrabberItems] = useState<GrabbedSiteItem[]>([]);
  const [grabberSelectedIds, setGrabberSelectedIds] = useState<Set<string>>(() => new Set());
  const [grabberProgress, setGrabberProgress] = useState<SiteGrabberProgress>({
    running: false,
    pagesScanned: 0,
    filesFound: 0,
    currentUrl: '',
    done: false,
    error: null,
  });

  // Download File Info Modal
  const [isDownloadFileInfoOpen, setIsDownloadFileInfoOpen] = useState(false);
  const [downloadFileInfoData, setDownloadFileInfoData] = useState<{
    url?: string;
    filename?: string;
    cookie?: string;
    referer?: string;
    totalSize?: number;
    destinationPath?: string;
  } | null>(null);

  // Add URL & Batch Add Modals
  const [isAddUrlOpen, setIsAddUrlOpen] = useState(false);
  const [isQueueAddMode, setIsQueueAddMode] = useState(false);
  const [isBatchAddOpen, setIsBatchAddOpen] = useState(false);
  const [batchInitialUrls, setBatchInitialUrls] = useState<string[]>([]);

  // Refresh Download Address, Link Expired Prompt, Disk Full, Shutdown Countdown
  const [refreshModalItem, setRefreshModalItem] = useState<DownloadItem | null>(null);
  const [incomingBrowserForRefresh, setIncomingBrowserForRefresh] = useState<{
    url: string;
    filename?: string;
    cookie?: string;
    referer?: string;
  } | null>(null);
  const [expiredPromptItem, setExpiredPromptItem] = useState<DownloadItem | null>(null);
  const [expiredPromptError, setExpiredPromptError] = useState<string | undefined>();
  const [diskFullItem, setDiskFullItem] = useState<DiskFullItem | null>(null);
  const [shutdownCountdown, setShutdownCountdown] = useState<{
    action: SchedulerActionOnFinish;
    seconds: number;
  } | null>(null);

  const refreshModalItemRef = useRef<DownloadItem | null>(null);
  refreshModalItemRef.current = refreshModalItem;

  const downloadsRef = useRef<DownloadItem[]>(downloads);
  downloadsRef.current = downloads;

  const [isSpeedLimiterOpen, setIsSpeedLimiterOpen] = useState(false);
  const [speedLimiterTarget, setSpeedLimiterTarget] = useState<DownloadItem | null>(null);
  const [speedLimiterSettings, setSpeedLimiterSettings] = useState<SpeedLimiterSettings>(() => {
    const saved = localStorage.getItem('rheow_speed_limiter');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {}
    }
    return {
      speedLimit: 500,
      unit: 'KBytes/sec',
      alwaysOnStartup: true,
      enabled: false,
    };
  });

  const [isBrowserSetupOpen, setIsBrowserSetupOpen] = useState(false);
  const [settings, setSettings] = useState<RheowSettings>(readLocalSettings);
  const [updateState, setUpdateState] = useState<UpdateState | null>(null);
  const [isUpdateDialogOpen, setIsUpdateDialogOpen] = useState(false);
  const [areNotesAcknowledged, setAreNotesAcknowledged] = useState(false);

  const [schedulerSettings, setSchedulerSettings] = useState<SchedulerSettings>(
    DEFAULT_SCHEDULER_SETTINGS
  );
  const [queueDetails, setQueueDetails] = useState<QueueDetails>({
    isRunning: false,
    activeCount: 0,
    queuedCount: 0,
    maxConcurrent: 2,
  });

  const [isAllPaused, setIsAllPaused] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [deleteModalState, setDeleteModalState] = useState<{
    item?: DownloadItem;
    items?: DownloadItem[];
    initialDeleteFile: boolean;
  } | null>(null);

  const refreshQueues = async () => {
    try {
      const list = await invoke<QueueRecord[]>('get_queues');
      if (list && list.length > 0) {
        setQueues(list);
        setActiveQueueId((curr) => (list.some((q) => q.id === curr) ? curr : list[0].id));
      }
    } catch (e) {
      console.warn('Failed to fetch queues:', e);
    }
  };

  useEffect(() => {
    const loadBackendSettings = async () => {
      try {
        const loaded = await invoke<{ settings: RheowSettings; stored: boolean }>('load_settings');
        let effectivePath = loaded.settings.defaultDownloadPath?.trim() || '';

        if (!effectivePath || effectivePath.toLowerCase() === 'c:\\downloads') {
          try {
            const osDir = await downloadDir();
            if (osDir) effectivePath = osDir;
          } catch {}
        }

        const effectiveSettings = withSettingsDefaults({
          ...loaded.settings,
          defaultDownloadPath: effectivePath,
        });

        setSettings(effectiveSettings);
        localStorage.setItem('rheow_app_settings', JSON.stringify(effectiveSettings));

        if (
          !loaded.stored ||
          loaded.settings.defaultDownloadPath?.toLowerCase() === 'c:\\downloads'
        ) {
          await invoke('save_settings', { settings: effectiveSettings });
        }
      } catch (e) {
        console.warn('Settings load error:', e);
      }
    };

    const loadSchedulerAndQueue = async () => {
      try {
        const sched = await invoke<SchedulerSettings>('get_scheduler_settings');
        if (sched) setSchedulerSettings(sched);
        const qDetails = await invoke<QueueDetails>('get_queue_details');
        if (qDetails) {
          setQueueDetails((prev) => ({
            ...prev,
            isRunning: qDetails.isRunning,
            maxConcurrent: qDetails.maxConcurrent,
          }));
        }
      } catch (e) {
        console.warn('Scheduler / Queue load error:', e);
      }
    };

    void loadBackendSettings();
    void loadSchedulerAndQueue();
    void refreshQueues();
  }, []);

  useEffect(() => {
    if (localStorage.getItem('rheow_browser_setup_done') === '1') return;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const status = await invoke<{ bridge?: { extension_connected?: boolean } }>(
          'get_browser_integration_status'
        );
        if (cancelled) return;
        if (status.bridge?.extension_connected) {
          localStorage.setItem('rheow_browser_setup_done', '1');
          return;
        }
      } catch {}

      if (!cancelled) setIsBrowserSetupOpen(true);
    }, 900);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  const closeBrowserSetup = () => {
    localStorage.setItem('rheow_browser_setup_done', '1');
    setIsBrowserSetupOpen(false);
  };

  useEffect(() => {
    void loadDownloads();
  }, []);

  const loadDownloads = async () => {
    try {
      const records = await invoke<any[]>('get_all_downloads');
      if (records) {
        const items: DownloadItem[] = records.map((r) => {
          let domain = 'unknown';
          try {
            domain = new URL(r.url).hostname;
          } catch {}

          const pct = r.total_size > 0 ? (r.downloaded_size / r.total_size) * 100 : 0;

          return {
            id: r.id,
            url: r.url,
            fileName: r.filename,
            category: r.category as DownloadCategory,
            destinationPath: r.destination_path,
            totalSize: r.total_size,
            downloadedSize: r.downloaded_size,
            progressPercentage: pct,
            speedBytesPerSecond: r.speed,
            eta:
              r.eta_seconds > 0
                ? formatEta(r.eta_seconds)
                : r.status === 'completed'
                ? 'Finished'
                : r.status === 'paused'
                ? 'Paused'
                : r.status === 'queued'
                ? 'Queued'
                : r.status === 'cancelled'
                ? 'Cancelled'
                : r.status === 'error'
                ? 'Failed'
                : '--:--:--',
            status: r.status as DownloadStatus,
            eTag: r.etag,
            openFolderOnFinish: r.open_folder_on_finish,
            createdAt: r.created_at,
            domain,
            speedLimitKb: r.speed_limit_kb ?? undefined,
            supportsRange: r.supports_range !== undefined ? Boolean(r.supports_range) : true,
            queueId: r.queue_id || 'main',
            segments: [],
          };
        });
        setDownloads(items);
      }
    } catch (e) {
      console.warn('SQLite initial load error:', e);
    }
  };

  useEffect(() => {
    const unlistenProgressPromise = listen<any>('download-progress', (event) => {
      const payload = event.payload;
      setDownloads((prev) =>
        prev.map((item) => {
          if (item.id === payload.id) {
            return {
              ...item,
              totalSize: payload.total_size > 0 ? payload.total_size : item.totalSize,
              downloadedSize: payload.downloaded_size,
              progressPercentage: payload.progress_percentage,
              speedBytesPerSecond: payload.speed_bytes_per_second,
              eta: payload.eta,
              status: payload.status as DownloadStatus,
              supportsRange:
                payload.supports_range !== undefined ? payload.supports_range : item.supportsRange,
              segments: payload.segments || [],
            };
          }
          return item;
        })
      );
    });

    const unlistenStatusChangedPromise = listen<any>('download-status-changed', (event) => {
      const { id, status, error, url, supports_range } = event.payload;
      if (status === 'deleted') {
        setDownloads((prev) => prev.filter((item) => item.id !== id));
        setSelectedId((curr) => (curr === id ? undefined : curr));
        return;
      }

      setDownloads((prev) =>
        prev.map((item) => {
          if (item.id === id) {
            const isDone = status === 'completed';
            const isPausedStatus = status === 'paused';
            const isCancelledStatus = status === 'cancelled';
            const isQueuedStatus = status === 'queued';
            const isErrorStatus = status === 'error';

            return {
              ...item,
              url: url || item.url,
              status: status as DownloadStatus,
              supportsRange: supports_range !== undefined ? supports_range : item.supportsRange,
              speedBytesPerSecond:
                isDone ||
                isPausedStatus ||
                isCancelledStatus ||
                isQueuedStatus ||
                isErrorStatus
                  ? 0
                  : item.speedBytesPerSecond,
              progressPercentage: isDone ? 100 : item.progressPercentage,
              eta: isDone
                ? 'Finished'
                : isPausedStatus
                ? 'Paused'
                : isCancelledStatus
                ? 'Cancelled'
                : isQueuedStatus
                ? 'Queued'
                : isErrorStatus
                ? 'Failed'
                : item.eta,
            };
          }
          return item;
        })
      );

      if (status === 'error') {
        const failedItem = downloadsRef.current.find((d) => d.id === id);
        if (failedItem) {
          setExpiredPromptItem(failedItem);
          setExpiredPromptError(
            error || 'Server rejected the download request (the session link may have expired).'
          );
        }
      }
    });

    const unlistenBrowserAddPromise = listen<any>('browser-add-download', (event) => {
      if (refreshModalItemRef.current) {
        setIncomingBrowserForRefresh(event.payload);
        return;
      }
      setDownloadFileInfoData(event.payload);
      setIsDownloadFileInfoOpen(true);
    });

    const unlistenBrowserBatchPromise = listen<{ urls: string[]; referer?: string }>(
      'browser-add-batch',
      (event) => {
        if (event.payload?.urls && event.payload.urls.length > 0) {
          setBatchInitialUrls(event.payload.urls);
          setIsBatchAddOpen(true);
        }
      }
    );

    const unlistenTriggerRefreshPromise = listen<string>('trigger-refresh-link', (event) => {
      const target = downloadsRef.current.find((d) => d.id === event.payload);
      if (target) {
        setRefreshModalItem(target);
        setExpiredPromptItem(null);
      }
    });

    const unlistenSpeedLimitChangedPromise = listen<{
      id: string;
      speed_limit_kb: number | null;
    }>('download-speed-limit-changed', (event) => {
      const { id, speed_limit_kb } = event.payload;
      setDownloads((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, speedLimitKb: speed_limit_kb ?? undefined } : item
        )
      );
    });

    const unlistenResumeCheckedPromise = listen<{ id: string; supports_range: boolean }>(
      'download-resume-checked',
      (event) => {
        const { id, supports_range } = event.payload;
        setDownloads((prev) =>
          prev.map((item) =>
            item.id === id ? { ...item, supportsRange: supports_range } : item
          )
        );
      }
    );

    const unlistenSchedulerPromise = listen<{
      type: string;
      time: string;
      message: string;
    }>('scheduler-event', (event) => {
      if (event.payload?.message) setToastMessage(event.payload.message);
      if (event.payload?.type === 'started') {
        setQueueDetails((prev) => ({ ...prev, isRunning: true }));
      } else if (
        event.payload?.type === 'stopped' ||
        event.payload?.type === 'all_completed'
      ) {
        setQueueDetails((prev) => ({ ...prev, isRunning: false }));
      }
      void refreshQueues();
    });

    const unlistenQueueStatusPromise = listen<{
      isRunning?: boolean;
      maxConcurrent?: number;
    }>('queue-status-changed', (event) => {
      setQueueDetails((prev) => ({
        ...prev,
        ...(event.payload.isRunning !== undefined
          ? { isRunning: event.payload.isRunning }
          : {}),
        ...(event.payload.maxConcurrent !== undefined
          ? { maxConcurrent: event.payload.maxConcurrent }
          : {}),
      }));
      void refreshQueues();
    });

    const unlistenQueuesUpdatedPromise = listen('queues-updated', () => {
      void refreshQueues();
    });

    const unlistenSchedulerSettingsPromise = listen<SchedulerSettings>(
      'scheduler-settings-changed',
      (event) => {
        if (event.payload) setSchedulerSettings(event.payload);
      }
    );

    const unlistenDiskFullPromise = listen<DiskFullItem>('download-disk-full', (event) => {
      setDiskFullItem(event.payload);
    });

    const unlistenGrabberItemPromise = listen<GrabbedSiteItem>('site-grabber-item', (event) => {
      const item = event.payload;
      setGrabberItems((prev) => {
        if (prev.some((existing) => existing.url === item.url)) return prev;
        return [...prev, item];
      });
    });

    const unlistenGrabberProgressPromise = listen<SiteGrabberProgress>(
      'site-grabber-progress',
      (event) => {
        setGrabberProgress(event.payload);
      }
    );

    const unlistenShutdownCountdownPromise = listen<{
      action: SchedulerActionOnFinish;
      seconds: number;
    }>('scheduler-post-finish-countdown', (event) => {
      setShutdownCountdown({
        action: event.payload.action || 'shutdown',
        seconds: event.payload.seconds || 60,
      });
    });

    const unlistenShutdownCancelledPromise = listen(
      'scheduler-post-finish-countdown-cancelled',
      () => {
        setShutdownCountdown(null);
      }
    );

    if (import.meta.env.DEV) {
      (window as any).triggerDownloadFileInfo = (demoData?: any) => {
        setDownloadFileInfoData(
          demoData || {
            url: 'https://releases.ubuntu.com/noble/ubuntu-24.04-desktop-amd64.iso',
            filename: 'ubuntu-24.04-desktop-amd64.iso',
            totalSize: 6_292_307_968,
          }
        );
        setIsDownloadFileInfoOpen(true);
      };
      (window as any).triggerBatchAdd = (urls?: string[]) => {
        setBatchInitialUrls(
          urls || ['https://example.com/file1.zip', 'https://example.com/file2.zip']
        );
        setIsBatchAddOpen(true);
      };
      (window as any).triggerRefreshLink = (demoItemOrId?: any) => {
        if (typeof demoItemOrId === 'string') {
          const found = downloadsRef.current.find((d) => d.id === demoItemOrId);
          if (found) setRefreshModalItem(found);
        } else if (demoItemOrId && typeof demoItemOrId === 'object') {
          setRefreshModalItem(demoItemOrId);
        } else if (downloadsRef.current.length > 0) {
          setRefreshModalItem(downloadsRef.current[0]);
        }
      };
      (window as any).triggerDiskFullModal = (demoData?: Partial<DiskFullItem>) => {
        setDiskFullItem({
          id: demoData?.id || 'demo-disk-full-1',
          filename: demoData?.filename || 'ubuntu-24.04-desktop-amd64.iso',
          destinationPath: demoData?.destinationPath || 'D:\\Downloads\\Programs\\ubuntu.iso',
          freeBytes: demoData?.freeBytes ?? 2_147_483_648,
          requiredBytes: demoData?.requiredBytes ?? 12_884_901_888,
        });
      };
      (window as any).triggerShutdownCountdown = (
        action: SchedulerActionOnFinish = 'shutdown',
        seconds = 60
      ) => {
        setShutdownCountdown({ action, seconds });
      };
    }

    return () => {
      void unlistenProgressPromise.then((fn) => fn());
      void unlistenStatusChangedPromise.then((fn) => fn());
      void unlistenBrowserAddPromise.then((fn) => fn());
      void unlistenBrowserBatchPromise.then((fn) => fn());
      void unlistenTriggerRefreshPromise.then((fn) => fn());
      void unlistenSpeedLimitChangedPromise.then((fn) => fn());
      void unlistenResumeCheckedPromise.then((fn) => fn());
      void unlistenSchedulerPromise.then((fn) => fn());
      void unlistenQueueStatusPromise.then((fn) => fn());
      void unlistenQueuesUpdatedPromise.then((fn) => fn());
      void unlistenSchedulerSettingsPromise.then((fn) => fn());
      void unlistenDiskFullPromise.then((fn) => fn());
      void unlistenGrabberItemPromise.then((fn) => fn());
      void unlistenGrabberProgressPromise.then((fn) => fn());
      void unlistenShutdownCountdownPromise.then((fn) => fn());
      void unlistenShutdownCancelledPromise.then((fn) => fn());
    };
  }, []);

  const statusCounts = useMemo(() => {
    const counts = {
      all: downloads.length,
      downloading: 0,
      completed: 0,
      paused: 0,
      queued: 0,
    };
    downloads.forEach((d) => {
      if (d.status === 'downloading') counts.downloading++;
      else if (d.status === 'completed') counts.completed++;
      else if (d.status === 'paused') counts.paused++;
      else if (d.status === 'queued') counts.queued++;
    });
    return counts;
  }, [downloads]);

  const queueCount = useMemo(
    () => downloads.filter((d) => d.status === 'queued').length,
    [downloads]
  );

  const filteredDownloads = useMemo(() => {
    return downloads.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (
          !item.fileName.toLowerCase().includes(q) &&
          !item.url.toLowerCase().includes(q) &&
          !item.domain.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [downloads, statusFilter, searchQuery]);

  useEffect(() => {
    setSelectedIds(new Set());
  }, [activeView, statusFilter, searchQuery, activeQueueId]);

  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      const alive = new Set(downloads.map((d) => d.id));
      const next = new Set<string>();
      prev.forEach((id) => {
        if (alive.has(id)) next.add(id);
      });
      return next.size === prev.size ? prev : next;
    });
  }, [downloads]);

  const selectedDownloads = useMemo(
    () => downloads.filter((d) => selectedIds.has(d.id)),
    [downloads, selectedIds]
  );

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleToggleSelectAll = (visibleList: DownloadItem[] = filteredDownloads) => {
    const visibleIds = visibleList.map((d) => d.id);
    setSelectedIds((prev) => {
      const allSelected = visibleIds.length > 0 && visibleIds.every((id) => prev.has(id));
      const next = new Set(prev);
      visibleIds.forEach((id) => (allSelected ? next.delete(id) : next.add(id)));
      return next;
    });
  };

  const activeSelectedItem = downloads.find((d) => d.id === selectedId);
  const isHeroOpen = Boolean(selectedId && activeSelectedItem && activeView === 'downloads');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (
          isAddUrlOpen ||
          isBrowserSetupOpen ||
          isSpeedLimiterOpen ||
          isDownloadFileInfoOpen ||
          isNewQueueOpen ||
          Boolean(shutdownCountdown)
        ) {
          return;
        }
        if (selectedIds.size > 0) {
          setSelectedIds(new Set());
          return;
        }
        if (selectedId) setSelectedId(undefined);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    selectedId,
    selectedIds,
    isAddUrlOpen,
    isBrowserSetupOpen,
    isSpeedLimiterOpen,
    isDownloadFileInfoOpen,
    isNewQueueOpen,
    shutdownCountdown,
  ]);

  const handleStartDownload = async (params: {
    url: string;
    filename: string;
    category: DownloadCategory;
    destinationPath: string;
    totalSize: number;
    segmentCount: number;
    openFolderOnFinish: boolean;
    cookie?: string;
    referer?: string;
    etag?: string;
    lastModified?: string;
    speedLimitKb?: number;
    downloadLater?: boolean;
    supportsRange?: boolean;
    queueId?: string;
  }) => {
    try {
      let domain = 'unknown';
      try {
        domain = new URL(params.url).hostname;
      } catch {}

      const qid = params.queueId || 'main';
      const tempId = await invoke<string>('add_and_start_download', {
        url: params.url,
        filename: params.filename,
        category: params.category,
        destinationPath: params.destinationPath,
        totalSize: params.totalSize,
        segmentCount: params.segmentCount,
        openFolderOnFinish: params.openFolderOnFinish,
        cookie: params.cookie || null,
        referer: params.referer || null,
        etag: params.etag || null,
        lastModified: params.lastModified || null,
        speedLimitKb: params.speedLimitKb || null,
        downloadLater: params.downloadLater || false,
        supportsRange: params.supportsRange !== false,
        queueId: qid,
      });

      const newItem: DownloadItem = {
        id: tempId,
        url: params.url,
        fileName: params.filename,
        category: params.category,
        destinationPath: params.destinationPath,
        totalSize: params.totalSize,
        downloadedSize: 0,
        progressPercentage: 0,
        speedBytesPerSecond: 0,
        eta: params.downloadLater ? 'Queued' : '--:--:--',
        status: params.downloadLater ? 'queued' : 'downloading',
        openFolderOnFinish: params.openFolderOnFinish,
        createdAt: new Date().toISOString(),
        domain,
        speedLimitKb: params.speedLimitKb,
        supportsRange: params.supportsRange !== false,
        queueId: qid,
        segments: [],
      };

      setDownloads((prev) => [newItem, ...prev]);
      if (!params.downloadLater) setSelectedId(tempId);
      setToastMessage(
        params.downloadLater
          ? `'${params.filename}' added to queue`
          : `Download '${params.filename}' started`
      );
    } catch (err) {
      setToastMessage(`Failed to add download: ${err}`);
    }
  };

  const handleConfirmBatch = async (
    items: BatchItem[],
    startImmediately: boolean,
    queueId: string
  ) => {
    for (const item of items) {
      try {
        await invoke('add_and_start_download', {
          url: item.url,
          filename: item.filename,
          category: item.category,
          destinationPath: item.destinationPath,
          totalSize: item.totalSize,
          segmentCount: settings.maxConnections,
          openFolderOnFinish: settings.openFolderOnFinishDefault,
          cookie: null,
          referer: null,
          etag: item.etag || null,
          lastModified: item.lastModified || null,
          speedLimitKb: null,
          downloadLater: !startImmediately,
          supportsRange: item.supportsRange !== false,
          queueId,
        });
      } catch (err) {
        console.error('Failed to add batch item:', item.filename, err);
      }
    }
    await loadDownloads();
    setToastMessage(`Added ${items.length} batch downloads`);
  };

  const handleMoveToQueue = async (ids: string[], queueId: string) => {
    try {
      await invoke('move_downloads_to_queue', { ids, queueId });
      const idSet = new Set(ids);
      setDownloads((prev) =>
        prev.map((d) => (idSet.has(d.id) ? { ...d, queueId } : d))
      );
      setSelectedIds(new Set());
      const qName = queues.find((q) => q.id === queueId)?.name || 'queue';
      setToastMessage(`Moved ${ids.length} item${ids.length === 1 ? '' : 's'} to ${qName}`);
    } catch (err) {
      console.error('Failed to move downloads:', err);
    }
  };

  const handleCheckResumeSupport = async (id: string) => {
    try {
      const isSupported = await invoke<boolean>('check_resume_support', { id });
      setDownloads((prev) =>
        prev.map((item) => (item.id === id ? { ...item, supportsRange: isSupported } : item))
      );
    } catch {}
  };

  const handlePauseToggle = async (id: string) => {
    const item = downloads.find((d) => d.id === id);
    if (!item) return;

    if (item.status === 'downloading') {
      await invoke('pause_download', { id }).catch(console.error);
      setDownloads((prev) =>
        prev.map((d) =>
          d.id === id ? { ...d, status: 'paused', speedBytesPerSecond: 0, eta: 'Paused' } : d
        )
      );
    } else {
      await invoke('resume_download', { id }).catch(console.error);
      setDownloads((prev) =>
        prev.map((d) =>
          d.id === id
            ? {
                ...d,
                status: 'downloading',
                eta:
                  d.eta === 'Paused' ||
                  d.eta === 'Queued' ||
                  d.eta === 'Finished' ||
                  d.eta === 'Cancelled'
                    ? '--:--:--'
                    : d.eta,
              }
            : d
        )
      );
    }
  };

  const handleBulkPause = async () => {
    const targets = selectedDownloads.filter(
      (d) => d.status === 'downloading' || d.status === 'queued'
    );
    if (targets.length === 0) return;

    await Promise.allSettled(targets.map((d) => invoke('pause_download', { id: d.id })));
    const ids = new Set(targets.map((d) => d.id));
    setDownloads((prev) =>
      prev.map((d) =>
        ids.has(d.id) ? { ...d, status: 'paused', speedBytesPerSecond: 0, eta: 'Paused' } : d
      )
    );
    setSelectedIds(new Set());
  };

  const handleBulkResume = async () => {
    const targets = selectedDownloads.filter(
      (d) => d.status === 'paused' || d.status === 'error' || d.status === 'cancelled'
    );
    if (targets.length === 0) return;

    await invoke('resume_downloads', { ids: targets.map((d) => d.id) }).catch(console.error);
    const ids = new Set(targets.map((d) => d.id));
    setDownloads((prev) =>
      prev.map((d) =>
        ids.has(d.id)
          ? {
              ...d,
              status: 'downloading',
              speedBytesPerSecond: 0,
              eta: '--:--:--',
            }
          : d
      )
    );
    setSelectedIds(new Set());
  };

  const handleBulkDeleteRequest = (initialDeleteFile = false) => {
    if (selectedDownloads.length === 0) return;
    if (!settings.confirmDeletePrompt) {
      void handleBulkDelete(
        settings.deleteFileFromDiskDefault || initialDeleteFile,
        selectedDownloads
      );
      return;
    }
    setDeleteModalState({
      items: selectedDownloads,
      initialDeleteFile: initialDeleteFile || settings.deleteFileFromDiskDefault,
    });
  };

  const handleBulkDelete = async (deleteFile = false, targets = selectedDownloads) => {
    if (targets.length === 0) return;
    const ids = targets.map((d) => d.id);
    const idSet = new Set(ids);
    await Promise.allSettled(
      targets.map((d) => invoke('delete_download', { id: d.id, deleteFile }))
    );
    setDownloads((prev) => prev.filter((d) => !idSet.has(d.id)));
    if (selectedId && idSet.has(selectedId)) setSelectedId(undefined);
    setSelectedIds(new Set());
    setToastMessage(
      deleteFile
        ? `${targets.length} downloads and files deleted`
        : `${targets.length} downloads removed`
    );
  };

  const handleCancel = async (id: string) => {
    await invoke('cancel_download', { id }).catch(console.error);
    setDownloads((prev) =>
      prev.map((d) =>
        d.id === id ? { ...d, status: 'cancelled', speedBytesPerSecond: 0, eta: 'Cancelled' } : d
      )
    );
  };

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 2500);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    let disposed = false;
    const unlistenStatus = listen<UpdateState>('rheow-update-status', (event) => {
      if (!disposed) setUpdateState(event.payload);
    });
    const unlistenProgress = listen<UpdateProgress>('rheow-update-progress', (event) => {
      if (!disposed) {
        setUpdateState((prev) => (prev ? { ...prev, progress: event.payload } : prev));
      }
    });

    invoke<UpdateState>('get_update_state')
      .then((state) => {
        if (!disposed) setUpdateState(state);
      })
      .catch(() => {});

    return () => {
      disposed = true;
      void unlistenStatus.then((fn) => fn());
      void unlistenProgress.then((fn) => fn());
    };
  }, []);

  const handleDelete = async (id: string, deleteFile = false) => {
    await invoke('delete_download', { id, deleteFile }).catch(console.error);
    setDownloads((prev) => prev.filter((d) => d.id !== id));
    if (selectedId === id) setSelectedId(undefined);
    setSelectedIds((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    setToastMessage(deleteFile ? 'Download and file deleted' : 'Download removed from list');
  };

  const handleDeleteRequest = (id: string, initialDeleteFile = false) => {
    const item = downloads.find((d) => d.id === id);
    if (!item) return;
    if (!settings.confirmDeletePrompt) {
      void handleDelete(id, settings.deleteFileFromDiskDefault || initialDeleteFile);
      return;
    }
    setDeleteModalState({
      item,
      initialDeleteFile: initialDeleteFile || settings.deleteFileFromDiskDefault,
    });
  };

  const handleConfirmDeleteModal = (deleteFile: boolean, dontShowAgain: boolean) => {
    if (!deleteModalState) return;
    if (dontShowAgain) {
      const updated = {
        ...settings,
        confirmDeletePrompt: false,
        deleteFileFromDiskDefault: deleteFile,
      };
      setSettings(updated);
      localStorage.setItem('rheow_app_settings', JSON.stringify(updated));
      void invoke('save_settings', { settings: updated }).catch(() => {});
    }
    if (deleteModalState.items && deleteModalState.items.length > 0) {
      void handleBulkDelete(deleteFile, deleteModalState.items);
    } else if (deleteModalState.item) {
      void handleDelete(deleteModalState.item.id, deleteFile);
    }
    setDeleteModalState(null);
  };

  const handleTogglePauseResumeAll = async () => {
    const nextState = !isAllPaused;
    setIsAllPaused(nextState);
    if (nextState) {
      await invoke('pause_all_downloads').catch(console.error);
      setDownloads((prev) =>
        prev.map((d) =>
          d.status === 'downloading'
            ? { ...d, status: 'paused', speedBytesPerSecond: 0, eta: 'Paused' }
            : d
        )
      );
    } else {
      await invoke('resume_all_downloads').catch(console.error);
      setDownloads((prev) =>
        prev.map((d) =>
          d.status === 'paused' || d.status === 'cancelled'
            ? { ...d, status: 'queued', eta: 'Queued' }
            : d
        )
      );
    }
  };

  useEffect(() => {
    const queued = downloads.filter((d) => d.status === 'queued').length;
    const active = downloads.filter((d) => d.status === 'downloading').length;
    setQueueDetails((prev) =>
      prev.queuedCount === queued && prev.activeCount === active
        ? prev
        : { ...prev, queuedCount: queued, activeCount: active }
    );
  }, [downloads]);

  const handleStartQueue = async (queueId = 'main') => {
    try {
      await invoke('start_queue', { queueId });
      setQueues((prev) => prev.map((q) => (q.id === queueId ? { ...q, isRunning: true } : q)));
      setQueueDetails((prev) => ({ ...prev, isRunning: true }));
      setToastMessage('Queue started');
    } catch {
      setToastMessage('Failed to start queue');
    }
  };

  const handlePauseQueue = async (queueId = 'main') => {
    try {
      await invoke('pause_queue', { queueId });
      setQueues((prev) => prev.map((q) => (q.id === queueId ? { ...q, isRunning: false } : q)));
      setQueueDetails((prev) => ({ ...prev, isRunning: false }));
      setToastMessage('Queue paused');
    } catch {
      setToastMessage('Failed to pause queue');
    }
  };

  const handleUpdateQueue = async (
    queueId: string,
    patch: { maxConcurrent?: number; downloadOrder?: 'fifo' | 'smallest' }
  ) => {
    try {
      const updated = await invoke<QueueRecord>('update_queue', {
        id: queueId,
        name: null,
        maxConcurrent: patch.maxConcurrent ?? null,
        autoStart: null,
        downloadOrder: patch.downloadOrder ?? null,
      });
      setQueues((prev) => prev.map((q) => (q.id === queueId ? updated : q)));
      if (queueId === 'main' && patch.maxConcurrent !== undefined) {
        setQueueDetails((prev) => ({ ...prev, maxConcurrent: patch.maxConcurrent! }));
      }
    } catch (e) {
      console.error('Failed to update queue:', e);
    }
  };

  const handleSaveSchedulerSettings = async (
    updated: SchedulerSettings,
    isMasterToggle = false
  ) => {
    try {
      await invoke('save_scheduler_settings', { settings: updated });
      setSchedulerSettings(updated);
      setQueueDetails((prev) => ({ ...prev, maxConcurrent: updated.maxConcurrentQueue }));
      if (isMasterToggle) {
        setToastMessage(
          updated.enabled ? 'Download scheduler enabled' : 'Download scheduler disabled'
        );
      }
    } catch {
      setToastMessage('Failed to save scheduler settings');
    }
  };

  const handleSaveSettings = async (newSettings: RheowSettings) => {
    await invoke('save_settings', { settings: newSettings });
    setSettings(newSettings);
    localStorage.setItem('rheow_app_settings', JSON.stringify(newSettings));
  };

  const handleResetSettingsDefaults = async () => {
    let defaultDir = settings.defaultDownloadPath;
    try {
      const osDir = await downloadDir();
      if (osDir) defaultDir = osDir;
    } catch {}
    const reset = withSettingsDefaults({
      ...DEFAULT_SETTINGS,
      defaultDownloadPath: defaultDir,
    });
    await handleSaveSettings(reset);
    setToastMessage('Settings restored to defaults');
  };

  const handleDownloadGrabbedItem = async (item: GrabbedSiteItem) => {
    let dest = '';
    try {
      dest = await invoke<string>('get_default_destination', {
        category: item.category,
        filename: item.filename,
        basePath: settings.defaultDownloadPath || null,
        categorySubfolders: settings.categorySubfolders,
      });
    } catch {
      dest = `${settings.defaultDownloadPath}\\${item.filename}`;
    }

    await handleStartDownload({
      url: item.url,
      filename: item.filename,
      category: item.category,
      destinationPath: dest,
      totalSize: item.size > 0 ? item.size : 0,
      segmentCount: settings.maxConnections,
      openFolderOnFinish: settings.openFolderOnFinishDefault,
      downloadLater: true,
      queueId: activeQueueId,
    });
  };

  const handleDownloadGrabberSelected = async () => {
    const chosen = grabberItems.filter((i) => grabberSelectedIds.has(i.id));
    for (const item of chosen) {
      await handleDownloadGrabbedItem(item);
    }
    setGrabberSelectedIds(new Set());
    if (chosen.length > 0) {
      setToastMessage(`Queued ${chosen.length} grabbed file${chosen.length === 1 ? '' : 's'}`);
    }
  };

  // Update notes state
  const [manualNotes, setManualNotes] = useState<{ version: string; notes: string } | null>(null);
  const pendingNotesVersion =
    updateState?.settings.pendingNotesVersion === updateState?.currentVersion
      ? updateState?.settings.pendingNotesVersion
      : null;
  const pendingNotes =
    pendingNotesVersion && !areNotesAcknowledged
      ? updateState?.settings.pendingNotes?.trim() ?? ''
      : '';

  const handleCloseUpdateNotes = () => {
    setAreNotesAcknowledged(true);
    setManualNotes(null);
    invoke('acknowledge_update_notes').catch(() => {});
  };

  const handleViewCurrentNotes = async () => {
    const version = updateState?.currentVersion ?? '';
    if (updateState?.settings.pendingNotes?.trim()) {
      setManualNotes({ version, notes: updateState.settings.pendingNotes });
      return;
    }
    try {
      const notes = await invoke<string>('get_latest_release_notes');
      if (notes && notes.trim()) {
        setManualNotes({ version, notes });
        return;
      }
    } catch {}
    setManualNotes({ version, notes: FALLBACK_RELEASE_NOTES });
  };

  const hasActiveQueues = queues.some((q) => q.isRunning) || statusCounts.downloading > 0;

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex h-screen w-screen overflow-hidden bg-[#141416] text-[#F4F4F5] font-sans antialiased">
        {/* Left Navigation Sidebar */}
        <Sidebar
          activeView={activeView}
          statusFilter={statusFilter}
          onSelectDownloadsStatus={(status) => {
            setStatusFilter(status);
            setActiveView('downloads');
          }}
          onSelectView={(view) => setActiveView(view)}
          statusCounts={statusCounts}
          queueCount={queueCount}
          schedulerEnabled={schedulerSettings.enabled}
          collapsed={sidebarCollapsed}
          onOpenDownloadsFolder={() => {
            if (settings.defaultDownloadPath) {
              void invoke('open_folder', { path: settings.defaultDownloadPath });
            }
          }}
          onToggleCollapse={() => {
            setSidebarCollapsed((prev) => {
              const next = !prev;
              localStorage.setItem('rheow_sidebar_collapsed', next ? '1' : '0');
              return next;
            });
          }}
        />

        {/* Right Workspace Column — Floating 54px Translucent Header over #141416 */}
        <div className="relative flex-1 flex flex-col min-w-0 min-h-0 bg-[#141416]">
          <Header
            activeView={activeView}
            statusFilter={statusFilter}
            visibleCount={filteredDownloads.length}
            isAllPaused={isAllPaused}
            onTogglePauseResumeAll={handleTogglePauseResumeAll}
            onAddClick={() => {
              setIsQueueAddMode(activeView === 'scheduler' || activeView === 'queues');
              setIsAddUrlOpen(true);
            }}
            onAddBatchClick={() => {
              setBatchInitialUrls([]);
              setIsBatchAddOpen(true);
            }}
            onAddToQueueClick={() => {
              setIsQueueAddMode(true);
              setIsAddUrlOpen(true);
            }}
            onNewQueueClick={() => setIsNewQueueOpen(true)}
            onStopAllQueuesClick={() => {
              void invoke('stop_all_queues').then(() => {
                void refreshQueues();
                void loadDownloads();
                setToastMessage('All queues stopped');
              });
            }}
            hasActiveQueues={hasActiveQueues}
            schedulerEnabled={schedulerSettings.enabled}
            onToggleScheduler={(enabled) => {
              void handleSaveSchedulerSettings(
                { ...schedulerSettings, enabled },
                true
              );
            }}
            onRunSchedulerNow={() => {
              void handleStartQueue(schedulerSettings.targetQueueId || 'main');
            }}
            grabberCount={grabberItems.length}
            grabberSelectedCount={grabberSelectedIds.size}
            onClearGrabber={() => {
              setGrabberItems([]);
              setGrabberSelectedIds(new Set());
            }}
            onNewGrabClick={() => {
              setGrabberItems([]);
              setGrabberSelectedIds(new Set());
            }}
            onDownloadGrabberSelected={() => void handleDownloadGrabberSelected()}
            onOpenAppDataFolder={() => void invoke('open_app_data_folder')}
            onResetSettingsDefaults={() => void handleResetSettingsDefaults()}
          />

          <main className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
            {activeView === 'settings' ? (
              <div className="flex-1 flex flex-col min-w-0 min-h-0 px-6 overflow-hidden">
                <SettingsView
                  settings={settings}
                  onSave={handleSaveSettings}
                  onOpenBrowserSetup={() => setIsBrowserSetupOpen(true)}
                  updateState={updateState}
                  onCheckUpdate={async () => {
                    try {
                      setUpdateState(
                        await invoke<UpdateState>('check_for_update', { manual: true })
                      );
                    } catch {
                      setToastMessage('Failed to check for updates');
                    }
                  }}
                  onDownloadUpdate={async () => {
                    try {
                      setUpdateState(await invoke<UpdateState>('download_update'));
                    } catch {
                      setToastMessage('Failed to download update');
                    }
                  }}
                  onInstallUpdate={async () => {
                    try {
                      const next = await invoke<UpdateState>('install_update', {
                        pauseAll: false,
                      });
                      setUpdateState(next);
                      if (next.phase === 'needsPause') setIsUpdateDialogOpen(true);
                    } catch {
                      setToastMessage('Failed to start installer');
                    }
                  }}
                  onSaveUpdaterSettings={async (next: UpdaterSettings) => {
                    const saved = await invoke<UpdaterSettings>('save_updater_settings', {
                      settings: next,
                    });
                    setUpdateState((prev) => (prev ? { ...prev, settings: saved } : prev));
                  }}
                  onViewCurrentNotes={() => void handleViewCurrentNotes()}
                />
              </div>
            ) : (
              <div className="flex-1 flex flex-col gap-4 px-6 pt-[70px] pb-6 min-w-0 min-h-0 overflow-hidden">
                {updateState && updateState.info && !updateState.dismissed && (
                  <UpdateBanner
                    state={updateState}
                    onInstall={async () => {
                      const next = await invoke<UpdateState>('install_update', {
                        pauseAll: false,
                      });
                      setUpdateState(next);
                      if (next.phase === 'needsPause') setIsUpdateDialogOpen(true);
                    }}
                    onDismiss={() => {
                      const v = updateState.info?.version;
                      if (!v) return;
                      setUpdateState((prev) => (prev ? { ...prev, dismissed: true } : prev));
                      void invoke('dismiss_update', { version: v });
                    }}
                  />
                )}

                {activeView === 'queues' ? (
                  <QueuesView
                    queues={queues}
                    activeQueueId={activeQueueId}
                    onSelectQueue={setActiveQueueId}
                    onDeleteQueue={(qid) => {
                      void invoke('delete_queue', { id: qid }).then(() => {
                        void refreshQueues();
                        void loadDownloads();
                        setToastMessage('Queue removed; items moved to Main Queue');
                      });
                    }}
                    onStartQueue={(qid) => void handleStartQueue(qid)}
                    onPauseQueue={(qid) => void handlePauseQueue(qid)}
                    onUpdateQueue={(qid, patch) => void handleUpdateQueue(qid, patch)}
                    onAddToQueue={() => {
                      setIsQueueAddMode(true);
                      setIsAddUrlOpen(true);
                    }}
                    downloads={downloads}
                    selectedId={selectedId}
                    onSelectItem={(item) =>
                      setSelectedId((prev) => (prev === item.id ? undefined : item.id))
                    }
                    onViewDetails={(item) => setSelectedId(item.id)}
                    onPauseToggle={(id) => void handlePauseToggle(id)}
                    onCancel={(id) => void handleCancel(id)}
                    onOpenFolder={(p) => void invoke('open_folder', { path: p })}
                    onOpenFile={(p) => void invoke('open_file', { path: p })}
                    onDelete={handleDeleteRequest}
                    onRedownload={(id) => void invoke('redownload', { id })}
                    onRefreshLink={(item) => {
                      setRefreshModalItem(item);
                      setExpiredPromptItem(null);
                    }}
                    onLimitSpeed={(item) => {
                      if (settings.speedLimiterMode === 'global') {
                        setActiveView('settings');
                      } else {
                        setSpeedLimiterTarget(item);
                        setIsSpeedLimiterOpen(true);
                      }
                    }}
                    onCopyUrl={async (url) => {
                      await navigator.clipboard.writeText(url);
                      setToastMessage('Download link copied');
                    }}
                    onMoveToQueue={(ids, qid) => void handleMoveToQueue(ids, qid)}
                    selectedIds={selectedIds}
                    onToggleSelect={handleToggleSelect}
                    onToggleSelectAll={() =>
                      handleToggleSelectAll(
                        downloads.filter(
                          (d) => (d.queueId || 'main') === activeQueueId
                        )
                      )
                    }
                    bulkActions={{
                      pause: () => void handleBulkPause(),
                      resume: () => void handleBulkResume(),
                      delete: () => handleBulkDeleteRequest(),
                      canPause: selectedDownloads.some(
                        (d) => d.status === 'downloading' || d.status === 'queued'
                      ),
                      canResume: selectedDownloads.some(
                        (d) =>
                          d.status === 'paused' ||
                          d.status === 'error' ||
                          d.status === 'cancelled'
                      ),
                      canDelete: selectedDownloads.length > 0,
                    }}
                    searchQuery={searchQuery}
                    onSearchChange={setSearchQuery}
                    sortField={sortField}
                    sortDirection={sortDirection}
                    onSortChange={(f, d) => {
                      setSortField(f);
                      setSortDirection(d);
                    }}
                  />
                ) : activeView === 'scheduler' ? (
                  <SchedulerView
                    settings={schedulerSettings}
                    queueDetails={queueDetails}
                    queues={queues}
                    queuedDownloads={downloads.filter((d) => d.status === 'queued')}
                    onSaveSettings={handleSaveSchedulerSettings}
                    onStartQueue={(qid) => void handleStartQueue(qid)}
                    onPauseQueue={(qid) => void handlePauseQueue(qid)}
                    onResumeDownload={(id) => void handlePauseToggle(id)}
                    onCancelDownload={(id) => void handleCancel(id)}
                    onOpenFolder={(p) => void invoke('open_folder', { path: p })}
                    onOpenAddModal={() => {
                      setIsQueueAddMode(true);
                      setIsAddUrlOpen(true);
                    }}
                  />
                ) : activeView === 'grabber' ? (
                  <SiteGrabberView
                    items={grabberItems}
                    selectedIds={grabberSelectedIds}
                    progress={grabberProgress}
                    onStartScan={async (url, maxDepth, filter) => {
                      setGrabberItems([]);
                      setGrabberSelectedIds(new Set());
                      await invoke('start_site_grab', { url, maxDepth, filter });
                    }}
                    onStopScan={async () => {
                      await invoke('stop_site_grab');
                    }}
                    onToggleSelect={(id) => {
                      setGrabberSelectedIds((prev) => {
                        const next = new Set(prev);
                        if (next.has(id)) next.delete(id);
                        else next.add(id);
                        return next;
                      });
                    }}
                    onToggleSelectAll={(visibleIds) => {
                      setGrabberSelectedIds((prev) => {
                        const all =
                          visibleIds.length > 0 && visibleIds.every((id) => prev.has(id));
                        const next = new Set(prev);
                        visibleIds.forEach((id) => (all ? next.delete(id) : next.add(id)));
                        return next;
                      });
                    }}
                    onDownloadItem={handleDownloadGrabbedItem}
                    onDownloadSelected={handleDownloadGrabberSelected}
                    onQueueSelected={handleDownloadGrabberSelected}
                  />
                ) : (
                  <>
                    {/* Expandable Hero Active Card */}
                    <AnimatePresence initial={false}>
                      {isHeroOpen && activeSelectedItem && (
                        <motion.div
                          key="hero-card"
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={APPLE_GENTLE}
                          className="overflow-hidden shrink-0"
                        >
                          <HeroActiveCard
                            item={activeSelectedItem}
                            maxConnections={settings.maxConnections}
                            speedLimiterMode={settings.speedLimiterMode}
                            globalSpeedLimitKb={settings.globalSpeedLimitKb}
                            onPauseToggle={(id) => void handlePauseToggle(id)}
                            onOpenFolder={(p) => void invoke('open_folder', { path: p })}
                            onLimitSpeedClick={() => {
                              if (settings.speedLimiterMode === 'global') {
                                setActiveView('settings');
                              } else {
                                setSpeedLimiterTarget(activeSelectedItem);
                                setIsSpeedLimiterOpen(true);
                              }
                            }}
                            onClose={() => setSelectedId(undefined)}
                            onRefreshLink={(item) => {
                              setRefreshModalItem(item);
                              setExpiredPromptItem(null);
                            }}
                            onCheckResumeSupport={handleCheckResumeSupport}
                            onOpenFolderToggle={(_id, checked) => {
                              if (activeSelectedItem.id) {
                                setDownloads((prev) =>
                                  prev.map((d) =>
                                    d.id === activeSelectedItem.id
                                      ? { ...d, openFolderOnFinish: checked }
                                      : d
                                  )
                                );
                              }
                            }}
                          />
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Search / Sort / Bulk Selection Morph Bar */}
                    <FilterToolbar
                      searchQuery={searchQuery}
                      onSearchChange={setSearchQuery}
                      sortField={sortField}
                      sortDirection={sortDirection}
                      onSortChange={(f, d) => {
                        setSortField(f);
                        setSortDirection(d);
                      }}
                      selectionCount={selectedIds.size}
                      allSelected={
                        filteredDownloads.length > 0 &&
                        filteredDownloads.every((d) => selectedIds.has(d.id))
                      }
                      someSelected={filteredDownloads.some((d) => selectedIds.has(d.id))}
                      onToggleSelectAll={() => handleToggleSelectAll(filteredDownloads)}
                      onClearSelection={() => setSelectedIds(new Set())}
                      queues={queues}
                      bulkActions={{
                        pause: () => void handleBulkPause(),
                        resume: () => void handleBulkResume(),
                        delete: () => handleBulkDeleteRequest(),
                        moveToQueue: (qid) =>
                          void handleMoveToQueue(Array.from(selectedIds), qid),
                        canPause: selectedDownloads.some(
                          (d) => d.status === 'downloading' || d.status === 'queued'
                        ),
                        canResume: selectedDownloads.some(
                          (d) =>
                            d.status === 'paused' ||
                            d.status === 'error' ||
                            d.status === 'cancelled'
                        ),
                        canDelete: selectedDownloads.length > 0,
                      }}
                    />

                    {/* Main Downloads Table */}
                    <DownloadTable
                      items={filteredDownloads}
                      selectedId={selectedId}
                      onSelectItem={(item) =>
                        setSelectedId((prev) => (prev === item.id ? undefined : item.id))
                      }
                      onViewDetails={(item) => setSelectedId(item.id)}
                      onPauseToggle={(id) => void handlePauseToggle(id)}
                      onCancel={(id) => void handleCancel(id)}
                      onOpenFolder={(p) => void invoke('open_folder', { path: p })}
                      onOpenFile={(p) => void invoke('open_file', { path: p })}
                      onRedownload={(id) => void invoke('redownload', { id })}
                      onRefreshLink={(item) => {
                        setRefreshModalItem(item);
                        setExpiredPromptItem(null);
                      }}
                      onLimitSpeed={(item) => {
                        if (settings.speedLimiterMode === 'global') {
                          setActiveView('settings');
                        } else {
                          setSpeedLimiterTarget(item);
                          setIsSpeedLimiterOpen(true);
                        }
                      }}
                      onCopyUrl={async (url) => {
                        await navigator.clipboard.writeText(url);
                        setToastMessage('Download link copied');
                      }}
                      onMoveToQueue={(ids, qid) => void handleMoveToQueue(ids, qid)}
                      queues={queues}
                      onDelete={handleDeleteRequest}
                      selectedIds={selectedIds}
                      onToggleSelect={handleToggleSelect}
                      onToggleSelectAll={() => handleToggleSelectAll(filteredDownloads)}
                      bulkActions={{
                        pause: () => void handleBulkPause(),
                        resume: () => void handleBulkResume(),
                        delete: () => handleBulkDeleteRequest(),
                        canPause: selectedDownloads.some(
                          (d) => d.status === 'downloading' || d.status === 'queued'
                        ),
                        canResume: selectedDownloads.some(
                          (d) =>
                            d.status === 'paused' ||
                            d.status === 'error' ||
                            d.status === 'cancelled'
                        ),
                        canDelete: selectedDownloads.length > 0,
                      }}
                      searchQuery={searchQuery}
                      onClearSearch={() => setSearchQuery('')}
                      sortField={sortField}
                      sortDirection={sortDirection}
                      onSortChange={(f, d) => {
                        setSortField(f);
                        setSortDirection(d);
                      }}
                      emptyTitle={
                        statusFilter === 'all'
                          ? 'No downloads yet'
                          : `No ${statusFilter} downloads`
                      }
                      emptyActionLabel="Add Download"
                      onEmptyAction={() => {
                        setIsQueueAddMode(false);
                        setIsAddUrlOpen(true);
                      }}
                    />
                  </>
                )}
              </div>
            )}
          </main>
        </div>

        {/* Modals */}
        <DownloadFileInfoModal
          isOpen={isDownloadFileInfoOpen}
          isQueueMode={isQueueAddMode}
          defaultSegmentCount={settings.maxConnections}
          defaultDownloadPath={settings.defaultDownloadPath}
          categorySubfolders={settings.categorySubfolders}
          connectionTimeoutSeconds={settings.connectionTimeoutSeconds}
          openFolderOnFinishDefault={settings.openFolderOnFinishDefault}
          queues={queues}
          defaultQueueId={activeView === 'queues' ? activeQueueId : 'main'}
          initialData={downloadFileInfoData}
          onClose={() => {
            setIsDownloadFileInfoOpen(false);
            setIsQueueAddMode(false);
            setDownloadFileInfoData(null);
          }}
          onStartDownload={handleStartDownload}
        />

        <AddUrlModal
          isOpen={isAddUrlOpen}
          onClose={() => {
            setIsAddUrlOpen(false);
            setIsQueueAddMode(false);
          }}
          onSubmit={(params) => {
            setIsAddUrlOpen(false);
            setDownloadFileInfoData({ url: params.url });
            setIsDownloadFileInfoOpen(true);
          }}
        />

        <BatchAddModal
          isOpen={isBatchAddOpen}
          onClose={() => {
            setIsBatchAddOpen(false);
            setBatchInitialUrls([]);
          }}
          initialUrls={batchInitialUrls}
          defaultDownloadPath={settings.defaultDownloadPath}
          categorySubfolders={settings.categorySubfolders}
          connectionTimeoutSeconds={settings.connectionTimeoutSeconds}
          defaultSegmentCount={settings.maxConnections}
          queues={queues}
          defaultQueueId={activeView === 'queues' ? activeQueueId : 'main'}
          onConfirmBatch={handleConfirmBatch}
        />

        <NewQueueModal
          isOpen={isNewQueueOpen}
          onClose={() => setIsNewQueueOpen(false)}
          onCreate={async (params) => {
            const created = await invoke<QueueRecord>('create_queue', {
              name: params.name,
              maxConcurrent: params.maxConcurrent,
              autoStart: params.autoStart,
              downloadOrder: params.downloadOrder,
            });
            await refreshQueues();
            setActiveQueueId(created.id);
            setActiveView('queues');
            setToastMessage(`Queue '${created.name}' created`);
          }}
        />

        <RefreshLinkModal
          isOpen={Boolean(refreshModalItem)}
          item={refreshModalItem}
          incomingBrowserAdd={incomingBrowserForRefresh}
          onClearIncomingBrowserAdd={() => setIncomingBrowserForRefresh(null)}
          onClose={() => {
            setRefreshModalItem(null);
            setIncomingBrowserForRefresh(null);
          }}
          onSuccess={(updatedItem) => {
            setDownloads((prev) =>
              prev.map((d) =>
                d.id === updatedItem.id
                  ? {
                      ...d,
                      url: updatedItem.url,
                      cookie: updatedItem.cookie,
                      referer: updatedItem.referer,
                      status: 'downloading',
                    }
                  : d
              )
            );
            setToastMessage(`Updated address for '${updatedItem.fileName}'`);
          }}
        />

        <LinkExpiredPromptModal
          isOpen={Boolean(expiredPromptItem)}
          item={expiredPromptItem}
          errorMessage={expiredPromptError}
          onRefreshClick={(item) => {
            setExpiredPromptItem(null);
            setRefreshModalItem(item);
          }}
          onRetry={(id) => {
            void handlePauseToggle(id);
            setExpiredPromptItem(null);
          }}
          onDismiss={() => setExpiredPromptItem(null)}
        />

        <DiskFullModal
          isOpen={Boolean(diskFullItem)}
          item={diskFullItem}
          onClose={() => setDiskFullItem(null)}
          onResume={async (id) => {
            await invoke('resume_download', { id });
            setDownloads((prev) =>
              prev.map((d) =>
                d.id === id ? { ...d, status: 'downloading', eta: '--:--:--' } : d
              )
            );
          }}
        />

        <ShutdownCountdownModal
          isOpen={Boolean(shutdownCountdown)}
          action={shutdownCountdown?.action ?? 'shutdown'}
          initialSeconds={shutdownCountdown?.seconds ?? 60}
          onCancel={async () => {
            setShutdownCountdown(null);
            await invoke('cancel_scheduled_action').catch(() => {});
          }}
          onExecuteNow={async () => {
            const act = shutdownCountdown?.action ?? 'shutdown';
            setShutdownCountdown(null);
            await invoke('execute_scheduled_action_now', { action: act }).catch(() => {});
          }}
        />

        <UpdateInstallDialog
          isOpen={isUpdateDialogOpen}
          state={updateState}
          onClose={() => setIsUpdateDialogOpen(false)}
          onConfirm={async () => {
            setIsUpdateDialogOpen(false);
            setUpdateState(await invoke<UpdateState>('install_update', { pauseAll: true }));
          }}
        />

        {updateState?.phase === 'available' &&
          updateState.info &&
          !updateState.dismissed &&
          activeView !== 'settings' &&
          !isUpdateDialogOpen &&
          !pendingNotes && (
            <UpdateNotice
              state={updateState}
              onOpen={() => setActiveView('settings')}
              onDismiss={() => {
                const v = updateState.info?.version;
                if (!v) return;
                setUpdateState((prev) => (prev ? { ...prev, dismissed: true } : prev));
                void invoke('dismiss_update', { version: v });
              }}
            />
          )}

        <UpdateNotesDialog
          isOpen={Boolean(pendingNotes) || manualNotes !== null}
          version={manualNotes?.version ?? updateState?.currentVersion ?? ''}
          notes={manualNotes?.notes ?? pendingNotes}
          onClose={handleCloseUpdateNotes}
        />

        <BrowserSetupModal isOpen={isBrowserSetupOpen} onClose={closeBrowserSetup} />

        <SpeedLimiterModal
          isOpen={isSpeedLimiterOpen}
          initialSettings={
            speedLimiterTarget?.speedLimitKb
              ? {
                  speedLimit:
                    speedLimiterTarget.speedLimitKb >= 1024 &&
                    speedLimiterTarget.speedLimitKb % 1024 === 0
                      ? speedLimiterTarget.speedLimitKb / 1024
                      : speedLimiterTarget.speedLimitKb,
                  unit:
                    speedLimiterTarget.speedLimitKb >= 1024 &&
                    speedLimiterTarget.speedLimitKb % 1024 === 0
                      ? 'MBytes/sec'
                      : 'KBytes/sec',
                  enabled: true,
                }
              : speedLimiterSettings
          }
          targetFileName={speedLimiterTarget?.fileName}
          hasActiveLimit={Boolean(
            speedLimiterTarget?.speedLimitKb && speedLimiterTarget.speedLimitKb > 0
          )}
          onClose={() => {
            setIsSpeedLimiterOpen(false);
            setSpeedLimiterTarget(null);
          }}
          onApply={async (newSettings, removeLimit) => {
            setSpeedLimiterSettings(newSettings);
            localStorage.setItem('rheow_speed_limiter', JSON.stringify(newSettings));
            const targetId = speedLimiterTarget?.id || selectedId;
            const limitKb = removeLimit
              ? null
              : newSettings.unit === 'MBytes/sec'
              ? Math.round(newSettings.speedLimit * 1024)
              : Math.round(newSettings.speedLimit);

            if (targetId) {
              await invoke('set_download_speed_limit', {
                id: targetId,
                speedLimitKb: limitKb && limitKb > 0 ? limitKb : null,
              });
              setDownloads((prev) =>
                prev.map((d) =>
                  d.id === targetId
                    ? { ...d, speedLimitKb: limitKb && limitKb > 0 ? limitKb : undefined }
                    : d
                )
              );
              setToastMessage(
                removeLimit
                  ? 'Speed limit removed'
                  : `Speed limit set to ${newSettings.speedLimit} ${newSettings.unit}`
              );
            }
          }}
        />

        <DeleteConfirmationModal
          isOpen={Boolean(deleteModalState)}
          item={deleteModalState?.item ?? null}
          items={deleteModalState?.items}
          defaultDeleteFile={deleteModalState?.initialDeleteFile ?? false}
          onClose={() => setDeleteModalState(null)}
          onConfirm={handleConfirmDeleteModal}
        />

        <AnimatePresence>
          {toastMessage && (
            <motion.div
              role="status"
              aria-live="polite"
              initial={{ opacity: 0, y: 10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={APPLE_SNAPPY}
              className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2 bg-[#1F1F24] border border-[#3F3F46] text-[#F4F4F5] text-xs font-medium rounded-full shadow-2xl flex items-center gap-2 select-none pointer-events-none"
            >
              <Check className="w-3.5 h-3.5 text-[#34D399] stroke-[2.5]" />
              <span>{toastMessage}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}

function formatEta(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hrs > 0) {
    return `${hrs.toString().padStart(2, '0')}h ${mins.toString().padStart(2, '0')}m`;
  }
  return `${mins.toString().padStart(2, '0')}m ${secs.toString().padStart(2, '0')}s`;
}

export default App;
