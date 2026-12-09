import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  addAndStartDownload,
  cancelDownload,
  checkResumeSupport,
  deleteDownload,
  getAllDownloads,
  moveDownloadsToQueue,
  onNativeEvent,
  pauseAllDownloads,
  pauseDownload,
  redownload,
  resumeAllDownloads,
  resumeDownload,
  resumeDownloads,
  setDownloadSpeedLimit,
} from '../lib/native-bridge';
import type { MockScenario } from '../lib/mock-bridge';
import type {
  AddDownloadParams,
  BatchDownloadItem,
  BrowserAddBatchPayload,
  BrowserAddDownloadPayload,
  DiskFullPayload,
  DownloadItem,
  DownloadStatus,
} from '../types/download';
import {
  extractDomainFromUrl,
  mapDownloadRecordToItem,
  mapSegmentDtoToSegment,
  normalizeDownloadCategory,
  normalizeDownloadStatus,
} from '../types/download';
import type { RheowSettings } from '../types/settings';

export interface StatusCounts {
  all: number;
  downloading: number;
  completed: number;
  paused: number;
  queued: number;
}

export interface ExpiredPromptState {
  item: DownloadItem;
  errorMessage: string;
}

export interface UseDownloadsOptions {
  mockScenario?: MockScenario | null;
  onToast?: (message: string) => void;
}

export interface UseDownloadsResult {
  downloads: DownloadItem[];
  setDownloads: React.Dispatch<React.SetStateAction<DownloadItem[]>>;
  selectedId: string | undefined;
  setSelectedId: React.Dispatch<React.SetStateAction<string | undefined>>;
  selectedIds: Set<string>;
  setSelectedIds: React.Dispatch<React.SetStateAction<Set<string>>>;
  activeSelectedItem: DownloadItem | undefined;
  selectedDownloads: DownloadItem[];
  statusCounts: StatusCounts;
  queueCount: number;
  /** Derived directly from active/paused download states (never drifts out of sync). */
  isAllPaused: boolean;
  diskFullItem: DiskFullPayload | null;
  setDiskFullItem: React.Dispatch<React.SetStateAction<DiskFullPayload | null>>;
  expiredPrompt: ExpiredPromptState | null;
  setExpiredPrompt: React.Dispatch<React.SetStateAction<ExpiredPromptState | null>>;
  refreshModalItem: DownloadItem | null;
  setRefreshModalItem: React.Dispatch<React.SetStateAction<DownloadItem | null>>;
  incomingBrowserAdd: BrowserAddDownloadPayload | null;
  clearIncomingBrowserAdd: () => void;
  incomingBrowserBatch: BrowserAddBatchPayload | null;
  clearIncomingBrowserBatch: () => void;
  incomingBrowserForRefresh: BrowserAddDownloadPayload | null;
  clearIncomingBrowserForRefresh: () => void;
  reloadDownloads: () => Promise<void>;
  startDownload: (params: AddDownloadParams) => Promise<DownloadItem | null>;
  confirmBatchDownloads: (
    items: BatchDownloadItem[],
    startImmediately: boolean,
    queueId: string,
    settings: RheowSettings
  ) => Promise<void>;
  togglePause: (id: string) => Promise<void>;
  pauseOne: (id: string) => Promise<void>;
  resumeOne: (id: string) => Promise<void>;
  cancelOne: (id: string) => Promise<void>;
  deleteOne: (id: string, deleteFile?: boolean) => Promise<void>;
  redownloadOne: (id: string) => Promise<void>;
  checkResume: (id: string) => Promise<boolean>;
  updateSpeedLimit: (
    id: string,
    speedLimitKb: number | null,
    label?: string
  ) => Promise<void>;
  moveToQueue: (ids: string[], queueId: string, queueName?: string) => Promise<void>;
  bulkPause: (targets?: DownloadItem[]) => Promise<void>;
  bulkResume: (targets?: DownloadItem[]) => Promise<void>;
  bulkDelete: (deleteFile?: boolean, targets?: DownloadItem[]) => Promise<void>;
  togglePauseResumeAll: () => Promise<void>;
  toggleSelect: (id: string) => void;
  toggleSelectAll: (visibleList: DownloadItem[]) => void;
  clearSelection: () => void;
  setOpenFolderOnFinishLocal: (id: string, checked: boolean) => void;
  applyRefreshedLinkLocal: (
    id: string,
    patch: { url: string; cookie?: string; referer?: string; status?: DownloadStatus }
  ) => void;
}

