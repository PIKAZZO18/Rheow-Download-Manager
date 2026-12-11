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
  updateDownloadDescription,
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

export interface RefreshedLinkPatch {
  url: string;
  cookie?: string;
  referer?: string;
  status?: DownloadStatus;
  totalSize?: number;
  downloadedSize?: number;
  progressPercentage?: number;
  eTag?: string;
  lastModified?: string;
  supportsRange?: boolean;
}

export interface UseDownloadsOptions {
  mockScenario?: MockScenario | null;
  onToast?: (message: string) => void;
  onDownloadCompleted?: () => void;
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
    settings: RheowSettings,
    referer?: string | null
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
  applyRefreshedLinkLocal: (id: string, patch: RefreshedLinkPatch) => void;
  updateDescription: (id: string, description: string) => Promise<void>;
}

export function useDownloads(options: UseDownloadsOptions = {}): UseDownloadsResult {
  const { mockScenario = null, onToast, onDownloadCompleted } = options;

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
  const onDownloadCompletedRef = useRef<(() => void) | undefined>(onDownloadCompleted);
  const pendingRefreshTimerRef = useRef<number | null>(null);

  useEffect(() => {
    downloadsRef.current = downloads;
  }, [downloads]);

  useEffect(() => {
    refreshModalItemRef.current = refreshModalItem;
  }, [refreshModalItem]);

  useEffect(() => {
    onDownloadCompletedRef.current = onDownloadCompleted;
  }, [onDownloadCompleted]);

  const reloadDownloads = useCallback(async (): Promise<void> => {
    try {
      const records = await getAllDownloads();
      setDownloads(records.map(mapDownloadRecordToItem));
    } catch (error) {
      console.warn('SQLite initial load error:', error);
    }
  }, []);

  const scheduleRefreshDownloads = useCallback(() => {
    if (mockScenario) return;
    if (pendingRefreshTimerRef.current !== null) return;
    pendingRefreshTimerRef.current = window.setTimeout(() => {
      pendingRefreshTimerRef.current = null;
      void reloadDownloads();
    }, 120);
  }, [mockScenario, reloadDownloads]);

  useEffect(() => {
    return () => {
      if (pendingRefreshTimerRef.current !== null) {
        window.clearTimeout(pendingRefreshTimerRef.current);
        pendingRefreshTimerRef.current = null;
      }
    };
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
        if (!downloadsRef.current.some((item) => item.id === payload.id)) {
          scheduleRefreshDownloads();
          return;
        }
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
              segmentCount:
                payload.segment_count !== undefined
                  ? payload.segment_count
                  : item.segmentCount,
              errorMessage: payload.error ?? item.errorMessage,
              segments: mappedSegments,
            };
          })
        );
      }),

      onNativeEvent('download-status-changed', (payload) => {
        const {
          id,
          status,
          error,
          url,
          supports_range,
          segment_count,
          downloaded_bytes,
          progress,
          speed,
          eta,
          last_try_at,
          last_result,
        } = payload;
        if (status === 'deleted') {
          setDownloads((prev) => prev.filter((item) => item.id !== id));
          setSelectedId((curr) => (curr === id ? undefined : curr));
          return;
        }

        const nextStatus = normalizeDownloadStatus(status);
        const existsInState = downloadsRef.current.some((item) => item.id === id);

        if (!existsInState) {
          scheduleRefreshDownloads();
        } else {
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
              const resetToZero = downloaded_bytes === 0;

              return {
                ...item,
                url: url || item.url,
                domain: url ? extractDomainFromUrl(url) : item.domain,
                status: nextStatus,
                supportsRange:
                  supports_range !== undefined ? supports_range : item.supportsRange,
                segmentCount:
                  segment_count !== undefined ? segment_count : item.segmentCount,
                errorMessage: nextStatus === 'error' ? (error ?? item.errorMessage) : undefined,
                lastTryAt: last_try_at !== undefined ? (last_try_at ?? undefined) : item.lastTryAt,
                lastResult: last_result !== undefined ? (last_result ?? undefined) : item.lastResult,
                downloadedSize:
                  downloaded_bytes !== undefined
                    ? downloaded_bytes
                    : isDone && item.totalSize > 0
                      ? item.totalSize
                      : item.downloadedSize,
                progressPercentage: isDone
                  ? 100
                  : progress !== undefined
                    ? progress
                    : item.progressPercentage,
                speedBytesPerSecond: isStopped
                  ? 0
                  : speed !== undefined
                    ? speed
                    : item.speedBytesPerSecond,
                segments: resetToZero ? [] : item.segments,
                eta:
                  eta !== undefined
                    ? eta
                    : isDone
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
        }

        if (nextStatus === 'completed') {
          onDownloadCompletedRef.current?.();
        }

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
        if (!payload?.url || !/^https?:\/\//i.test(payload.url.trim())) {
          return;
        }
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
  }, [scheduleRefreshDownloads]);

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

        setDownloads((prev) => (prev.some((d) => d.id === id) ? prev : [newItem, ...prev]));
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
      settings: RheowSettings,
      referer?: string | null
    ): Promise<void> => {
      let addedCount = 0;
      let failedCount = 0;
      for (const item of items) {
        try {
          await addAndStartDownload({
            url: item.url,
            filename: item.filename,
            category: item.category,
            destinationPath: item.destinationPath,
            totalSize: item.totalSize,
            segmentCount: item.supportsRange === false ? 1 : settings.maxConnections,
            openFolderOnFinish: settings.openFolderOnFinishDefault,
            cookie: null,
            referer: item.referer ?? referer ?? null,
            etag: item.etag ?? null,
            lastModified: item.lastModified ?? null,
            speedLimitKb: null,
            downloadLater: !startImmediately,
            supportsRange: item.supportsRange !== false,
            queueId,
          });
          addedCount += 1;
        } catch (err) {
          failedCount += 1;
          console.error('Failed to add batch item:', item.filename, err);
        }
      }
      await reloadDownloads();
      if (failedCount > 0 && addedCount === 0) {
        onToast?.(`Failed to add ${failedCount} batch download${failedCount === 1 ? '' : 's'}`);
      } else if (failedCount > 0) {
        onToast?.(`Added ${addedCount} batch downloads (${failedCount} failed)`);
      } else {
        onToast?.(`Added ${addedCount} batch download${addedCount === 1 ? '' : 's'}`);
      }
    },
    [reloadDownloads, onToast]
  );

  const pauseOne = useCallback(
    async (id: string): Promise<void> => {
      try {
        await pauseDownload(id);
        setDownloads((prev) =>
          prev.map((d) =>
            d.id === id ? { ...d, status: 'paused', speedBytesPerSecond: 0, eta: '—' } : d
          )
        );
      } catch (err) {
        onToast?.(`Failed to pause download: ${String(err)}`);
      }
    },
    [onToast]
  );

  const resumeOne = useCallback(
    async (id: string): Promise<void> => {
      try {
        await resumeDownload(id);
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
                    d.eta === 'Failed' ||
                    d.eta === '—'
                      ? '--:--'
                      : d.eta,
                }
              : d
          )
        );
      } catch (err) {
        onToast?.(`Failed to resume download: ${String(err)}`);
      }
    },
    [onToast]
  );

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

  const cancelOne = useCallback(
    async (id: string): Promise<void> => {
      try {
        await cancelDownload(id);
        setDownloads((prev) =>
          prev.map((d) =>
            d.id === id
              ? { ...d, status: 'cancelled', speedBytesPerSecond: 0, eta: 'Cancelled' }
              : d
          )
        );
      } catch (err) {
        onToast?.(`Failed to cancel download: ${String(err)}`);
      }
    },
    [onToast]
  );

  const deleteOne = useCallback(
    async (id: string, deleteFile = false): Promise<void> => {
      try {
        await deleteDownload(id, deleteFile);
        setDownloads((prev) => prev.filter((d) => d.id !== id));
        setSelectedId((curr) => (curr === id ? undefined : curr));
        setSelectedIds((prev) => {
          if (!prev.has(id)) return prev;
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
        onToast?.(deleteFile ? 'Download and file deleted' : 'Download removed from list');
      } catch (err) {
        onToast?.(`Failed to delete download: ${String(err)}`);
      }
    },
    [onToast]
  );

  const redownloadOne = useCallback(
    async (id: string): Promise<void> => {
      try {
        await redownload(id);
        setDownloads((prev) =>
          prev.map((d) =>
            d.id === id
              ? {
                  ...d,
                  status: 'queued',
                  downloadedSize: 0,
                  progressPercentage: 0,
                  speedBytesPerSecond: 0,
                  eta: 'Queued',
                  errorMessage: undefined,
                  segments: [],
                }
              : d
          )
        );
      } catch (err) {
        onToast?.(`Failed to restart download: ${String(err)}`);
      }
    },
    [onToast]
  );

  const checkResume = useCallback(
    async (id: string): Promise<boolean> => {
      try {
        const supported = await checkResumeSupport(id);
        setDownloads((prev) =>
          prev.map((item) => (item.id === id ? { ...item, supportsRange: supported } : item))
        );
        onToast?.(supported ? 'Resume supported (multi-thread)' : 'Single stream only');
        return supported;
      } catch (err) {
        onToast?.(`Resume check failed: ${String(err)}`);
        return false;
      }
    },
    [onToast]
  );

  const updateSpeedLimit = useCallback(
    async (id: string, speedLimitKb: number | null, label?: string): Promise<void> => {
      const normalized = speedLimitKb && speedLimitKb > 0 ? speedLimitKb : null;
      try {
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
      } catch (err) {
        onToast?.(`Failed to update speed limit: ${String(err)}`);
        throw err;
      }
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
      } catch (err) {
        onToast?.(`Failed to move downloads: ${String(err)}`);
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
      const results = await Promise.allSettled(eligible.map((d) => pauseDownload(d.id)));
      const succeededIds = new Set<string>();
      let failedCount = 0;
      results.forEach((res, idx) => {
        if (res.status === 'fulfilled') succeededIds.add(eligible[idx].id);
        else failedCount += 1;
      });
      if (succeededIds.size > 0) {
        setDownloads((prev) =>
          prev.map((d) =>
            succeededIds.has(d.id)
              ? { ...d, status: 'paused', speedBytesPerSecond: 0, eta: '—' }
              : d
          )
        );
      }
      if (failedCount > 0) {
        onToast?.(`Failed to pause ${failedCount} download${failedCount === 1 ? '' : 's'}`);
      }
      setSelectedIds(new Set());
    },
    [selectedDownloads, onToast]
  );

  const bulkResume = useCallback(
    async (targets = selectedDownloads): Promise<void> => {
      const eligible = targets.filter(
        (d) => d.status === 'paused' || d.status === 'error' || d.status === 'cancelled'
      );
      if (eligible.length === 0) return;
      try {
        await resumeDownloads(eligible.map((d) => d.id));
        const idSet = new Set(eligible.map((d) => d.id));
        setDownloads((prev) =>
          prev.map((d) =>
            idSet.has(d.id)
              ? { ...d, status: 'queued', speedBytesPerSecond: 0, eta: 'Queued' }
              : d
          )
        );
        setSelectedIds(new Set());
      } catch (err) {
        onToast?.(`Failed to resume selected downloads: ${String(err)}`);
      }
    },
    [selectedDownloads, onToast]
  );

  const bulkDelete = useCallback(
    async (deleteFile = false, targets = selectedDownloads): Promise<void> => {
      if (targets.length === 0) return;
      const results = await Promise.allSettled(
        targets.map((d) => deleteDownload(d.id, deleteFile))
      );
      const succeededIds = new Set<string>();
      let failedCount = 0;
      results.forEach((res, idx) => {
        if (res.status === 'fulfilled') succeededIds.add(targets[idx].id);
        else failedCount += 1;
      });
      if (succeededIds.size > 0) {
        setDownloads((prev) => prev.filter((d) => !succeededIds.has(d.id)));
        setSelectedId((curr) => (curr && succeededIds.has(curr) ? undefined : curr));
      }
      setSelectedIds(new Set());
      if (failedCount > 0 && succeededIds.size === 0) {
        onToast?.(`Failed to delete ${failedCount} download${failedCount === 1 ? '' : 's'}`);
      } else if (failedCount > 0) {
        onToast?.(
          `${succeededIds.size} deleted (${failedCount} failed)`
        );
      } else {
        onToast?.(
          deleteFile
            ? `${succeededIds.size} downloads and files deleted`
            : `${succeededIds.size} downloads removed`
        );
      }
    },
    [selectedDownloads, onToast]
  );

  const togglePauseResumeAll = useCallback(async (): Promise<void> => {
    if (!isAllPaused) {
      try {
        await pauseAllDownloads();
        setDownloads((prev) =>
          prev.map((d) =>
            d.status === 'downloading'
              ? { ...d, status: 'paused', speedBytesPerSecond: 0, eta: '—' }
              : d
          )
        );
      } catch (err) {
        onToast?.(`Failed to pause all downloads: ${String(err)}`);
      }
    } else {
      try {
        await resumeAllDownloads();
        setDownloads((prev) =>
          prev.map((d) =>
            d.status === 'paused' || d.status === 'cancelled'
              ? { ...d, status: 'queued', eta: 'Queued' }
              : d
          )
        );
      } catch (err) {
        onToast?.(`Failed to resume all downloads: ${String(err)}`);
      }
    }
  }, [isAllPaused, onToast]);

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

  const applyRefreshedLinkLocal = useCallback(
    (id: string, patch: RefreshedLinkPatch) => {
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
                totalSize: patch.totalSize !== undefined ? patch.totalSize : d.totalSize,
                downloadedSize:
                  patch.downloadedSize !== undefined ? patch.downloadedSize : d.downloadedSize,
                progressPercentage:
                  patch.progressPercentage !== undefined
                    ? patch.progressPercentage
                    : d.progressPercentage,
                eTag: patch.eTag !== undefined ? patch.eTag : d.eTag,
                lastModified:
                  patch.lastModified !== undefined ? patch.lastModified : d.lastModified,
                supportsRange:
                  patch.supportsRange !== undefined ? patch.supportsRange : d.supportsRange,
                segments: patch.downloadedSize === 0 ? [] : d.segments,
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

  const updateDescription = useCallback(async (id: string, description: string) => {
    const cleaned = description.trim();
    const nextVal = cleaned.length > 0 ? cleaned : undefined;
    const prevItem = downloadsRef.current.find((d) => d.id === id);
    setDownloads((prev) =>
      prev.map((d) => (d.id === id ? { ...d, description: nextVal } : d))
    );
    try {
      await updateDownloadDescription(id, cleaned.length > 0 ? cleaned : null);
    } catch (err) {
      setDownloads((prev) =>
        prev.map((d) => (d.id === id ? { ...d, description: prevItem?.description } : d))
      );
      onToast?.(`Failed to save description: ${String(err)}`);
    }
  }, [onToast]);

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
    applyRefreshedLinkLocal,
    updateDescription,
  };
}
