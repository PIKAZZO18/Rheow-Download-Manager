import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  cancelScheduledAction,
  createQueue,
  deleteQueue,
  executeScheduledActionNow,
  getQueueDetails,
  getQueues,
  getSchedulerSettings,
  onNativeEvent,
  pauseQueue,
  saveSchedulerSettings,
  startQueue,
  stopAllQueues,
  updateQueue,
} from '../lib/native-bridge';
import type { MockScenario } from '../lib/mock-bridge';
import type { DownloadItem } from '../types/download';
import type {
  CreateQueueParams,
  QueueDetails,
  QueueDownloadOrder,
  QueueRecord,
  SchedulerActionOnFinish,
  SchedulerPostFinishCountdownPayload,
  SchedulerSettings,
} from '../types/settings';
import { DEFAULT_SCHEDULER_SETTINGS } from '../types/settings';

const DEFAULT_MAIN_QUEUE: QueueRecord = {
  id: 'main',
  name: 'Main Queue',
  maxConcurrent: 2,
  autoStart: false,
  downloadOrder: 'fifo',
  isRunning: false,
  createdAt: '',
};

export interface UseQueuesAndSchedulerOptions {
  mockScenario?: MockScenario | null;
  downloads?: DownloadItem[];
  onToast?: (message: string) => void;
  onReloadDownloads?: () => Promise<void>;
}

export interface UseQueuesAndSchedulerResult {
  queues: QueueRecord[];
  activeQueueId: string;
  setActiveQueueId: React.Dispatch<React.SetStateAction<string>>;
  queueDetails: QueueDetails;
  schedulerSettings: SchedulerSettings;
  shutdownCountdown: SchedulerPostFinishCountdownPayload | null;
  setShutdownCountdown: React.Dispatch<
    React.SetStateAction<SchedulerPostFinishCountdownPayload | null>
  >;
  hasActiveQueues: boolean;
  refreshQueues: () => Promise<void>;
  startQueueById: (queueId?: string) => Promise<void>;
  pauseQueueById: (queueId?: string) => Promise<void>;
  stopAll: () => Promise<void>;
  createNewQueue: (params: CreateQueueParams) => Promise<QueueRecord>;
  patchQueue: (
    queueId: string,
    patch: {
      name?: string | null;
      maxConcurrent?: number | null;
      autoStart?: boolean | null;
      downloadOrder?: QueueDownloadOrder | null;
    }
  ) => Promise<void>;
  removeQueue: (queueId: string) => Promise<void>;
  saveScheduler: (updated: SchedulerSettings, isMasterToggle?: boolean) => Promise<void>;
  cancelCountdown: () => Promise<void>;
  executeCountdownNow: (action?: SchedulerActionOnFinish) => Promise<void>;
}

