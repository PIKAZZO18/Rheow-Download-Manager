import { useCallback, useEffect, useState } from 'react';
import {
  detectBrowserForExtension,
  getBrowserIntegrationStatus,
  getOsDownloadDir,
  getPartitions,
  loadSettings,
  saveSettings,
} from '../lib/native-bridge';
import type { MockScenario } from '../lib/mock-bridge';
import type { PartitionInfo } from '../types/download';
import type {
  BrowserIntegrationStatus,
  BrowserLaunchInfo,
  RheowSettings,
} from '../types/settings';
import { DEFAULT_SETTINGS, withSettingsDefaults } from '../types/settings';

const SETTINGS_STORAGE_KEY = 'rheow_app_settings';

function readCachedLocalSettings(): RheowSettings {
  if (typeof window === 'undefined') return withSettingsDefaults();
  const saved = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
  if (!saved) return withSettingsDefaults();
  try {
    const parsed = JSON.parse(saved) as Partial<RheowSettings>;
    if (parsed.defaultDownloadPath?.toLowerCase() === 'c:\\downloads') {
      parsed.defaultDownloadPath = '';
    }
    return withSettingsDefaults(parsed);
  } catch {
    return withSettingsDefaults();
  }
}

export interface UseSettingsOptions {
  mockScenario?: MockScenario | null;
  onToast?: (message: string) => void;
}

export interface UseSettingsResult {
  settings: RheowSettings;
  partitions: PartitionInfo[];
  browserStatus: BrowserIntegrationStatus | null;
  detectedBrowser: BrowserLaunchInfo | null;
  isLoaded: boolean;
  isGlobalCapLive: boolean;
  setSettings: React.Dispatch<React.SetStateAction<RheowSettings>>;
  saveAppSettings: (next: RheowSettings) => Promise<void>;
  patchAppSettings: (patch: Partial<RheowSettings>) => Promise<RheowSettings>;
  resetToDefaults: () => Promise<RheowSettings>;
  refreshPartitions: () => Promise<PartitionInfo[]>;
  refreshBrowserStatus: () => Promise<BrowserIntegrationStatus | null>;
}

export function useSettings(options: UseSettingsOptions = {}): UseSettingsResult {
  const { mockScenario = null, onToast } = options;

  const [settings, setSettings] = useState<RheowSettings>(() =>
    mockScenario ? withSettingsDefaults(mockScenario.settings) : readCachedLocalSettings()
  );
  const [partitions, setPartitions] = useState<PartitionInfo[]>(() =>
    mockScenario ? mockScenario.partitions : []
  );
  const [browserStatus, setBrowserStatus] = useState<BrowserIntegrationStatus | null>(() =>
    mockScenario ? mockScenario.browserStatus : null
  );
  const [detectedBrowser, setDetectedBrowser] = useState<BrowserLaunchInfo | null>(() =>
    mockScenario ? mockScenario.detectedBrowser : null
  );
  const [isLoaded, setIsLoaded] = useState<boolean>(() => Boolean(mockScenario));
  const [isGlobalCapLive, setIsGlobalCapLive] = useState<boolean>(false);

  const refreshPartitions = useCallback(async (): Promise<PartitionInfo[]> => {
    try {
      const list = await getPartitions();
      setPartitions(list);
      return list;
    } catch (error) {
      console.warn('Failed to load disk partitions:', error);
      return [];
    }
  }, []);

  const refreshBrowserStatus = useCallback(async (): Promise<BrowserIntegrationStatus | null> => {
    try {
      const status = await getBrowserIntegrationStatus();
      setBrowserStatus(status);
      return status;
    } catch (error) {
      console.warn('Failed to load browser integration status:', error);
      return null;
    }
  }, []);

  useEffect(() => {
    if (mockScenario) return;

    let disposed = false;

    const hydrate = async () => {
      try {
        const loaded = await loadSettings();
        let effectivePath = loaded.settings.defaultDownloadPath?.trim() || '';

        if (!effectivePath || effectivePath.toLowerCase() === 'c:\\downloads') {
          const osDir = await getOsDownloadDir();
          if (osDir) effectivePath = osDir;
        }

        const effectiveSettings = withSettingsDefaults({
          ...loaded.settings,
          defaultDownloadPath: effectivePath,
        });

        if (disposed) return;

        setSettings(effectiveSettings);
        try {
          window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(effectiveSettings));
        } catch {
          // Ignore storage quota errors
        }

        if (
          !loaded.stored ||
          loaded.settings.defaultDownloadPath?.toLowerCase() === 'c:\\downloads'
        ) {
          await saveSettings(effectiveSettings);
        }
      } catch (error) {
        console.warn('Settings load error:', error);
      } finally {
        if (!disposed) setIsLoaded(true);
      }
    };

    const hydrateAux = async () => {
      const [parts, status, browser] = await Promise.all([
        getPartitions().catch(() => [] as PartitionInfo[]),
        getBrowserIntegrationStatus().catch(() => null),
        detectBrowserForExtension().catch(() => null),
      ]);
      if (disposed) return;
      setPartitions(parts);
      if (status) setBrowserStatus(status);
      setDetectedBrowser(browser);
    };

    void hydrate();
    void hydrateAux();

    // Refresh disk partitions every 25s in live mode so Sidebar storage cards stay accurate
    const partitionInterval = window.setInterval(() => {
      void getPartitions()
        .then((parts) => {
          if (!disposed && Array.isArray(parts)) {
            setPartitions(parts);
          }
        })
        .catch(() => {});
    }, 25000);

    return () => {
      disposed = true;
      window.clearInterval(partitionInterval);
    };
  }, [mockScenario]);

  const saveAppSettings = useCallback(async (next: RheowSettings): Promise<void> => {
    const normalized = withSettingsDefaults(next);
    await saveSettings(normalized);
    setSettings(normalized);
    setIsGlobalCapLive(
      normalized.speedLimiterMode === 'global' &&
        Boolean(normalized.globalSpeedLimitKb && normalized.globalSpeedLimitKb > 0)
    );
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const patchAppSettings = useCallback(
    async (patch: Partial<RheowSettings>): Promise<RheowSettings> => {
      const merged = withSettingsDefaults({ ...settings, ...patch });
      await saveAppSettings(merged);
      return merged;
    },
    [settings, saveAppSettings]
  );

  const resetToDefaults = useCallback(async (): Promise<RheowSettings> => {
    const osDir = await getOsDownloadDir();
    const defaultDir = osDir || settings.defaultDownloadPath;
    const reset = withSettingsDefaults({
      ...DEFAULT_SETTINGS,
      defaultDownloadPath: defaultDir,
    });
    await saveAppSettings(reset);
    onToast?.('Settings restored to defaults');
    return reset;
  }, [settings.defaultDownloadPath, saveAppSettings, onToast]);

  return {
    settings,
    partitions,
    browserStatus,
    detectedBrowser,
    isLoaded,
    isGlobalCapLive,
    setSettings,
    saveAppSettings,
    patchAppSettings,
    resetToDefaults,
    refreshPartitions,
    refreshBrowserStatus,
  };
}