export function useDownloads(options: UseDownloadsOptions = {}): UseDownloadsResult {
  const { mockScenario = null, onToast } = options;

  const [downloads, setDownloads] = useState<DownloadItem[]>(() =>
    mockScenario ? mockScenario.downloads : []
  );
  const [selectedId, setSelectedId] = useState<string | undefined>(() =>
    mockScenario ? mockScenario.selectedId : undefined
  );
  const [rawSelectedIds, setSelectedIds] = useState<Set<string>>(() =>
    mockScenario ? new Set(mockScenario.selectedIds) : new Set()
  );

  const [diskFullItem, setDiskFullItem] = useState<DiskFullPayload | null>(() =>
    mockScenario?.openModal?.kind === 'disk-full' ? mockScenario.openModal.payload : null
  );
  const [expiredPrompt, setExpiredPrompt] = useState<ExpiredPromptState | null>(() =>
    mockScenario?.openModal?.kind === 'link-expired'
      ? {
          item: mockScenario.openModal.download,
          errorMessage: mockScenario.openModal.errorMessage,
        }
      : null
  );
  const [refreshModalItem, setRefreshModalItem] = useState<DownloadItem | null>(() =>
    mockScenario?.openModal?.kind === 'refresh-link' ? mockScenario.openModal.download : null
  );
  const [incomingBrowserAdd, setIncomingBrowserAdd] =
    useState<BrowserAddDownloadPayload | null>(() =>
      mockScenario?.openModal?.kind === 'file-info' ? mockScenario.openModal.data : null
    );
  const [incomingBrowserBatch, setIncomingBrowserBatch] =
    useState<BrowserAddBatchPayload | null>(() =>
      mockScenario?.openModal?.kind === 'batch-add'
        ? { urls: mockScenario.openModal.rawUrls }
        : null
    );
  const [incomingBrowserForRefresh, setIncomingBrowserForRefresh] =
    useState<BrowserAddDownloadPayload | null>(null);

  const downloadsRef = useRef<DownloadItem[]>(downloads);
  const refreshModalItemRef = useRef<DownloadItem | null>(refreshModalItem);

  useEffect(() => {
    downloadsRef.current = downloads;
  }, [downloads]);

  useEffect(() => {
    refreshModalItemRef.current = refreshModalItem;
  }, [refreshModalItem]);

  const reloadDownloads = useCallback(async (): Promise<void> => {
    try {
      const records = await getAllDownloads();
      setDownloads(records.map(mapDownloadRecordToItem));
    } catch (error) {
      console.warn('SQLite initial load error:', error);
    }
  }, []);

  // Initial load from Tauri backend (skipped when pinned to a mock scenario)
  useEffect(() => {
    if (mockScenario) return;
    let disposed = false;
    getAllDownloads()
      .then((records) => {
        if (!disposed) setDownloads(records.map(mapDownloadRecordToItem));
      })
      .catch((error) => {
        console.warn('SQLite initial load error:', error);
      });
    return () => {
      disposed = true;
    };
  }, [mockScenario]);

  // Subscribe to all 8 download-domain Tauri events
  useEffect(() => {
    const unlistenPromises = [
      onNativeEvent('download-progress', (payload) => {
        const mappedSegments = Array.isArray(payload.segments)
          ? payload.segments.map(mapSegmentDtoToSegment)
          : [];
        setDownloads((prev) =>
          prev.map((item) => {
            if (item.id !== payload.id) return item;
            return {
              ...item,
              totalSize: payload.total_size > 0 ? payload.total_size : item.totalSize,
              downloadedSize: payload.downloaded_size,
              progressPercentage: payload.progress_percentage,
              speedBytesPerSecond: payload.speed_bytes_per_second,
              eta: payload.eta,
              status: normalizeDownloadStatus(payload.status),
              supportsRange:
                payload.supports_range !== undefined
                  ? payload.supports_range
                  : item.supportsRange,
              errorMessage: payload.error ?? item.errorMessage,
              segments: mappedSegments,
            };
          })
        );
      }),

      onNativeEvent('download-status-changed', (payload) => {
        const { id, status, error, url, supports_range } = payload;
        if (status === 'deleted') {
          setDownloads((prev) => prev.filter((item) => item.id !== id));
          setSelectedId((curr) => (curr === id ? undefined : curr));
          return;
        }

        const nextStatus = normalizeDownloadStatus(status);
        setDownloads((prev) =>
          prev.map((item) => {
            if (item.id !== id) return item;
            const isDone = nextStatus === 'completed';
            const isStopped =
              isDone ||
              nextStatus === 'paused' ||
              nextStatus === 'cancelled' ||
              nextStatus === 'queued' ||
              nextStatus === 'error';

            return {
              ...item,
              url: url || item.url,
              domain: url ? extractDomainFromUrl(url) : item.domain,
              status: nextStatus,
              supportsRange:
                supports_range !== undefined ? supports_range : item.supportsRange,
              errorMessage: nextStatus === 'error' ? (error ?? item.errorMessage) : undefined,
              speedBytesPerSecond: isStopped ? 0 : item.speedBytesPerSecond,
              progressPercentage: isDone ? 100 : item.progressPercentage,
              eta: isDone
                ? 'Done'
                : nextStatus === 'paused'
                  ? '—'
                  : nextStatus === 'cancelled'
                    ? 'Cancelled'
                    : nextStatus === 'queued'
                      ? 'Queued'
                      : nextStatus === 'error'
                        ? 'Failed'
                        : item.eta,
            };
          })
        );

        if (nextStatus === 'error') {
          const failedItem = downloadsRef.current.find((d) => d.id === id);
          if (failedItem) {
            setExpiredPrompt({
              item: failedItem,
              errorMessage:
                error ||
                'Server rejected the download request (the session link may have expired).',
            });
          }
        }
      }),

      onNativeEvent('download-speed-limit-changed', ({ id, speed_limit_kb }) => {
        setDownloads((prev) =>
          prev.map((item) =>
            item.id === id ? { ...item, speedLimitKb: speed_limit_kb ?? undefined } : item
          )
        );
      }),

      onNativeEvent('download-resume-checked', ({ id, supports_range }) => {
        setDownloads((prev) =>
          prev.map((item) =>
            item.id === id ? { ...item, supportsRange: supports_range } : item
          )
        );
      }),

      onNativeEvent('download-disk-full', (payload) => {
        setDiskFullItem(payload);
      }),

      onNativeEvent('browser-add-download', (payload) => {
        if (refreshModalItemRef.current) {
          setIncomingBrowserForRefresh(payload);
          return;
        }
        setIncomingBrowserAdd(payload);
      }),

      onNativeEvent('browser-add-batch', (payload) => {
        if (payload.urls && payload.urls.length > 0) {
          setIncomingBrowserBatch(payload);
        }
      }),

      onNativeEvent('trigger-refresh-link', (downloadId) => {
        const target = downloadsRef.current.find((d) => d.id === downloadId);
        if (target) {
          setRefreshModalItem(target);
          setExpiredPrompt(null);
        }
      }),
    ];

    return () => {
      unlistenPromises.forEach((promise) => {
        void promise.then((unlisten) => unlisten());
      });
    };
  }, []);

  // Derive pruned selection set without calling setState in an effect
  const selectedIds = useMemo<Set<string>>(() => {
    if (rawSelectedIds.size === 0) return rawSelectedIds;
    const alive = new Set(downloads.map((d) => d.id));
    let changed = false;
    rawSelectedIds.forEach((id) => {
      if (!alive.has(id)) changed = true;
    });
    if (!changed) return rawSelectedIds;
    const next = new Set<string>();
    rawSelectedIds.forEach((id) => {
      if (alive.has(id)) next.add(id);
    });
    return next;
  }, [rawSelectedIds, downloads]);

  const statusCounts = useMemo<StatusCounts>(() => {
    const counts: StatusCounts = {
      all: downloads.length,
      downloading: 0,
      completed: 0,
      paused: 0,
      queued: 0,
    };
    for (const d of downloads) {
      if (d.status === 'downloading') counts.downloading += 1;
      else if (d.status === 'completed') counts.completed += 1;
      else if (d.status === 'paused') counts.paused += 1;
      else if (d.status === 'queued') counts.queued += 1;
    }
    return counts;
  }, [downloads]);

  const queueCount = statusCounts.queued;

  const isAllPaused = useMemo(() => {
    const hasDownloading = downloads.some((d) => d.status === 'downloading');
    const hasResumable = downloads.some(
      (d) => d.status === 'paused' || d.status === 'cancelled'
    );
    return !hasDownloading && hasResumable;
  }, [downloads]);

  const activeSelectedItem = useMemo(
    () => downloads.find((d) => d.id === selectedId),
    [downloads, selectedId]
  );

  const selectedDownloads = useMemo(
    () => downloads.filter((d) => selectedIds.has(d.id)),
    [downloads, selectedIds]
  );

  const startDownload = useCallback(
    async (params: AddDownloadParams): Promise<DownloadItem | null> => {
      try {
        const qid = params.queueId || 'main';
        const id = await addAndStartDownload({
          ...params,
          queueId: qid,
        });

        const newItem: DownloadItem = {
          id,
          url: params.url,
          fileName: params.filename,
          category: normalizeDownloadCategory(String(params.category)),
          destinationPath: params.destinationPath,
          totalSize: params.totalSize,
          downloadedSize: 0,
          progressPercentage: 0,
          speedBytesPerSecond: 0,
          eta: params.downloadLater ? 'Queued' : '--:--',
          status: params.downloadLater ? 'queued' : 'downloading',
          openFolderOnFinish: params.openFolderOnFinish,
          createdAt: new Date().toISOString(),
          domain: extractDomainFromUrl(params.url),
          cookie: params.cookie ?? undefined,
          referer: params.referer ?? undefined,
          eTag: params.etag ?? undefined,
          lastModified: params.lastModified ?? undefined,
          speedLimitKb: params.speedLimitKb ?? undefined,
          segmentCount: params.segmentCount,
          supportsRange: params.supportsRange !== false,
          queueId: qid,
          segments: [],
        };

        setDownloads((prev) => [newItem, ...prev]);
        if (!params.downloadLater) setSelectedId(id);
        onToast?.(
          params.downloadLater
            ? `'${params.filename}' added to queue`
            : `Download '${params.filename}' started`
        );
        return newItem;
      } catch (err) {
        onToast?.(`Failed to add download: ${String(err)}`);
        return null;
      }
    },
    [onToast]
  );

  const confirmBatchDownloads = useCallback(
    async (
      items: BatchDownloadItem[],
      startImmediately: boolean,
      queueId: string,
      settings: RheowSettings
    ): Promise<void> => {
      for (const item of items) {
        try {
          await addAndStartDownload({
            url: item.url,
            filename: item.filename,
            category: item.category,
            destinationPath: item.destinationPath,
            totalSize: item.totalSize,
            segmentCount: settings.maxConnections,
            openFolderOnFinish: settings.openFolderOnFinishDefault,
            cookie: null,
            referer: null,
            etag: item.etag ?? null,
            lastModified: item.lastModified ?? null,
            speedLimitKb: null,
            downloadLater: !startImmediately,
            supportsRange: item.supportsRange !== false,
            queueId,
          });
        } catch (err) {
          console.error('Failed to add batch item:', item.filename, err);
        }
      }
      await reloadDownloads();
      onToast?.(`Added ${items.length} batch downloads`);
    },
    [reloadDownloads, onToast]
  );

  const pauseOne = useCallback(async (id: string): Promise<void> => {
    await pauseDownload(id).catch(console.error);
    setDownloads((prev) =>
      prev.map((d) =>
        d.id === id ? { ...d, status: 'paused', speedBytesPerSecond: 0, eta: '—' } : d
      )
    );
  }, []);

  const resumeOne = useCallback(async (id: string): Promise<void> => {
    await resumeDownload(id).catch(console.error);
    setDownloads((prev) =>
      prev.map((d) =>
        d.id === id
          ? {
              ...d,
              status: 'downloading',
              eta:
                d.eta === 'Paused' ||
                d.eta === 'Queued' ||
                d.eta === 'Done' ||
                d.eta === 'Finished' ||
                d.eta === 'Cancelled' ||
                d.eta === '—'
                  ? '--:--'
                  : d.eta,
            }
          : d
      )
    );
  }, []);

  const togglePause = useCallback(
    async (id: string): Promise<void> => {
      const item = downloadsRef.current.find((d) => d.id === id);
      if (!item) return;
      if (item.status === 'downloading') {
        await pauseOne(id);
      } else {
        await resumeOne(id);
      }
    },
    [pauseOne, resumeOne]
  );

  const cancelOne = useCallback(async (id: string): Promise<void> => {
    await cancelDownload(id).catch(console.error);
    setDownloads((prev) =>
      prev.map((d) =>
        d.id === id ? { ...d, status: 'cancelled', speedBytesPerSecond: 0, eta: 'Cancelled' } : d
      )
    );
  }, []);

  const deleteOne = useCallback(
    async (id: string, deleteFile = false): Promise<void> => {
      await deleteDownload(id, deleteFile).catch(console.error);
      setDownloads((prev) => prev.filter((d) => d.id !== id));
      setSelectedId((curr) => (curr === id ? undefined : curr));
      setSelectedIds((prev) => {
        if (!prev.has(id)) return prev;
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      onToast?.(deleteFile ? 'Download and file deleted' : 'Download removed from list');
    },
    [onToast]
  );

  const redownloadOne = useCallback(async (id: string): Promise<void> => {
    await redownload(id).catch(console.error);
  }, []);

  const checkResume = useCallback(async (id: string): Promise<boolean> => {
    try {
      const supported = await checkResumeSupport(id);
      setDownloads((prev) =>
        prev.map((item) => (item.id === id ? { ...item, supportsRange: supported } : item))
      );
      return supported;
    } catch {
      return false;
    }
  }, []);

  const updateSpeedLimit = useCallback(
    async (id: string, speedLimitKb: number | null, label?: string): Promise<void> => {
      const normalized = speedLimitKb && speedLimitKb > 0 ? speedLimitKb : null;
      await setDownloadSpeedLimit(id, normalized);
      setDownloads((prev) =>
        prev.map((d) =>
          d.id === id ? { ...d, speedLimitKb: normalized ?? undefined } : d
        )
      );
      onToast?.(
        normalized === null
          ? 'Speed limit removed'
          : label
            ? `Speed limit set to ${label}`
            : `Speed limit set to ${normalized} KB/s`
      );
    },
    [onToast]
  );

  const moveToQueue = useCallback(
    async (ids: string[], queueId: string, queueName?: string): Promise<void> => {
      try {
        await moveDownloadsToQueue(ids, queueId);
        const idSet = new Set(ids);
        setDownloads((prev) =>
          prev.map((d) => (idSet.has(d.id) ? { ...d, queueId } : d))
        );
        setSelectedIds(new Set());
        onToast?.(
          `Moved ${ids.length} item${ids.length === 1 ? '' : 's'} to ${queueName || 'queue'}`
        );
      } catch (error) {
        console.error('Failed to move downloads:', error);
      }
    },
    [onToast]
  );

  const bulkPause = useCallback(
    async (targets = selectedDownloads): Promise<void> => {
      const eligible = targets.filter(
        (d) => d.status === 'downloading' || d.status === 'queued'
      );
      if (eligible.length === 0) return;
      await Promise.allSettled(eligible.map((d) => pauseDownload(d.id)));
      const idSet = new Set(eligible.map((d) => d.id));
      setDownloads((prev) =>
        prev.map((d) =>
          idSet.has(d.id) ? { ...d, status: 'paused', speedBytesPerSecond: 0, eta: '—' } : d
        )
      );
      setSelectedIds(new Set());
    },
    [selectedDownloads]
  );

  const bulkResume = useCallback(
    async (targets = selectedDownloads): Promise<void> => {
      const eligible = targets.filter(
        (d) => d.status === 'paused' || d.status === 'error' || d.status === 'cancelled'
      );
      if (eligible.length === 0) return;
      await resumeDownloads(eligible.map((d) => d.id)).catch(console.error);
      const idSet = new Set(eligible.map((d) => d.id));
      setDownloads((prev) =>
        prev.map((d) =>
          idSet.has(d.id)
            ? { ...d, status: 'downloading', speedBytesPerSecond: 0, eta: '--:--' }
            : d
        )
      );
      setSelectedIds(new Set());
    },
    [selectedDownloads]
  );

  const bulkDelete = useCallback(
    async (deleteFile = false, targets = selectedDownloads): Promise<void> => {
      if (targets.length === 0) return;
      const idSet = new Set(targets.map((d) => d.id));
      await Promise.allSettled(targets.map((d) => deleteDownload(d.id, deleteFile)));
      setDownloads((prev) => prev.filter((d) => !idSet.has(d.id)));
      setSelectedId((curr) => (curr && idSet.has(curr) ? undefined : curr));
      setSelectedIds(new Set());
      onToast?.(
        deleteFile
          ? `${targets.length} downloads and files deleted`
          : `${targets.length} downloads removed`
      );
    },
    [selectedDownloads, onToast]
  );

  const togglePauseResumeAll = useCallback(async (): Promise<void> => {
    if (!isAllPaused) {
      await pauseAllDownloads().catch(console.error);
      setDownloads((prev) =>
        prev.map((d) =>
          d.status === 'downloading'
            ? { ...d, status: 'paused', speedBytesPerSecond: 0, eta: '—' }
            : d
        )
      );
    } else {
      await resumeAllDownloads().catch(console.error);
      setDownloads((prev) =>
        prev.map((d) =>
          d.status === 'paused' || d.status === 'cancelled'
            ? { ...d, status: 'queued', eta: 'Queued' }
            : d
        )
      );
    }
  }, [isAllPaused]);

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleSelectAll = useCallback((visibleList: DownloadItem[]) => {
    const visibleIds = visibleList.map((d) => d.id);
    setSelectedIds((prev) => {
      const allSelected = visibleIds.length > 0 && visibleIds.every((id) => prev.has(id));
      const next = new Set(prev);
      visibleIds.forEach((id) => (allSelected ? next.delete(id) : next.add(id)));
      return next;
    });
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
  }, []);

  const setOpenFolderOnFinishLocal = useCallback((id: string, checked: boolean) => {
    setDownloads((prev) =>
      prev.map((d) => (d.id === id ? { ...d, openFolderOnFinish: checked } : d))
    );
  }, []);

  const applyRefreshedLinkLocal = useCallback(
    (
      id: string,
      patch: { url: string; cookie?: string; referer?: string; status?: DownloadStatus }
    ) => {
      setDownloads((prev) =>
        prev.map((d) =>
          d.id === id
            ? {
                ...d,
                url: patch.url,
                domain: extractDomainFromUrl(patch.url),
                cookie: patch.cookie ?? d.cookie,
                referer: patch.referer ?? d.referer,
                status: patch.status ?? 'downloading',
                errorMessage: undefined,
              }
            : d
        )
      );
    },
    []
  );

  const clearIncomingBrowserAdd = useCallback(() => setIncomingBrowserAdd(null), []);
  const clearIncomingBrowserBatch = useCallback(() => setIncomingBrowserBatch(null), []);
  const clearIncomingBrowserForRefresh = useCallback(
    () => setIncomingBrowserForRefresh(null),
    []
  );

  return {
    downloads,
    setDownloads,
    selectedId,
    setSelectedId,
    selectedIds,
    setSelectedIds,
    activeSelectedItem,
    selectedDownloads,
    statusCounts,
    queueCount,
    isAllPaused,
    diskFullItem,
    setDiskFullItem,
    expiredPrompt,
    setExpiredPrompt,
    refreshModalItem,
    setRefreshModalItem,
    incomingBrowserAdd,
    clearIncomingBrowserAdd,
    incomingBrowserBatch,
    clearIncomingBrowserBatch,
    incomingBrowserForRefresh,
    clearIncomingBrowserForRefresh,
    reloadDownloads,
    startDownload,
    confirmBatchDownloads,
    togglePause,
    pauseOne,
    resumeOne,
    cancelOne,
    deleteOne,
    redownloadOne,
    checkResume,
    updateSpeedLimit,
    moveToQueue,
    bulkPause,
    bulkResume,
    bulkDelete,
    togglePauseResumeAll,
    toggleSelect,
    toggleSelectAll,
    clearSelection,
    setOpenFolderOnFinishLocal,
    applyRefreshedLinkLocal,
  };
}