export function useQueuesAndScheduler(
  options: UseQueuesAndSchedulerOptions = {}
): UseQueuesAndSchedulerResult {
  const { mockScenario = null, downloads = [], onToast, onReloadDownloads } = options;

  const [queues, setQueues] = useState<QueueRecord[]>(() =>
    mockScenario ? mockScenario.queues : [DEFAULT_MAIN_QUEUE]
  );
  const [activeQueueId, setActiveQueueId] = useState<string>(() =>
    mockScenario ? mockScenario.activeQueueId : 'main'
  );
  const [rawQueueDetails, setQueueDetails] = useState<QueueDetails>(() =>
    mockScenario
      ? mockScenario.queueDetails
      : {
          isRunning: false,
          activeCount: 0,
          queuedCount: 0,
          maxConcurrent: 2,
        }
  );
  const [schedulerSettings, setSchedulerSettings] = useState<SchedulerSettings>(() =>
    mockScenario ? mockScenario.scheduler : DEFAULT_SCHEDULER_SETTINGS
  );
  const [shutdownCountdown, setShutdownCountdown] =
    useState<SchedulerPostFinishCountdownPayload | null>(() =>
      mockScenario?.openModal?.kind === 'shutdown-countdown'
        ? {
            action: mockScenario.openModal.action,
            seconds: mockScenario.openModal.seconds,
          }
        : null
    );

  const refreshQueues = useCallback(async (): Promise<void> => {
    try {
      const list = await getQueues();
      if (list.length > 0) {
        setQueues(list);
        setActiveQueueId((curr) => (list.some((q) => q.id === curr) ? curr : list[0].id));
      }
    } catch (error) {
      console.warn('Failed to fetch queues:', error);
    }
  }, []);

  // Initial load from Tauri backend (skipped when pinned to a mock scenario)
  useEffect(() => {
    if (mockScenario) return;

    let disposed = false;

    const loadInitial = async () => {
      try {
        const [sched, details, list] = await Promise.all([
          getSchedulerSettings(),
          getQueueDetails(),
          getQueues(),
        ]);
        if (disposed) return;
        setSchedulerSettings(sched);
        setQueueDetails((prev) => ({
          ...prev,
          isRunning: details.isRunning,
          maxConcurrent: details.maxConcurrent,
        }));
        if (list.length > 0) {
          setQueues(list);
          setActiveQueueId((curr) => (list.some((q) => q.id === curr) ? curr : list[0].id));
        }
      } catch (error) {
        console.warn('Scheduler / Queue load error:', error);
      }
    };

    void loadInitial();

    return () => {
      disposed = true;
    };
  }, [mockScenario]);

  // Derive live activeCount / queuedCount from downloads without effect setState
  const queueDetails = useMemo<QueueDetails>(() => {
    if (mockScenario) return rawQueueDetails;
    const queuedCount = downloads.filter((d) => d.status === 'queued').length;
    const activeCount = downloads.filter((d) => d.status === 'downloading').length;
    if (
      rawQueueDetails.queuedCount === queuedCount &&
      rawQueueDetails.activeCount === activeCount
    ) {
      return rawQueueDetails;
    }
    return { ...rawQueueDetails, queuedCount, activeCount };
  }, [rawQueueDetails, downloads, mockScenario]);

  // Subscribe to all 6 queue & scheduler Tauri events
  useEffect(() => {
    const unlistenPromises = [
      onNativeEvent('queues-updated', () => {
        void refreshQueues();
      }),

      onNativeEvent('queue-status-changed', (payload) => {
        setQueueDetails((prev) => ({
          ...prev,
          ...(payload.isRunning !== undefined ? { isRunning: payload.isRunning } : {}),
          ...(payload.maxConcurrent !== undefined
            ? { maxConcurrent: payload.maxConcurrent }
            : {}),
          ...(payload.queuedCount !== undefined
            ? { queuedCount: payload.queuedCount }
            : {}),
        }));
        void refreshQueues();
      }),

      onNativeEvent('scheduler-event', (payload) => {
        if (payload.message) onToast?.(payload.message);
        if (payload.type === 'started') {
          setQueueDetails((prev) => ({ ...prev, isRunning: true }));
        } else if (payload.type === 'stopped' || payload.type === 'all_completed') {
          setQueueDetails((prev) => ({ ...prev, isRunning: false }));
        }
        void refreshQueues();
      }),

      onNativeEvent('scheduler-settings-changed', (payload) => {
        setSchedulerSettings(payload);
      }),

      onNativeEvent('scheduler-post-finish-countdown', (payload) => {
        setShutdownCountdown({
          action: payload.action || 'shutdown',
          seconds: payload.seconds || 60,
        });
      }),

      onNativeEvent('scheduler-post-finish-countdown-cancelled', () => {
        setShutdownCountdown(null);
      }),
    ];

    return () => {
      unlistenPromises.forEach((promise) => {
        void promise.then((unlisten) => unlisten());
      });
    };
  }, [refreshQueues, onToast]);

  const startQueueById = useCallback(
    async (queueId = 'main'): Promise<void> => {
      try {
        await startQueue(queueId);
        setQueues((prev) =>
          prev.map((q) => (q.id === queueId ? { ...q, isRunning: true } : q))
        );
        setQueueDetails((prev) => ({ ...prev, isRunning: true }));
        onToast?.('Queue started');
      } catch {
        onToast?.('Failed to start queue');
      }
    },
    [onToast]
  );

  const pauseQueueById = useCallback(
    async (queueId = 'main'): Promise<void> => {
      try {
        await pauseQueue(queueId);
        setQueues((prev) =>
          prev.map((q) => (q.id === queueId ? { ...q, isRunning: false } : q))
        );
        setQueueDetails((prev) => ({ ...prev, isRunning: false }));
        onToast?.('Queue paused');
      } catch {
        onToast?.('Failed to pause queue');
      }
    },
    [onToast]
  );

  const stopAll = useCallback(async (): Promise<void> => {
    try {
      await stopAllQueues();
      await refreshQueues();
      await onReloadDownloads?.();
      onToast?.('All queues stopped');
    } catch {
      onToast?.('Failed to stop queues');
    }
  }, [refreshQueues, onReloadDownloads, onToast]);

  const createNewQueue = useCallback(
    async (params: CreateQueueParams): Promise<QueueRecord> => {
      const created = await createQueue(params);
      await refreshQueues();
      setActiveQueueId(created.id);
      onToast?.(`Queue '${created.name}' created`);
      return created;
    },
    [refreshQueues, onToast]
  );

  const patchQueue = useCallback(
    async (
      queueId: string,
      patch: {
        name?: string | null;
        maxConcurrent?: number | null;
        autoStart?: boolean | null;
        downloadOrder?: QueueDownloadOrder | null;
      }
    ): Promise<void> => {
      try {
        const updated = await updateQueue({
          id: queueId,
          name: patch.name ?? null,
          maxConcurrent: patch.maxConcurrent ?? null,
          autoStart: patch.autoStart ?? null,
          downloadOrder: patch.downloadOrder ?? null,
        });
        setQueues((prev) => prev.map((q) => (q.id === queueId ? updated : q)));
        if (queueId === 'main' && patch.maxConcurrent != null) {
          setQueueDetails((prev) => ({
            ...prev,
            maxConcurrent: patch.maxConcurrent as number,
          }));
        }
      } catch (error) {
        console.error('Failed to update queue:', error);
      }
    },
    []
  );

  const removeQueue = useCallback(
    async (queueId: string): Promise<void> => {
      await deleteQueue(queueId);
      await refreshQueues();
      await onReloadDownloads?.();
      onToast?.('Queue removed; items moved to Main Queue');
    },
    [refreshQueues, onReloadDownloads, onToast]
  );

  const saveScheduler = useCallback(
    async (updated: SchedulerSettings, isMasterToggle = false): Promise<void> => {
      try {
        await saveSchedulerSettings(updated);
        setSchedulerSettings(updated);
        setQueueDetails((prev) => ({
          ...prev,
          maxConcurrent: updated.maxConcurrentQueue,
        }));
        if (isMasterToggle) {
          onToast?.(
            updated.enabled ? 'Download scheduler enabled' : 'Download scheduler disabled'
          );
        }
      } catch {
        onToast?.('Failed to save scheduler settings');
      }
    },
    [onToast]
  );

  const cancelCountdown = useCallback(async (): Promise<void> => {
    setShutdownCountdown(null);
    await cancelScheduledAction().catch(() => {});
  }, []);

  const executeCountdownNow = useCallback(
    async (action?: SchedulerActionOnFinish): Promise<void> => {
      const target = action ?? shutdownCountdown?.action ?? 'shutdown';
      setShutdownCountdown(null);
      await executeScheduledActionNow(target).catch(() => {});
    },
    [shutdownCountdown]
  );

  const hasActiveQueues =
    queues.some((q) => q.isRunning) ||
    downloads.some((d) => d.status === 'downloading');

  return {
    queues,
    activeQueueId,
    setActiveQueueId,
    queueDetails,
    schedulerSettings,
    shutdownCountdown,
    setShutdownCountdown,
    hasActiveQueues,
    refreshQueues,
    startQueueById,
    pauseQueueById,
    stopAll,
    createNewQueue,
    patchQueue,
    removeQueue,
    saveScheduler,
    cancelCountdown,
    executeCountdownNow,
  };
}
