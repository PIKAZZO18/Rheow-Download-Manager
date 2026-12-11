import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check } from 'lucide-react';
import {
  copyTextToClipboard,
  getBrowserIntegrationStatus,
  getDefaultDestination,
  openAppDataFolder,
  openFile,
  openFolder,
} from './lib/native-bridge';
import { getMockScenario } from './lib/mock-bridge';
import { useDownloads } from './hooks/useDownloads';
import { useQueuesAndScheduler } from './hooks/useQueuesAndScheduler';
import { useSettings } from './hooks/useSettings';
import { useSiteGrabber } from './hooks/useSiteGrabber';
import { useUpdater } from './hooks/useUpdater';
import type {
  BrowserAddDownloadPayload,
  DownloadItem,
  GrabbedSiteItem,
} from './types/download';
import type {
  ActiveView,
  SortDirection,
  SortField,
  StatusViewFilter,
} from './types/settings';
import { resolveMotionTransition, springDefault, springSnappy } from './utils/motion';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { HeroActiveCard } from './components/HeroActiveCard';
import { FilterToolbar } from './components/FilterToolbar';
import { DownloadTable } from './components/DownloadTable';
import { QueuesView } from './components/QueuesView';
import { SchedulerView } from './components/SchedulerView';
import { SiteGrabberView } from './components/SiteGrabberView';
import { SettingsView } from './components/SettingsView';
import { UpdateBanner } from './components/UpdateBanner';
import { UpdateNotice } from './components/UpdateNotice';
import { AddUrlModal } from './components/AddUrlModal';
import { DownloadFileInfoModal } from './components/DownloadFileInfoModal';
import { BatchAddModal } from './components/BatchAddModal';
import { NewQueueModal } from './components/NewQueueModal';
import { SpeedLimiterModal, type SpeedLimiterSettings } from './components/SpeedLimiterModal';
import { DeleteConfirmationModal } from './components/DeleteConfirmationModal';
import { DiskFullModal } from './components/DiskFullModal';
import { BrowserSetupModal } from './components/BrowserSetupModal';
import { RefreshLinkModal } from './components/RefreshLinkModal';
import { LinkExpiredPromptModal } from './components/LinkExpiredPromptModal';
import { ShutdownCountdownModal } from './components/ShutdownCountdownModal';
import { UpdateInstallDialog } from './components/UpdateInstallDialog';
import { UpdateNotesDialog } from './components/UpdateNotesDialog';
import { PropertiesModal } from './components/PropertiesModal';

const SIDEBAR_COLLAPSED_KEY = 'rheow_sidebar_collapsed';
const BROWSER_SETUP_DONE_KEY = 'rheow_browser_setup_done';
const SPEED_LIMITER_STORAGE_KEY = 'rheow_speed_limiter';

function readStoredSpeedLimiter(): SpeedLimiterSettings {
  if (typeof window === 'undefined') {
    return { speedLimit: 500, unit: 'KBytes/sec', alwaysOnStartup: true, enabled: false };
  }
  const saved = window.localStorage.getItem(SPEED_LIMITER_STORAGE_KEY);
  if (saved) {
    try {
      return JSON.parse(saved) as SpeedLimiterSettings;
    } catch {
      // Fallback below
    }
  }
  return { speedLimit: 500, unit: 'KBytes/sec', alwaysOnStartup: true, enabled: false };
}

