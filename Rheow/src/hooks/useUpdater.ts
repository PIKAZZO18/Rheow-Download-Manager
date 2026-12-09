import { useCallback, useEffect, useState } from 'react';
import {
  acknowledgeUpdateNotes,
  checkForUpdate,
  dismissUpdate,
  downloadUpdate,
  getLatestReleaseNotes,
  getUpdateState,
  installUpdate,
  onNativeEvent,
  saveUpdaterSettings,
} from '../lib/native-bridge';
import type { MockScenario } from '../lib/mock-bridge';
import type { UpdateState, UpdaterSettings } from '../types/updater';
import { FALLBACK_RELEASE_NOTES } from '../utils/releaseNotes';

export interface UseUpdaterOptions {
  mockScenario?: MockScenario | null;
  onToast?: (message: string) => void;
}

export interface UseUpdaterResult {
  updateState: UpdateState | null;
  isInstallDialogOpen: boolean;
  setIsInstallDialogOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isNotesDialogOpen: boolean;
  notesVersion: string;
  notesContent: string;
  checkForUpdates: (manual?: boolean) => Promise<void>;
  startDownloadUpdate: () => Promise<void>;
  requestInstallUpdate: (pauseAll?: boolean) => Promise<void>;
  confirmPauseAndInstall: () => Promise<void>;
  updateUpdaterSettings: (next: UpdaterSettings) => Promise<void>;
  dismissCurrentUpdate: () => void;
  closeNotesDialog: () => void;
  openCurrentNotes: () => Promise<void>;
}

export function useUpdater(options: UseUpdaterOptions = {}): UseUpdaterResult {
  const { mockScenario = null, onToast } = options;

  const [updateState, setUpdateState] = useState<UpdateState | null>(() =>
    mockScenario ? mockScenario.updater : null
  );
  const [isInstallDialogOpen, setIsInstallDialogOpen] = useState<boolean>(() =>
    mockScenario?.openModal?.kind === 'update-install'
  );
  const [manualNotes, setManualNotes] = useState<{ version: string; notes: string } | null>(
    () =>
      mockScenario?.openModal?.kind === 'update-notes'
        ? {
            version: mockScenario.openModal.version,
            notes: mockScenario.openModal.notes,
          }
        : null
  );
  const [areNotesAcknowledged, setAreNotesAcknowledged] = useState(false);

  // Subscribe to the 2 updater Tauri events when not pinned to a mock scenario
  useEffect(() => {
    if (mockScenario) return;

    let disposed = false;

    const unlistenStatus = onNativeEvent('rheow-update-status', (payload) => {
      if (!disposed) setUpdateState(payload);
    });

    const unlistenProgress = onNativeEvent('rheow-update-progress', (payload) => {
      if (!disposed) {
        setUpdateState((prev) => (prev ? { ...prev, progress: payload } : prev));
      }
    });

    getUpdateState()
      .then((state) => {
        if (!disposed) setUpdateState(state);
      })
      .catch(() => {});

    return () => {
      disposed = true;
      void unlistenStatus.then((fn) => fn());
      void unlistenProgress.then((fn) => fn());
    };
  }, [mockScenario]);

  const pendingNotesVersion =
    updateState?.settings.pendingNotesVersion === updateState?.currentVersion
      ? updateState?.settings.pendingNotesVersion
      : null;

  const pendingNotes =
    pendingNotesVersion && !areNotesAcknowledged
      ? (updateState?.settings.pendingNotes?.trim() ?? '')
      : '';

  const checkForUpdates = useCallback(
    async (manual = true): Promise<void> => {
      try {
        const next = await checkForUpdate(manual);
        setUpdateState(next);
      } catch {
        onToast?.('Failed to check for updates');
      }
    },
    [onToast]
  );

  const startDownloadUpdate = useCallback(async (): Promise<void> => {
    try {
      const next = await downloadUpdate();
      setUpdateState(next);
    } catch {
      onToast?.('Failed to download update');
    }
  }, [onToast]);

  const requestInstallUpdate = useCallback(
    async (pauseAll = false): Promise<void> => {
      try {
        const next = await installUpdate(pauseAll);
        setUpdateState(next);
        if (next.phase === 'needsPause') {
          setIsInstallDialogOpen(true);
        }
      } catch {
        onToast?.('Failed to start installer');
      }
    },
    [onToast]
  );

  const confirmPauseAndInstall = useCallback(async (): Promise<void> => {
    setIsInstallDialogOpen(false);
    try {
      const next = await installUpdate(true);
      setUpdateState(next);
    } catch {
      onToast?.('Failed to start installer');
    }
  }, [onToast]);

  const updateUpdaterSettings = useCallback(async (next: UpdaterSettings): Promise<void> => {
    const saved = await saveUpdaterSettings(next);
    setUpdateState((prev) => (prev ? { ...prev, settings: saved } : prev));
  }, []);

  const dismissCurrentUpdate = useCallback(() => {
    const version = updateState?.info?.version;
    if (!version) return;
    setUpdateState((prev) => (prev ? { ...prev, dismissed: true } : prev));
    void dismissUpdate(version).catch(() => {});
  }, [updateState?.info?.version]);

  const closeNotesDialog = useCallback(() => {
    setAreNotesAcknowledged(true);
    setManualNotes(null);
    void acknowledgeUpdateNotes().catch(() => {});
  }, []);

  const openCurrentNotes = useCallback(async (): Promise<void> => {
    const version = updateState?.currentVersion ?? '';
    if (updateState?.settings.pendingNotes?.trim()) {
      setManualNotes({ version, notes: updateState.settings.pendingNotes });
      return;
    }
    try {
      const notes = await getLatestReleaseNotes();
      if (notes && notes.trim()) {
        setManualNotes({ version, notes });
        return;
      }
    } catch {
      // Fallback below
    }
    setManualNotes({ version, notes: FALLBACK_RELEASE_NOTES });
  }, [updateState]);

  const isNotesDialogOpen = Boolean(pendingNotes) || manualNotes !== null;
  const notesVersion = manualNotes?.version ?? updateState?.currentVersion ?? '';
  const notesContent = manualNotes?.notes ?? pendingNotes;

  return {
    updateState,
    isInstallDialogOpen,
    setIsInstallDialogOpen,
    isNotesDialogOpen,
    notesVersion,
    notesContent,
    checkForUpdates,
    startDownloadUpdate,
    requestInstallUpdate,
    confirmPauseAndInstall,
    updateUpdaterSettings,
    dismissCurrentUpdate,
    closeNotesDialog,
    openCurrentNotes,
  };
}