export function App() {
  const mockScenario = useMemo(() => getMockScenario(), []);
  const mockModal = mockScenario?.openModal ?? null;

  const [toastMessage, setToastMessage] = useState<string | null>(
    () => mockScenario?.toastMessage ?? null
  );
  const showToast = useCallback((message: string) => setToastMessage(message), []);

  // Auto-dismiss live toasts (keep mock-scenario toasts pinned for deterministic capture)
  useEffect(() => {
    if (!toastMessage || mockScenario?.toastMessage === toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 2500);
    return () => window.clearTimeout(timer);
  }, [toastMessage, mockScenario?.toastMessage]);

  // Shell navigation & filter state
  const [activeView, setActiveView] = useState<ActiveView>(
    () => mockScenario?.activeView ?? 'downloads'
  );
  const [statusFilter, setStatusFilter] = useState<StatusViewFilter>(
    () => mockScenario?.statusFilter ?? 'all'
  );
  const [searchQuery, setSearchQuery] = useState<string>(() => mockScenario?.searchQuery ?? '');
  const [sortField, setSortField] = useState<SortField | null>(
    () => mockScenario?.sortField ?? null
  );
  const [sortDirection, setSortDirection] = useState<SortDirection>(
    () => mockScenario?.sortDirection ?? 'desc'
  );

  // BG-06: auto-collapse sidebar below 1080px while preserving manual user override
  const [manualSidebarOverride, setManualSidebarOverride] = useState<boolean | null>(() => {
    if (mockScenario) return mockScenario.sidebarCollapsed;
    const stored =
      typeof window !== 'undefined' ? window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) : null;
    return stored === '1' ? true : stored === '0' ? false : null;
  });
  const [isCompactViewport, setIsCompactViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1080 : false
  );

  useEffect(() => {
    if (mockScenario || typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(max-width: 1079px)');
    const onChange = (e: MediaQueryListEvent) => {
      setIsCompactViewport(e.matches);
      setManualSidebarOverride(null);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [mockScenario]);

  const sidebarCollapsed =
    manualSidebarOverride !== null ? manualSidebarOverride : isCompactViewport;

  // Domain Hooks (all 57 IPC commands + 18 events encapsulated)
  const settingsHook = useSettings({ mockScenario, onToast: showToast });
  const dl = useDownloads({
    mockScenario,
    onToast: showToast,
    onDownloadCompleted: () => void settingsHook.refreshPartitions(),
  });
  const qs = useQueuesAndScheduler({
    mockScenario,
    downloads: dl.downloads,
    onToast: showToast,
    onReloadDownloads: dl.reloadDownloads,
  });
  const updater = useUpdater({ mockScenario, onToast: showToast });
  const grabber = useSiteGrabber({ mockScenario });

  // Transient UI modal states
  const [settingsScrollAnchor, setSettingsScrollAnchor] = useState<
    'top' | 'browser' | 'storage' | 'updates' | undefined
  >(() => mockScenario?.settingsScrollAnchor);
  const [grabberResetSignal, setGrabberResetSignal] = useState(0);
  const [isAddUrlOpen, setIsAddUrlOpen] = useState<boolean>(() => mockModal?.kind === 'add-url');
  const [isQueueAddMode, setIsQueueAddMode] = useState(false);
  const [manualFileInfo, setManualFileInfo] = useState<BrowserAddDownloadPayload | null>(() =>
    mockModal?.kind === 'file-info' ? mockModal.data : null
  );
  const [isBatchAddOpen, setIsBatchAddOpen] = useState<boolean>(
    () => mockModal?.kind === 'batch-add'
  );
  const [manualBatchUrls, setManualBatchUrls] = useState<string[]>(() =>
    mockModal?.kind === 'batch-add' ? mockModal.rawUrls : []
  );
  const [isNewQueueOpen, setIsNewQueueOpen] = useState<boolean>(
    () => mockModal?.kind === 'new-queue'
  );
  const [isBrowserSetupOpen, setIsBrowserSetupOpen] = useState<boolean>(
    () => mockModal?.kind === 'browser-setup'
  );
  const [speedLimiterTarget, setSpeedLimiterTarget] = useState<DownloadItem | null>(() => {
    if (mockModal?.kind !== 'speed-limiter') return null;
    return dl.downloads.find((d) => d.id === mockModal.downloadId) ?? dl.downloads[0] ?? null;
  });
  const [propertiesDownloadId, setPropertiesDownloadId] = useState<string | null>(() =>
    mockModal?.kind === 'properties' ? mockModal.download.id : null
  );
  const [speedLimiterSettings, setSpeedLimiterSettings] = useState<SpeedLimiterSettings>(() =>
    mockModal?.kind === 'speed-limiter'
      ? {
          speedLimit: mockModal.speedLimit,
          unit: mockModal.unit,
          alwaysOnStartup: true,
          enabled: true,
        }
      : readStoredSpeedLimiter()
  );
  const [deleteModalState, setDeleteModalState] = useState<{
    item?: DownloadItem;
    items?: DownloadItem[];
    initialDeleteFile: boolean;
    initialConfirmBeforeDeleting?: boolean;
  } | null>(() =>
    mockModal?.kind === 'delete-confirm'
      ? {
          items: mockModal.items,
          initialDeleteFile: mockModal.deleteFilesFromDisk,
          initialConfirmBeforeDeleting: mockModal.confirmBeforeDeleting,
        }
      : null
  );

  // First-run Browser Setup Wizard check (skipped in mock mode)
  useEffect(() => {
    if (mockScenario) return;
    if (window.localStorage.getItem(BROWSER_SETUP_DONE_KEY) === '1') return;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const status = await getBrowserIntegrationStatus();
        if (cancelled) return;
        if (status.bridge?.extension_connected) {
          window.localStorage.setItem(BROWSER_SETUP_DONE_KEY, '1');
          return;
        }
      } catch {
        // Show setup wizard if status check fails
      }
      if (!cancelled) setIsBrowserSetupOpen(true);
    }, 900);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [mockScenario]);

  // ENG-04: Clean Escape handler guarded by native <dialog open> check
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (document.querySelector('dialog[open]')) return;
      if (dl.selectedIds.size > 0) {
        dl.clearSelection();
        return;
      }
      if (dl.selectedId) dl.setSelectedId(undefined);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dl]);

  const filteredDownloads = useMemo(() => {
    return dl.downloads.filter((item) => {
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
  }, [dl.downloads, statusFilter, searchQuery]);

  const filteredQueueDownloads = useMemo(() => {
    const inQueue = dl.downloads.filter((d) => (d.queueId || 'main') === qs.activeQueueId);
    if (!searchQuery.trim()) return inQueue;
    const q = searchQuery.toLowerCase();
    return inQueue.filter(
      (d) =>
        d.fileName.toLowerCase().includes(q) ||
        d.url.toLowerCase().includes(q) ||
        d.domain.toLowerCase().includes(q)
    );
  }, [dl.downloads, qs.activeQueueId, searchQuery]);

  const handleCopyText = useCallback(
    async (value: string, successToast: string) => {
      try {
        await copyTextToClipboard(value).catch(() => navigator.clipboard.writeText(value));
        showToast(successToast);
      } catch {
        showToast('Clipboard copy failed');
      }
    },
    [showToast]
  );

  const handleCopyUrl = useCallback(
    (url: string) => handleCopyText(url, 'Download link copied to clipboard'),
    [handleCopyText]
  );

  const handleLimitSpeedClick = useCallback(
    (item: DownloadItem) => {
      if (settingsHook.settings.speedLimiterMode === 'global') {
        setActiveView('settings');
      } else {
        setSpeedLimiterTarget(item);
      }
    },
    [settingsHook.settings.speedLimiterMode]
  );

  const handleDeleteRequest = useCallback(
    (id: string, initialDeleteFile = false) => {
      const item = dl.downloads.find((d) => d.id === id);
      if (!item) return;
      if (!settingsHook.settings.confirmDeletePrompt) {
        void dl.deleteOne(id, settingsHook.settings.deleteFileFromDiskDefault || initialDeleteFile);
        return;
      }
      setDeleteModalState({
        item,
        initialDeleteFile: initialDeleteFile || settingsHook.settings.deleteFileFromDiskDefault,
      });
    },
    [dl, settingsHook.settings]
  );

  const handleBulkDeleteRequest = useCallback(
    (targets?: DownloadItem[], initialDeleteFile = false) => {
      const list = targets ?? dl.selectedDownloads;
      if (list.length === 0) return;
      if (!settingsHook.settings.confirmDeletePrompt) {
        void dl.bulkDelete(
          settingsHook.settings.deleteFileFromDiskDefault || initialDeleteFile,
          list
        );
        return;
      }
      setDeleteModalState({
        items: list,
        initialDeleteFile: initialDeleteFile || settingsHook.settings.deleteFileFromDiskDefault,
      });
    },
    [dl, settingsHook.settings]
  );

  const handleConfirmDeleteModal = useCallback(
    (deleteFile: boolean, dontShowAgain: boolean) => {
      if (!deleteModalState) return;
      if (dontShowAgain) {
        void settingsHook
          .patchAppSettings({
            confirmDeletePrompt: false,
            deleteFileFromDiskDefault: deleteFile,
          })
          .catch(() => {});
      }
      if (deleteModalState.items && deleteModalState.items.length > 0) {
        void dl.bulkDelete(deleteFile, deleteModalState.items);
      } else if (deleteModalState.item) {
        void dl.deleteOne(deleteModalState.item.id, deleteFile);
      }
      setDeleteModalState(null);
    },
    [deleteModalState, dl, settingsHook]
  );

  const handleDownloadGrabbedItem = useCallback(
    async (item: GrabbedSiteItem, downloadLater = false) => {
      let dest = '';
      try {
        dest = await getDefaultDestination({
          category: item.category,
          filename: item.filename,
          basePath: settingsHook.settings.defaultDownloadPath || null,
          categorySubfolders: settingsHook.settings.categorySubfolders,
        });
      } catch {
        dest = `${settingsHook.settings.defaultDownloadPath}\\${item.filename}`;
      }
      await dl.startDownload({
        url: item.url,
        filename: item.filename,
        category: item.category,
        destinationPath: dest,
        totalSize: item.size > 0 ? item.size : 0,
        segmentCount: settingsHook.settings.maxConnections,
        openFolderOnFinish: settingsHook.settings.openFolderOnFinishDefault,
        downloadLater,
        queueId: qs.activeQueueId,
      });
    },
    [dl, qs.activeQueueId, settingsHook.settings]
  );

  const handleGrabberBatchAction = useCallback(
    async (chosen: GrabbedSiteItem[], downloadLater: boolean) => {
      if (chosen.length === 0) return;
      for (const item of chosen) {
        await handleDownloadGrabbedItem(item, downloadLater);
      }
      grabber.clearSelection();
      showToast(
        downloadLater
          ? `Queued ${chosen.length} grabbed file${chosen.length === 1 ? '' : 's'}`
          : `Started ${chosen.length} grabbed download${chosen.length === 1 ? '' : 's'}`
      );
    },
    [grabber, handleDownloadGrabbedItem, showToast]
  );

  const bulkActions = useMemo(
    () => ({
      pause: (targets?: DownloadItem[]) => void dl.bulkPause(targets),
      resume: (targets?: DownloadItem[]) => void dl.bulkResume(targets),
      delete: (targets?: DownloadItem[]) => handleBulkDeleteRequest(targets),
      moveToQueue: (qid: string, ids?: string[]) => {
        const targetIds = ids ?? Array.from(dl.selectedIds);
        if (targetIds.length === 0) return;
        const qName = qs.queues.find((q) => q.id === qid)?.name;
        void dl.moveToQueue(targetIds, qid, qName);
      },
      canPause: dl.selectedDownloads.some(
        (d) => d.status === 'downloading' || d.status === 'queued'
      ),
      canResume: dl.selectedDownloads.some(
        (d) => d.status === 'paused' || d.status === 'error' || d.status === 'cancelled'
      ),
      canDelete: dl.selectedDownloads.length > 0,
    }),
    [dl, qs.queues, handleBulkDeleteRequest]
  );

  const activeFileInfoData = dl.incomingBrowserAdd ?? manualFileInfo;
  const isFileInfoOpen = Boolean(activeFileInfoData);
  const activeBatchUrls = dl.incomingBrowserBatch?.urls ?? manualBatchUrls;
  const isBatchOpen = isBatchAddOpen || Boolean(dl.incomingBrowserBatch);
  const isHeroOpen = Boolean(
    dl.selectedId && dl.activeSelectedItem && activeView === 'downloads'
  );
  const isQueueHeroOpen = Boolean(
    dl.selectedId &&
      dl.activeSelectedItem &&
      activeView === 'queues' &&
      (dl.activeSelectedItem.queueId || 'main') === qs.activeQueueId
  );

  const diskFullDriveLabel = useMemo(() => {
    if (mockModal?.kind === 'disk-full') return mockModal.driveLabel;
    const dest = dl.diskFullItem?.destinationPath;
    if (!dest) return undefined;
    const match = dest.match(/^([A-Za-z]:)/);
    if (!match) return undefined;
    const letter = match[1].toUpperCase();
    const found = settingsHook.partitions.find((p) => p.letter.toUpperCase() === letter);
    return found?.name?.trim() || `Drive ${letter}`;
  }, [mockModal, dl.diskFullItem, settingsHook.partitions]);

  const modalDefaultQueueId =
    activeView === 'scheduler'
      ? qs.schedulerSettings.targetQueueId || 'main'
      : activeView === 'queues'
        ? qs.activeQueueId
        : 'main';

  const visibleSelectedCount = useMemo(
    () => filteredDownloads.filter((d) => dl.selectedIds.has(d.id)).length,
    [filteredDownloads, dl.selectedIds]
  );

  const effectiveSidebarCounts = mockScenario?.sidebarCountsOverride
    ? {
        all: mockScenario.sidebarCountsOverride.all,
        downloading: mockScenario.sidebarCountsOverride.downloading,
        completed: mockScenario.sidebarCountsOverride.completed,
        paused: mockScenario.sidebarCountsOverride.paused,
        queued: mockScenario.sidebarCountsOverride.queued,
      }
    : dl.statusCounts;

  const effectiveQueueBadge =
    mockScenario?.sidebarCountsOverride?.queuesBadge ?? dl.queueCount;

  const showUpdateBanner = Boolean(
    (mockScenario ? mockScenario.showUpdateBanner : true) &&
      updater.updateState?.info &&
      !updater.updateState.dismissed
  );

  const showUpdateNotice = Boolean(
    updater.updateState?.info &&
      !updater.updateState.dismissed &&
      (mockScenario?.showUpdateNotice ||
        (updater.updateState.phase === 'available' &&
          activeView !== 'settings' &&
          !updater.isInstallDialogOpen &&
          !updater.isNotesDialogOpen))
  );

  const queueCountsOverride =
    mockScenario?.slug === 'rheow-02a-queues-running' ||
    mockScenario?.slug === 'rheow-02b-queues-idle'
      ? { main: 2, games: 1, courses: 3 }
      : undefined;

  return (
    <div className="flex h-full w-full overflow-hidden bg-bg-canvas text-text-primary font-sans antialiased">
      {/* Left Navigation Sidebar */}
      <Sidebar
        activeView={activeView}
        statusFilter={statusFilter}
        onSelectDownloadsStatus={(status) => {
          setStatusFilter(status);
          setActiveView('downloads');
          dl.clearSelection();
        }}
        onSelectView={(view) => {
          if (view !== 'settings') {
            setSettingsScrollAnchor(mockScenario?.settingsScrollAnchor);
          } else {
            setSettingsScrollAnchor(mockScenario?.settingsScrollAnchor ?? 'top');
          }
          setActiveView(view);
          dl.clearSelection();
        }}
        statusCounts={effectiveSidebarCounts}
        queueCount={effectiveQueueBadge}
        schedulerEnabled={qs.schedulerSettings.enabled}
        collapsed={sidebarCollapsed}
        partitions={settingsHook.partitions}
        onOpenDownloadsFolder={() => {
          if (settingsHook.settings.defaultDownloadPath) {
            void openFolder(settingsHook.settings.defaultDownloadPath);
          }
        }}
        onToggleCollapse={() => {
          const next = !sidebarCollapsed;
          setManualSidebarOverride(next);
          window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? '1' : '0');
        }}
      />

      {/* Right Workspace Column */}
      <div className="relative flex-1 flex flex-col min-w-0 min-h-0 bg-bg-canvas">
        <Header
          activeView={activeView}
          statusFilter={statusFilter}
          visibleCount={filteredDownloads.length}
          isAllPaused={dl.isAllPaused}
          onTogglePauseResumeAll={() => void dl.togglePauseResumeAll()}
          onAddClick={() => {
            setIsQueueAddMode(activeView === 'scheduler' || activeView === 'queues');
            setIsAddUrlOpen(true);
          }}
          onAddBatchClick={() => {
            setManualBatchUrls([]);
            setIsBatchAddOpen(true);
          }}
          onAddToQueueClick={() => {
            setIsQueueAddMode(true);
            setIsAddUrlOpen(true);
          }}
          onNewQueueClick={() => setIsNewQueueOpen(true)}
          onStopAllQueuesClick={() => void qs.stopAll()}
          hasActiveQueues={qs.hasActiveQueues}
          schedulerEnabled={qs.schedulerSettings.enabled}
          onToggleScheduler={(enabled) =>
            void qs.saveScheduler({ ...qs.schedulerSettings, enabled }, true)
          }
          onRunSchedulerNow={() =>
            void qs.startQueueById(qs.schedulerSettings.targetQueueId || 'main')
          }
          grabberCount={grabber.items.length}
          grabberSelectedCount={grabber.selectedIds.size}
          onClearGrabber={grabber.clearResults}
          onNewGrabClick={() => {
            grabber.clearResults();
            setGrabberResetSignal((n) => n + 1);
          }}
          onDownloadGrabberSelected={() => {
            const chosen = grabber.items.filter((i) => grabber.selectedIds.has(i.id));
            void handleGrabberBatchAction(chosen, false);
          }}
          onOpenAppDataFolder={() => void openAppDataFolder()}
          onResetSettingsDefaults={() => void settingsHook.resetToDefaults()}
        />

        <main className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          {activeView === 'settings' ? (
            <div className="flex-1 flex flex-col min-w-0 min-h-0 px-6 overflow-hidden">
              <SettingsView
                settings={settingsHook.settings}
                onSave={settingsHook.saveAppSettings}
                onOpenBrowserSetup={() => setIsBrowserSetupOpen(true)}
                updateState={updater.updateState}
                onCheckUpdate={() => void updater.checkForUpdates(true)}
                onDownloadUpdate={() => void updater.startDownloadUpdate()}
                onInstallUpdate={() => void updater.requestInstallUpdate(false)}
                onSaveUpdaterSettings={updater.updateUpdaterSettings}
                onViewCurrentNotes={() => void updater.openCurrentNotes()}
                browserStatus={settingsHook.browserStatus}
                onRefreshBrowserStatus={async () => {
                  await settingsHook.refreshBrowserStatus();
                }}
                initialExpandedDisclosures={mockScenario?.settingsExpanded}
                scrollAnchor={settingsScrollAnchor}
                mockHiddenSections={mockScenario?.settingsHiddenSections}
                updateSpeedHint={
                  mockScenario?.slug === 'rheow-05b-settings-browser-offline-update-68'
                    ? '6.2 MB/s · ~2s left'
                    : undefined
                }
              />
            </div>
          ) : (
            <div
              className={`flex-1 flex flex-col px-6 pb-6 min-w-0 min-h-0 overflow-hidden ${
                activeView === 'downloads'
                  ? 'gap-[18px] pt-[70px]'
                  : activeView === 'scheduler' || activeView === 'grabber'
                    ? 'gap-4 pt-[72px]'
                    : 'gap-4 pt-[70px]'
              }`}
            >
              {showUpdateBanner && updater.updateState && (
                <UpdateBanner
                  state={updater.updateState}
                  onInstall={() => void updater.requestInstallUpdate(false)}
                  onDismiss={updater.dismissCurrentUpdate}
                />
              )}

              {activeView === 'queues' ? (
                <QueuesView
                  queues={qs.queues}
                  activeQueueId={qs.activeQueueId}
                  onSelectQueue={(qid) => {
                    qs.setActiveQueueId(qid);
                    dl.clearSelection();
                  }}
                  onDeleteQueue={(qid) => void qs.removeQueue(qid)}
                  onStartQueue={(qid) => void qs.startQueueById(qid)}
                  onPauseQueue={(qid) => void qs.pauseQueueById(qid)}
                  onUpdateQueue={(qid, patch) => void qs.patchQueue(qid, patch)}
                  onAddToQueue={() => {
                    setIsQueueAddMode(true);
                    setIsAddUrlOpen(true);
                  }}
                  downloads={dl.downloads}
                  selectedId={dl.selectedId}
                  onSelectItem={(item) =>
                    dl.setSelectedId((prev) => (prev === item.id ? undefined : item.id))
                  }
                  onViewDetails={(item) => setPropertiesDownloadId(item.id)}
                  onPauseToggle={(id) => void dl.togglePause(id)}
                  onCancel={(id) => void dl.cancelOne(id)}
                  onOpenFolder={(p) => void openFolder(p)}
                  onOpenFile={(p) => void openFile(p)}
                  onDelete={handleDeleteRequest}
                  onRedownload={(id) => void dl.redownloadOne(id)}
                  onRefreshLink={(item) => {
                    dl.setRefreshModalItem(item);
                    dl.setExpiredPrompt(null);
                  }}
                  onLimitSpeed={handleLimitSpeedClick}
                  onCopyUrl={(url) => void handleCopyUrl(url)}
                  onMoveToQueue={(ids, qid) => {
                    const qName = qs.queues.find((q) => q.id === qid)?.name;
                    void dl.moveToQueue(ids, qid, qName);
                  }}
                  selectedIds={dl.selectedIds}
                  onToggleSelect={dl.toggleSelect}
                  onToggleSelectAll={() => dl.toggleSelectAll(filteredQueueDownloads)}
                  bulkActions={bulkActions}
                  heroSlot={
                    <AnimatePresence initial={false}>
                      {isQueueHeroOpen && dl.activeSelectedItem && (
                        <motion.div
                          key="queue-hero-card"
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={resolveMotionTransition(springDefault)}
                          className="overflow-hidden shrink-0"
                        >
                          <HeroActiveCard
                            item={dl.activeSelectedItem}
                            maxConnections={settingsHook.settings.maxConnections}
                            speedLimiterMode={settingsHook.settings.speedLimiterMode}
                            globalSpeedLimitKb={settingsHook.settings.globalSpeedLimitKb}
                            enableSpeedLimiterOnStartup={
                              settingsHook.settings.enableSpeedLimiterOnStartup
                            }
                            isGlobalCapLive={settingsHook.isGlobalCapLive}
                            onPauseToggle={(id) => void dl.togglePause(id)}
                            onOpenFile={(p) => void openFile(p)}
                            onOpenFolder={(p) => void openFolder(p)}
                            onLimitSpeedClick={() => {
                              if (dl.activeSelectedItem) {
                                handleLimitSpeedClick(dl.activeSelectedItem);
                              }
                            }}
                            onClose={() => dl.setSelectedId(undefined)}
                            onRefreshLink={(item) => {
                              dl.setRefreshModalItem(item);
                              dl.setExpiredPrompt(null);
                            }}
                            onCheckResumeSupport={async (id) => {
                              await dl.checkResume(id);
                            }}
                            onViewDetails={(item) => setPropertiesDownloadId(item.id)}
                          />
                        </motion.div>
                      )}
                    </AnimatePresence>
                  }
                  searchQuery={searchQuery}
                  onSearchChange={setSearchQuery}
                  sortField={sortField}
                  sortDirection={sortDirection}
                  onSortChange={(f, d) => {
                    setSortField(f);
                    setSortDirection(d);
                  }}
                  queueCountsOverride={queueCountsOverride}
                />
              ) : activeView === 'scheduler' ? (
                <SchedulerView
                  settings={qs.schedulerSettings}
                  queueDetails={qs.queueDetails}
                  queues={qs.queues}
                  queuedDownloads={dl.downloads.filter((d) => d.status === 'queued')}
                  onSaveSettings={qs.saveScheduler}
                  onStartQueue={(qid) => void qs.startQueueById(qid)}
                  onPauseQueue={(qid) => void qs.pauseQueueById(qid)}
                  onResumeDownload={(id) => void dl.togglePause(id)}
                  onStartDownloadNow={(id) => void dl.resumeOne(id)}
                  onCancelDownload={(id) => void dl.cancelOne(id)}
                  onOpenFolder={(p) => void openFolder(p)}
                  onOpenAddModal={() => {
                    setIsQueueAddMode(true);
                    setIsAddUrlOpen(true);
                  }}
                  showTargetQueueSelector={qs.queues.length > 1}
                  initialTimePickerOpen={mockScenario?.timePickerOpen ?? null}
                  initialSavedIndicator={mockScenario?.schedulerSavedIndicator ?? false}
                />
              ) : activeView === 'grabber' ? (
                <SiteGrabberView
                  items={grabber.items}
                  selectedIds={grabber.selectedIds}
                  progress={grabber.progress}
                  onStartScan={grabber.startScan}
                  onStopScan={grabber.stopScan}
                  onToggleSelect={grabber.toggleSelect}
                  onToggleSelectAll={grabber.toggleSelectAll}
                  onDownloadItem={(item) => handleDownloadGrabbedItem(item, false)}
                  onDownloadSelected={(items) => void handleGrabberBatchAction(items, false)}
                  onQueueSelected={(items) => void handleGrabberBatchAction(items, true)}
                  resetSignal={grabberResetSignal}
                  initialUrl={mockScenario?.grabber.urlInput}
                  initialMaxDepth={mockScenario?.grabber.maxDepth}
                  initialFilters={mockScenario?.grabber.activeFilters}
                  progressPercent={mockScenario?.grabber.progressPercent}
                />
              ) : (
                <>
                  <AnimatePresence initial={false}>
                    {isHeroOpen && dl.activeSelectedItem && (
                      <motion.div
                        key="hero-card"
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={resolveMotionTransition(springDefault)}
                        className="overflow-hidden shrink-0"
                      >
                        <HeroActiveCard
                          item={dl.activeSelectedItem}
                          maxConnections={settingsHook.settings.maxConnections}
                          speedLimiterMode={settingsHook.settings.speedLimiterMode}
                          globalSpeedLimitKb={settingsHook.settings.globalSpeedLimitKb}
                          enableSpeedLimiterOnStartup={
                            settingsHook.settings.enableSpeedLimiterOnStartup
                          }
                          isGlobalCapLive={settingsHook.isGlobalCapLive}
                          onPauseToggle={(id) => void dl.togglePause(id)}
                          onOpenFile={(p) => void openFile(p)}
                          onOpenFolder={(p) => void openFolder(p)}
                          onLimitSpeedClick={() => {
                            if (dl.activeSelectedItem) {
                              handleLimitSpeedClick(dl.activeSelectedItem);
                            }
                          }}
                          onClose={() => dl.setSelectedId(undefined)}
                          onRefreshLink={(item) => {
                            dl.setRefreshModalItem(item);
                            dl.setExpiredPrompt(null);
                          }}
                          onCheckResumeSupport={async (id) => {
                            await dl.checkResume(id);
                          }}
                          onViewDetails={(item) => setPropertiesDownloadId(item.id)}
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <FilterToolbar
                    searchQuery={searchQuery}
                    onSearchChange={setSearchQuery}
                    sortField={sortField}
                    sortDirection={sortDirection}
                    onSortChange={(f, d) => {
                      setSortField(f);
                      setSortDirection(d);
                    }}
                    selectionCount={visibleSelectedCount}
                    allSelected={
                      filteredDownloads.length > 0 &&
                      filteredDownloads.every((d) => dl.selectedIds.has(d.id))
                    }
                    someSelected={filteredDownloads.some((d) => dl.selectedIds.has(d.id))}
                    onToggleSelectAll={() => dl.toggleSelectAll(filteredDownloads)}
                    onClearSelection={dl.clearSelection}
                    queues={qs.queues}
                    bulkActions={bulkActions}
                  />

                  <DownloadTable
                    items={filteredDownloads}
                    selectedId={dl.selectedId}
                    onSelectItem={(item) =>
                      dl.setSelectedId((prev) => (prev === item.id ? undefined : item.id))
                    }
                    onViewDetails={(item) => setPropertiesDownloadId(item.id)}
                    onPauseToggle={(id) => void dl.togglePause(id)}
                    onCancel={(id) => void dl.cancelOne(id)}
                    onOpenFolder={(p) => void openFolder(p)}
                    onOpenFile={(p) => void openFile(p)}
                    onRedownload={(id) => void dl.redownloadOne(id)}
                    onRefreshLink={(item) => {
                      dl.setRefreshModalItem(item);
                      dl.setExpiredPrompt(null);
                    }}
                    onLimitSpeed={handleLimitSpeedClick}
                    onCopyUrl={(url) => void handleCopyUrl(url)}
                    onMoveToQueue={(ids, qid) => {
                      const qName = qs.queues.find((q) => q.id === qid)?.name;
                      void dl.moveToQueue(ids, qid, qName);
                    }}
                    queues={qs.queues}
                    onDelete={handleDeleteRequest}
                    selectedIds={dl.selectedIds}
                    onToggleSelect={dl.toggleSelect}
                    onToggleSelectAll={() => dl.toggleSelectAll(filteredDownloads)}
                    bulkActions={bulkActions}
                    searchQuery={searchQuery}
                    onClearSearch={() => setSearchQuery('')}
                    sortField={sortField}
                    sortDirection={sortDirection}
                    onSortChange={(f, d) => {
                      setSortField(f);
                      setSortDirection(d);
                    }}
                    initialContextMenu={mockScenario?.contextMenu ?? null}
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

      {/* 13 Transient Top-Layer Modals */}
      <AddUrlModal
        isOpen={isAddUrlOpen}
        initialUrl={mockModal?.kind === 'add-url' ? mockModal.initialUrl : undefined}
        initialUseAuth={mockModal?.kind === 'add-url' ? mockModal.useAuth : undefined}
        initialUsername={mockModal?.kind === 'add-url' ? mockModal.username : undefined}
        initialPassword={mockModal?.kind === 'add-url' ? mockModal.password : undefined}
        initialError={mockModal?.kind === 'add-url' ? mockModal.error : undefined}
        onClose={() => {
          setIsAddUrlOpen(false);
          setIsQueueAddMode(false);
        }}
        onSubmit={(params) => {
          setIsAddUrlOpen(false);
          setManualFileInfo({
            url: params.url,
            username: params.username,
            password: params.password,
          });
        }}
      />

      <DownloadFileInfoModal
        isOpen={isFileInfoOpen}
        isQueueMode={isQueueAddMode}
        defaultSegmentCount={settingsHook.settings.maxConnections}
        defaultDownloadPath={settingsHook.settings.defaultDownloadPath}
        categorySubfolders={settingsHook.settings.categorySubfolders}
        connectionTimeoutSeconds={settingsHook.settings.connectionTimeoutSeconds}
        openFolderOnFinishDefault={settingsHook.settings.openFolderOnFinishDefault}
        queues={qs.queues}
        defaultQueueId={modalDefaultQueueId}
        partitions={settingsHook.partitions}
        initialData={activeFileInfoData}
        initialCategoryLabel={
          mockModal?.kind === 'file-info' ? mockModal.categoryLabel : undefined
        }
        initialProbing={mockModal?.kind === 'file-info' ? mockModal.probing : undefined}
        initialSupportsRange={
          mockModal?.kind === 'file-info' ? mockModal.supportsRange : undefined
        }
        initialSizeUnknown={mockModal?.kind === 'file-info' ? mockModal.sizeUnknown : undefined}
        initialOpenFolderOnFinish={
          mockModal?.kind === 'file-info' ? mockModal.openFolderOnFinish : undefined
        }
        initialDiskWarning={mockModal?.kind === 'file-info' ? mockModal.diskWarning : undefined}
        onClose={() => {
          setManualFileInfo(null);
          dl.clearIncomingBrowserAdd();
          setIsQueueAddMode(false);
        }}
        onStartDownload={async (params) => {
          await dl.startDownload({
            ...params,
            pageUrl: activeFileInfoData?.pageUrl ?? null,
          });
        }}
      />

      <BatchAddModal
        isOpen={isBatchOpen}
        initialUrls={activeBatchUrls}
        initialReferer={dl.incomingBrowserBatch?.referer ?? null}
        initialStep={mockModal?.kind === 'batch-add' ? mockModal.step : undefined}
        initialSaveFolder={mockModal?.kind === 'batch-add' ? mockModal.saveFolder : undefined}
        initialItems={mockModal?.kind === 'batch-add' ? mockModal.items : undefined}
        defaultDownloadPath={settingsHook.settings.defaultDownloadPath}
        categorySubfolders={settingsHook.settings.categorySubfolders}
        connectionTimeoutSeconds={settingsHook.settings.connectionTimeoutSeconds}
        defaultSegmentCount={settingsHook.settings.maxConnections}
        queues={qs.queues}
        defaultQueueId={modalDefaultQueueId}
        showQueueSelector={qs.queues.length > 1}
        onClose={() => {
          setIsBatchAddOpen(false);
          setManualBatchUrls([]);
          dl.clearIncomingBrowserBatch();
        }}
        onConfirmBatch={(items, startImmediately, queueId, referer?: string | null) =>
          dl.confirmBatchDownloads(
            items,
            startImmediately,
            queueId,
            settingsHook.settings,
            referer ?? dl.incomingBrowserBatch?.referer ?? null
          )
        }
      />

      <NewQueueModal
        isOpen={isNewQueueOpen}
        initialName={mockModal?.kind === 'new-queue' ? mockModal.name : undefined}
        initialMaxConcurrent={
          mockModal?.kind === 'new-queue' ? mockModal.maxConcurrent : undefined
        }
        initialAutoStart={mockModal?.kind === 'new-queue' ? mockModal.autoStart : undefined}
        initialDownloadOrder={
          mockModal?.kind === 'new-queue' ? mockModal.downloadOrder : undefined
        }
        onClose={() => setIsNewQueueOpen(false)}
        onCreate={async (params) => {
          await qs.createNewQueue(params);
          setActiveView('queues');
        }}
      />

      <SpeedLimiterModal
        isOpen={Boolean(speedLimiterTarget)}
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
        hasActiveLimit={
          mockModal?.kind === 'speed-limiter'
            ? mockModal.hasActiveLimit
            : Boolean(speedLimiterTarget?.speedLimitKb && speedLimiterTarget.speedLimitKb > 0)
        }
        onClose={() => setSpeedLimiterTarget(null)}
        onApply={async (next, removeLimit) => {
          setSpeedLimiterSettings(next);
          window.localStorage.setItem(SPEED_LIMITER_STORAGE_KEY, JSON.stringify(next));
          const targetId = speedLimiterTarget?.id || dl.selectedId;
          if (!targetId) return;
          const limitKb = removeLimit
            ? null
            : next.unit === 'MBytes/sec'
              ? Math.round(next.speedLimit * 1024)
              : Math.round(next.speedLimit);
          await dl.updateSpeedLimit(
            targetId,
            limitKb,
            removeLimit ? undefined : `${next.speedLimit} ${next.unit}`
          );
        }}
      />

      <DeleteConfirmationModal
        isOpen={Boolean(deleteModalState)}
        item={deleteModalState?.item ?? null}
        items={deleteModalState?.items}
        defaultDeleteFile={deleteModalState?.initialDeleteFile ?? false}
        defaultConfirmBeforeDeleting={deleteModalState?.initialConfirmBeforeDeleting ?? true}
        onClose={() => setDeleteModalState(null)}
        onConfirm={handleConfirmDeleteModal}
      />

      <DiskFullModal
        isOpen={Boolean(dl.diskFullItem)}
        item={dl.diskFullItem}
        driveLabel={diskFullDriveLabel}
        onClose={() => dl.setDiskFullItem(null)}
        onResume={(id) => dl.resumeOne(id)}
      />

      <BrowserSetupModal
        isOpen={isBrowserSetupOpen}
        initialStep={mockModal?.kind === 'browser-setup' ? mockModal.step : undefined}
        initialBrowserName={mockModal?.kind === 'browser-setup' ? mockModal.browserName : undefined}
        initialExtensionsUrl={
          mockModal?.kind === 'browser-setup' ? mockModal.extensionsUrl : undefined
        }
        initialExtensionPath={
          mockModal?.kind === 'browser-setup' ? mockModal.extensionPath : undefined
        }
        initialExtensionVersion={
          mockModal?.kind === 'browser-setup' ? mockModal.extensionVersion : undefined
        }
        onClose={() => {
          window.localStorage.setItem(BROWSER_SETUP_DONE_KEY, '1');
          setIsBrowserSetupOpen(false);
          void settingsHook.refreshBrowserStatus();
        }}
      />

      <RefreshLinkModal
        isOpen={Boolean(dl.refreshModalItem)}
        item={dl.refreshModalItem}
        connectionTimeoutSeconds={settingsHook.settings.connectionTimeoutSeconds}
        incomingBrowserAdd={dl.incomingBrowserForRefresh}
        onClearIncomingBrowserAdd={dl.clearIncomingBrowserForRefresh}
        initialState={
          mockModal?.kind === 'refresh-link'
            ? {
                state: mockModal.state,
                sourcePage: mockModal.sourcePage,
                freshUrl: mockModal.freshUrl,
                capturedFromBrowser: mockModal.capturedFromBrowser,
                probedSize: mockModal.probedSize,
                supportsRange: mockModal.supportsRange,
                errorMessage: mockModal.errorMessage,
              }
            : undefined
        }
        onClose={() => {
          dl.setRefreshModalItem(null);
          dl.clearIncomingBrowserForRefresh();
        }}
        onSuccess={(updatedItem) => {
          dl.applyRefreshedLinkLocal(updatedItem.id, {
            url: updatedItem.url,
            cookie: updatedItem.cookie,
            referer: updatedItem.referer,
            status: updatedItem.status ?? 'downloading',
            totalSize: updatedItem.totalSize,
            downloadedSize: updatedItem.downloadedSize,
            progressPercentage: updatedItem.progressPercentage,
            eTag: updatedItem.eTag,
            lastModified: updatedItem.lastModified,
            supportsRange: updatedItem.supportsRange,
          });
          showToast(`Updated address for '${updatedItem.fileName}'`);
        }}
      />

      <LinkExpiredPromptModal
        isOpen={Boolean(dl.expiredPrompt)}
        item={dl.expiredPrompt?.item ?? null}
        errorMessage={dl.expiredPrompt?.errorMessage}
        onRefreshClick={(item) => {
          dl.setExpiredPrompt(null);
          dl.setRefreshModalItem(item);
        }}
        onRetry={(id) => {
          void dl.togglePause(id);
          dl.setExpiredPrompt(null);
        }}
        onDismiss={() => dl.setExpiredPrompt(null)}
      />

      <ShutdownCountdownModal
        isOpen={Boolean(qs.shutdownCountdown)}
        action={qs.shutdownCountdown?.action ?? 'shutdown'}
        initialSeconds={qs.shutdownCountdown?.seconds ?? 60}
        queueName={mockModal?.kind === 'shutdown-countdown' ? mockModal.queueName : undefined}
        completedCount={
          mockModal?.kind === 'shutdown-countdown' ? mockModal.completedCount : undefined
        }
        freezeCountdown={Boolean(mockScenario)}
        onCancel={() => void qs.cancelCountdown()}
        onExecuteNow={() => void qs.executeCountdownNow()}
      />

      <UpdateInstallDialog
        isOpen={updater.isInstallDialogOpen}
        state={updater.updateState}
        onClose={() => updater.setIsInstallDialogOpen(false)}
        onConfirm={() => void updater.confirmPauseAndInstall()}
      />

      {showUpdateNotice && updater.updateState && (
        <UpdateNotice
          state={updater.updateState}
          onOpen={() => {
            setSettingsScrollAnchor('updates');
            setActiveView('settings');
          }}
          onDismiss={updater.dismissCurrentUpdate}
        />
      )}

      <UpdateNotesDialog
        isOpen={updater.isNotesDialogOpen}
        version={updater.notesVersion}
        notes={updater.notesContent}
        onClose={updater.closeNotesDialog}
      />

      {(() => {
        const propertiesItem = propertiesDownloadId
          ? (dl.downloads.find((d) => d.id === propertiesDownloadId) ??
            (mockModal?.kind === 'properties' && mockModal.download.id === propertiesDownloadId
              ? mockModal.download
              : null))
          : null;
        const propertiesQueueName =
          qs.queues.find((q) => q.id === (propertiesItem?.queueId || 'main'))?.name ??
          'Main Queue';

        return (
          <PropertiesModal
            isOpen={Boolean(propertiesItem)}
            item={propertiesItem}
            queueName={propertiesQueueName}
            maxConnections={settingsHook.settings.maxConnections}
            speedLimiterMode={settingsHook.settings.speedLimiterMode}
            globalSpeedLimitKb={settingsHook.settings.globalSpeedLimitKb}
            enableSpeedLimiterOnStartup={settingsHook.settings.enableSpeedLimiterOnStartup}
            isGlobalCapLive={settingsHook.isGlobalCapLive}
            initialScrollToBottom={
              mockModal?.kind === 'properties' ? mockModal.scrollToBottom : false
            }
            onClose={() => setPropertiesDownloadId(null)}
            onCopyText={(val, toastMsg) => void handleCopyText(val, toastMsg)}
            onOpenFolder={(p) => void openFolder(p)}
            onOpenFile={(p) => void openFile(p)}
            onPauseToggle={(id) => void dl.togglePause(id)}
            onRetry={(id) => void dl.togglePause(id)}
            onRefreshLink={(item) => {
              dl.setRefreshModalItem(item);
              dl.setExpiredPrompt(null);
            }}
            onLimitSpeed={handleLimitSpeedClick}
            onCheckResumeSupport={(id) => dl.checkResume(id)}
            onUpdateDescription={(id, desc) => dl.updateDescription(id, desc)}
          />
        );
      })()}

      {/* Floating Bottom-Center Toast Pill (`01F`) */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={resolveMotionTransition(springSnappy)}
            className="rheow-popover-glass fixed bottom-6 left-1/2 -translate-x-1/2 z-50 h-[34px] px-[14px] text-text-primary text-[12px] font-medium rounded-full flex items-center gap-2 select-none pointer-events-none"
          >
            <Check size={13} strokeWidth={2.2} className="text-status-success shrink-0" aria-hidden="true" />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default App;
