import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  FolderOpen,
  RotateCcw,
  RefreshCw,
  ChevronRight,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Archive,
  Terminal,
  Film,
  FileText,
  Music,
  Folder,
} from 'lucide-react';
import { open as openDialog } from '@tauri-apps/plugin-dialog';
import { invoke } from '@tauri-apps/api/core';
import {
  type RheowSettings,
  type CategorySubfolderKey,
  CATEGORY_SUBFOLDER_KEYS,
  DEFAULT_CATEGORY_SUBFOLDERS,
  CONNECTION_COUNT_OPTIONS,
} from '../types/settings';
import type { UpdateState, UpdaterSettings } from '../types/updater';
import { UpdatesTab } from './UpdatesTab';
import { Switch } from './ui/Switch';
import { APPLE_SPRING } from '../utils/motion';

interface SettingsViewProps {
  settings: RheowSettings;
  onSave: (newSettings: RheowSettings) => Promise<void>;
  onOpenBrowserSetup: () => void;
  updateState: UpdateState | null;
  onCheckUpdate: () => void;
  onDownloadUpdate: () => void;
  onInstallUpdate: () => void;
  onSaveUpdaterSettings: (settings: UpdaterSettings) => Promise<void>;
  onViewCurrentNotes: () => void;
}

interface BridgeLastRequest {
  method: string;
  path: string;
  at: string;
}

interface BridgeStatus {
  running: boolean;
  host: string;
  port: number;
  endpoint: string;
  request_count: number;
  extension_connected: boolean;
  last_request: BridgeLastRequest | null;
}

interface BrowserIntegrationStatus {
  bridge: BridgeStatus;
  extension_path: string | null;
  extension_setup_path: string | null;
  extension_version: string | null;
}

const CATEGORY_ICONS: Record<CategorySubfolderKey, React.ReactNode> = {
  Compressed: <Archive className="w-3.5 h-3.5 text-[#A78BFA] stroke-[2] shrink-0" />,
  Programs: <Terminal className="w-3.5 h-3.5 text-[#60A5FA] stroke-[2] shrink-0" />,
  Video: <Film className="w-3.5 h-3.5 text-[#FB923C] stroke-[2] shrink-0" />,
  Documents: <FileText className="w-3.5 h-3.5 text-[#34D399] stroke-[2] shrink-0" />,
  Music: <Music className="w-3.5 h-3.5 text-[#22D3EE] stroke-[2] shrink-0" />,
  Other: <Folder className="w-3.5 h-3.5 text-[#A1A1AA] stroke-[2] shrink-0" />,
};

const SPEED_PRESETS = [
  { label: '256 KB/s', kb: 256 },
  { label: '512 KB/s', kb: 512 },
  { label: '1 MB/s', kb: 1024 },
  { label: '2 MB/s', kb: 2048 },
  { label: '5 MB/s', kb: 5120 },
  { label: '10 MB/s', kb: 10240 },
];

const hasParentTraversal = (val: string): boolean => {
  const trimmed = val.trim();
  if (!trimmed) return false;
  if (/^[a-zA-Z]:[\\/]/.test(trimmed) || trimmed.startsWith('\\\\')) return false;
  return trimmed.split(/[\\/]/).some((part) => part === '..');
};

const LivePillsPreview: React.FC<{ maxConnections: number }> = ({ maxConnections }) => {
  const [progress, setProgress] = useState<number>(68);

  useEffect(() => {
    const interval = setInterval(() => {
      setProgress((prev) => (prev >= 98 ? 18 : prev + 1));
    }, 120);
    return () => clearInterval(interval);
  }, []);

  const segments = Array.from({ length: maxConnections }).map((_, idx) => {
    const threadPhase = Math.sin((idx + 1) * 2.399) * 0.7 + Math.cos((idx + 1) * 1.618) * 0.3;
    const damping = Math.sin((progress / 100) * Math.PI);
    const threadDelta = threadPhase * 4.5 * damping;
    return Math.min(100, Math.max(0, Math.round(progress + threadDelta)));
  });

  return (
    <div className="flex items-center gap-1 w-full h-2">
      {segments.map((pct, idx) => (
        <div
          key={idx}
          className="flex-1 h-full min-w-[4px] bg-[#686873] rounded-[2.5px] overflow-hidden"
          title={`Connection ${idx + 1}: ${pct}%`}
        >
          <div
            className="h-full bg-[#2563EB] rounded-[1px] transition-all duration-150"
            style={{ width: `${pct}%` }}
          />
        </div>
      ))}
    </div>
  );
};

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onSave,
  onOpenBrowserSetup,
  updateState,
  onCheckUpdate,
  onDownloadUpdate,
  onInstallUpdate,
  onSaveUpdaterSettings,
  onViewCurrentNotes,
}) => {
  const [local, setLocal] = useState<RheowSettings>(settings);
  const [limitVal, setLimitVal] = useState<string>('1024');
  const [limitUnit, setLimitUnit] = useState<'KB/s' | 'MB/s'>('KB/s');
  const [subfoldersOpen, setSubfoldersOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [browserStatus, setBrowserStatus] = useState<BrowserIntegrationStatus | null>(null);
  const [browserRefreshing, setBrowserRefreshing] = useState(false);

  const debounceRef = useRef<number | null>(null);

  useEffect(() => {
    setLocal(settings);
    if (settings.globalSpeedLimitKb && settings.globalSpeedLimitKb > 0) {
      if (settings.globalSpeedLimitKb >= 1024 && settings.globalSpeedLimitKb % 1024 === 0) {
        setLimitVal(String(settings.globalSpeedLimitKb / 1024));
        setLimitUnit('MB/s');
      } else {
        setLimitVal(String(settings.globalSpeedLimitKb));
        setLimitUnit('KB/s');
      }
    } else {
      setLimitVal('1024');
      setLimitUnit('KB/s');
    }
  }, [settings]);

  const fetchBrowserStatus = async () => {
    setBrowserRefreshing(true);
    try {
      const status = await invoke<BrowserIntegrationStatus>('get_browser_integration_status');
      setBrowserStatus(status);
    } catch (err) {
      console.warn('Failed to fetch browser integration status:', err);
    } finally {
      setBrowserRefreshing(false);
    }
  };

  useEffect(() => {
    void fetchBrowserStatus();
    const timer = window.setInterval(() => {
      void fetchBrowserStatus();
    }, 20_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, []);

  const commitSettings = (next: RheowSettings, immediate = true) => {
    setLocal(next);
    if (debounceRef.current) window.clearTimeout(debounceRef.current);

    if (immediate) {
      void onSave(next).catch((err) => console.warn('Settings save failed:', err));
    } else {
      debounceRef.current = window.setTimeout(() => {
        void onSave(next).catch((err) => console.warn('Settings save failed:', err));
      }, 320);
    }
  };

  const applyGlobalCeiling = (rawVal: string, unit: 'KB/s' | 'MB/s') => {
    setLimitVal(rawVal);
    setLimitUnit(unit);
    const num = parseFloat(rawVal);
    const kb = !Number.isNaN(num) && num > 0 ? Math.round(unit === 'MB/s' ? num * 1024 : num) : null;
    commitSettings({ ...local, globalSpeedLimitKb: kb }, false);
  };

  const handleBrowseDefaultFolder = async () => {
    try {
      const selected = await openDialog({
        directory: true,
        multiple: false,
        title: 'Select Default Downloads Folder',
        defaultPath: local.defaultDownloadPath,
      });
      if (selected && typeof selected === 'string') {
        commitSettings({ ...local, defaultDownloadPath: selected }, true);
      }
    } catch {
      const manual = prompt('Enter default downloads folder:', local.defaultDownloadPath);
      if (manual !== null) {
        commitSettings({ ...local, defaultDownloadPath: manual.trim() }, true);
      }
    }
  };

  const handleBrowseCategoryFolder = async (cat: CategorySubfolderKey) => {
    try {
      const selected = await openDialog({
        directory: true,
        multiple: false,
        title: `Select Folder for ${cat}`,
      });
      if (selected && typeof selected === 'string') {
        commitSettings(
          {
            ...local,
            categorySubfolders: {
              ...local.categorySubfolders,
              [cat]: selected,
            },
          },
          true
        );
      }
    } catch {
      // Ignore if dialog cancelled
    }
  };

  const extensionConnected = browserStatus?.bridge?.extension_connected ?? false;
  const endpointUrl = browserStatus?.bridge?.endpoint || 'http://127.0.0.1:41789';
  const extensionPath =
    browserStatus?.extension_setup_path ?? browserStatus?.extension_path ?? '';

  return (
    <div className="flex-1 overflow-y-auto rheow-scrollbar px-4 sm:px-6 py-5 select-none">
      <div className="max-w-[720px] mx-auto space-y-6 pb-8">
        {/* 1. Downloads & Speed */}
        <section className="space-y-2">
          <h2 className="px-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#71717A]">
            Downloads &amp; Speed
          </h2>
          <div className="bg-[#141416] border border-[#27272A] rounded-[14px] divide-y divide-[#27272A] overflow-hidden">
            {/* Parallel Connections */}
            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-[#F4F4F5]">
                  Default Parallel Connections
                </span>
                <span className="text-xs font-mono tabular-nums text-[#60A5FA] font-semibold">
                  {local.maxConnections} threads
                </span>
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {CONNECTION_COUNT_OPTIONS.map((count) => {
                  const active = local.maxConnections === count;
                  return (
                    <button
                      key={count}
                      type="button"
                      onClick={() => commitSettings({ ...local, maxConnections: count }, true)}
                      className={`h-8 rounded-lg text-xs font-mono font-semibold border transition-all active:scale-95 cursor-pointer ${
                        active
                          ? 'bg-[#2563EB] border-[#2563EB] text-white'
                          : 'bg-[#1F1F24] border-[#27272A] text-[#A1A1AA] hover:text-[#F4F4F5] hover:border-[#3F3F46]'
                      }`}
                    >
                      {count}
                    </button>
                  );
                })}
              </div>
              <LivePillsPreview maxConnections={local.maxConnections} />
            </div>

            {/* Bandwidth Limiter Scope */}
            <div className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <span className="text-[13px] font-medium text-[#F4F4F5]">
                Bandwidth Limiter Scope
              </span>
              <div className="inline-flex p-0.5 rounded-lg bg-[#09090B] border border-[#27272A]">
                {(
                  [
                    { id: 'global', label: 'Global Cap' },
                    { id: 'per_download', label: 'Per-Download' },
                  ] as const
                ).map((mode) => {
                  const active = local.speedLimiterMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() =>
                        commitSettings({ ...local, speedLimiterMode: mode.id }, true)
                      }
                      className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#2563EB] text-white'
                          : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                      }`}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Global Speed Ceiling */}
            <div className="p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-[13px] font-medium text-[#F4F4F5]">
                  Global Speed Ceiling
                </span>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    value={limitVal}
                    onChange={(e) => applyGlobalCeiling(e.target.value, limitUnit)}
                    className="w-24 h-8 px-2.5 rounded-lg bg-[#09090B] border border-[#3F3F46] focus:border-[#2563EB] focus:outline-none text-xs font-mono tabular-nums text-[#F4F4F5] select-text"
                  />
                  <div className="inline-flex p-0.5 rounded-lg bg-[#09090B] border border-[#27272A]">
                    {(['KB/s', 'MB/s'] as const).map((unit) => (
                      <button
                        key={unit}
                        type="button"
                        onClick={() => applyGlobalCeiling(limitVal, unit)}
                        className={`px-2.5 py-1 rounded-md text-xs font-mono font-semibold cursor-pointer transition-colors ${
                          limitUnit === unit
                            ? 'bg-[#1F1F24] text-[#F4F4F5]'
                            : 'text-[#71717A] hover:text-[#A1A1AA]'
                        }`}
                      >
                        {unit}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {SPEED_PRESETS.map((preset) => {
                  const isActive = local.globalSpeedLimitKb === preset.kb;
                  return (
                    <button
                      key={preset.kb}
                      type="button"
                      onClick={() => {
                        if (preset.kb >= 1024 && preset.kb % 1024 === 0) {
                          setLimitVal(String(preset.kb / 1024));
                          setLimitUnit('MB/s');
                        } else {
                          setLimitVal(String(preset.kb));
                          setLimitUnit('KB/s');
                        }
                        commitSettings({ ...local, globalSpeedLimitKb: preset.kb }, true);
                      }}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-mono border transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#2563EB]/20 border-[#2563EB]/50 text-[#60A5FA] font-semibold'
                          : 'bg-[#1F1F24] border-[#27272A] text-[#A1A1AA] hover:text-[#F4F4F5]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Startup Speed Limiter */}
            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <span className="text-[13px] font-medium text-[#F4F4F5]">
                Enable Speed Limiter automatically on startup
              </span>
              <Switch
                checked={local.enableSpeedLimiterOnStartup}
                onChange={(checked) =>
                  commitSettings({ ...local, enableSpeedLimiterOnStartup: checked }, true)
                }
                ariaLabel="Enable Speed Limiter automatically on startup"
              />
            </div>
          </div>
        </section>

        {/* 2. Storage */}
        <section className="space-y-2">
          <h2 className="px-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#71717A]">
            Storage
          </h2>
          <div className="bg-[#141416] border border-[#27272A] rounded-[14px] divide-y divide-[#27272A] overflow-hidden">
            {/* Default Folder */}
            <div className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <span className="text-[13px] font-medium text-[#F4F4F5]">Default Folder</span>
              <div className="flex items-center gap-2 flex-1 min-w-[260px] max-w-[440px]">
                <input
                  type="text"
                  value={local.defaultDownloadPath}
                  onChange={(e) =>
                    commitSettings({ ...local, defaultDownloadPath: e.target.value }, false)
                  }
                  className="flex-1 h-8 px-2.5 rounded-lg bg-[#09090B] border border-[#3F3F46] focus:border-[#2563EB] focus:outline-none text-xs font-mono text-[#F4F4F5] select-text"
                />
                <button
                  type="button"
                  onClick={() => void handleBrowseDefaultFolder()}
                  className="h-8 px-3 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#27272A] text-xs font-medium text-[#F4F4F5] flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>Browse…</span>
                </button>
              </div>
            </div>

            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <span className="text-[13px] font-medium text-[#F4F4F5]">
                Open destination folder on finish
              </span>
              <Switch
                checked={local.openFolderOnFinishDefault}
                onChange={(checked) =>
                  commitSettings({ ...local, openFolderOnFinishDefault: checked }, true)
                }
                ariaLabel="Open destination folder on finish"
              />
            </div>

            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <span className="text-[13px] font-medium text-[#F4F4F5]">
                Ask confirmation before deleting downloads
              </span>
              <Switch
                checked={local.confirmDeletePrompt}
                onChange={(checked) =>
                  commitSettings({ ...local, confirmDeletePrompt: checked }, true)
                }
                ariaLabel="Ask confirmation before deleting downloads"
              />
            </div>

            {/* Collapsible Category Subfolders (NO "6 folders" badge per Comment #5) */}
            <div>
              <button
                type="button"
                aria-expanded={subfoldersOpen}
                onClick={() => setSubfoldersOpen((prev) => !prev)}
                className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-[#1F1F24]/50 transition-colors cursor-pointer"
              >
                <span className="text-[13px] font-medium text-[#F4F4F5]">
                  Category Subfolders
                </span>
                <ChevronRight
                  className={`w-4 h-4 text-[#A1A1AA] transition-transform duration-200 ${
                    subfoldersOpen ? 'rotate-90' : ''
                  }`}
                />
              </button>

              <AnimatePresence initial={false}>
                {subfoldersOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={APPLE_SPRING}
                    className="overflow-hidden border-t border-[#27272A]"
                  >
                    <div className="p-4 space-y-2.5 bg-[#09090B]/40">
                      {CATEGORY_SUBFOLDER_KEYS.map((cat) => {
                        const val = local.categorySubfolders[cat] ?? DEFAULT_CATEGORY_SUBFOLDERS[cat];
                        const invalid = hasParentTraversal(val);
                        return (
                          <div key={cat} className="space-y-1">
                            <div className="flex items-center gap-2.5">
                              <div className="w-28 flex items-center gap-2 shrink-0 text-xs font-medium text-[#A1A1AA]">
                                {CATEGORY_ICONS[cat]}
                                <span>{cat}</span>
                              </div>
                              <input
                                type="text"
                                value={val}
                                aria-invalid={invalid}
                                placeholder="No subfolder"
                                onChange={(e) => {
                                  const nextVal = e.target.value;
                                  const next = {
                                    ...local,
                                    categorySubfolders: {
                                      ...local.categorySubfolders,
                                      [cat]: nextVal,
                                    },
                                  };
                                  if (hasParentTraversal(nextVal)) {
                                    setLocal(next);
                                  } else {
                                    commitSettings(next, false);
                                  }
                                }}
                                className={`flex-1 h-8 px-2.5 rounded-lg bg-[#141416] border text-xs font-mono text-[#F4F4F5] focus:outline-none select-text ${
                                  invalid
                                    ? 'border-[#EF4444]'
                                    : 'border-[#3F3F46] focus:border-[#2563EB]'
                                }`}
                              />
                              <button
                                type="button"
                                onClick={() => void handleBrowseCategoryFolder(cat)}
                                title={`Pick folder for ${cat}`}
                                className="w-8 h-8 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#27272A] flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer shrink-0"
                              >
                                <FolderOpen className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  commitSettings(
                                    {
                                      ...local,
                                      categorySubfolders: {
                                        ...local.categorySubfolders,
                                        [cat]: DEFAULT_CATEGORY_SUBFOLDERS[cat],
                                      },
                                    },
                                    true
                                  )
                                }
                                title={`Reset ${cat} subfolder`}
                                className="w-8 h-8 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#27272A] flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer shrink-0"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            {invalid && (
                              <p className="text-[11px] text-[#F87171] pl-30">
                                Relative paths cannot contain &quot;..&quot;
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </section>

        {/* 3. Desktop */}
        <section className="space-y-2">
          <h2 className="px-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#71717A]">
            Desktop
          </h2>
          <div className="bg-[#141416] border border-[#27272A] rounded-[14px] divide-y divide-[#27272A] overflow-hidden">
            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <span className="text-[13px] font-medium text-[#F4F4F5]">
                Launch Rheow at Windows sign-in
              </span>
              <Switch
                checked={local.autostartEnabled}
                onChange={(checked) =>
                  commitSettings({ ...local, autostartEnabled: checked }, true)
                }
                ariaLabel="Launch Rheow at Windows sign-in"
              />
            </div>

            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <span
                className={`text-[13px] font-medium ${
                  local.autostartEnabled ? 'text-[#F4F4F5]' : 'text-[#71717A]'
                }`}
              >
                Start minimized in system tray
              </span>
              <Switch
                checked={local.startMinimized}
                disabled={!local.autostartEnabled}
                onChange={(checked) =>
                  commitSettings({ ...local, startMinimized: checked }, true)
                }
                ariaLabel="Start minimized in system tray"
              />
            </div>

            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <span className="text-[13px] font-medium text-[#F4F4F5]">
                Keep running in tray when window is closed
              </span>
              <Switch
                checked={local.closeToTray}
                onChange={(checked) =>
                  commitSettings({ ...local, closeToTray: checked }, true)
                }
                ariaLabel="Keep running in tray when window is closed"
              />
            </div>

            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <span className="text-[13px] font-medium text-[#F4F4F5]">
                Notify on download completion
              </span>
              <Switch
                checked={local.notifyOnCompletion}
                onChange={(checked) =>
                  commitSettings({ ...local, notifyOnCompletion: checked }, true)
                }
                ariaLabel="Notify on download completion"
              />
            </div>
          </div>
        </section>

        {/* 4. Browser Extension (Comments #6 & #9: NO "Offline" header badge; refresh icon next to URL input) */}
        <section className="space-y-2">
          <h2 className="px-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#71717A]">
            Browser Extension
          </h2>
          <div className="bg-[#141416] border border-[#27272A] rounded-[14px] divide-y divide-[#27272A] overflow-hidden">
            {/* Connection Banner */}
            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                {extensionConnected ? (
                  <CheckCircle2 className="w-4 h-4 text-[#34D399] shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-[#FBBF24] shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-[#F4F4F5]">
                    {extensionConnected
                      ? 'Browser extension connected'
                      : 'Browser extension not detected'}
                  </p>
                  <p className="text-[11px] text-[#71717A]">
                    {browserStatus?.extension_version
                      ? `Extension v${browserStatus.extension_version}`
                      : 'MV3 Extension'}
                    {browserStatus?.bridge?.request_count !== undefined &&
                      ` • ${browserStatus.bridge.request_count} bridge requests`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenBrowserSetup}
                className="h-8 px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open Setup Wizard</span>
              </button>
            </div>

            {/* Local Bridge Listener (refresh button next to URL box per Comment #6) */}
            <div className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <span className="text-[13px] font-medium text-[#F4F4F5]">
                Local Bridge Listener
              </span>
              <div className="flex items-center gap-2 flex-1 min-w-[240px] max-w-[360px]">
                <input
                  type="text"
                  readOnly
                  value={endpointUrl}
                  aria-label="Local bridge endpoint"
                  className="flex-1 h-8 px-2.5 rounded-lg bg-[#09090B] border border-[#3F3F46] text-xs font-mono text-[#A1A1AA] focus:outline-none select-text"
                />
                <button
                  type="button"
                  onClick={() => void fetchBrowserStatus()}
                  title="Refresh bridge status"
                  aria-label="Refresh bridge status"
                  className="w-8 h-8 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#27272A] flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] active:scale-95 transition-all cursor-pointer shrink-0"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${browserRefreshing ? 'animate-spin' : ''}`}
                  />
                </button>
              </div>
            </div>

            {/* Extension Folder */}
            <div className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <span className="text-[13px] font-medium text-[#F4F4F5]">
                Browser Extension Folder
              </span>
              <div className="flex items-center gap-2 flex-1 min-w-[240px] max-w-[440px]">
                <input
                  type="text"
                  readOnly
                  value={extensionPath || 'Bundled with Rheow'}
                  title={extensionPath}
                  aria-label="Browser extension folder path"
                  className="flex-1 h-8 px-2.5 rounded-lg bg-[#09090B] border border-[#3F3F46] text-xs font-mono text-[#A1A1AA] focus:outline-none truncate select-text"
                />
                <button
                  type="button"
                  onClick={() => void invoke('open_extension_folder')}
                  className="h-8 px-3 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#27272A] text-xs font-medium text-[#F4F4F5] flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer shrink-0"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>Open Folder</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 5. App Updates */}
        <section className="space-y-2">
          <h2 className="px-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#71717A]">
            App Updates
          </h2>
          <div className="bg-[#141416] border border-[#27272A] rounded-[14px] overflow-hidden">
            <UpdatesTab
              state={updateState}
              onCheck={onCheckUpdate}
              onDownload={onDownloadUpdate}
              onInstall={onInstallUpdate}
              onSaveSettings={onSaveUpdaterSettings}
              onViewCurrentNotes={onViewCurrentNotes}
            />
          </div>
        </section>

        {/* 6. Advanced Engine */}
        <section className="space-y-2">
          <h2 className="px-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#71717A]">
            Advanced Engine
          </h2>
          <div className="bg-[#141416] border border-[#27272A] rounded-[14px] overflow-hidden">
            <button
              type="button"
              aria-expanded={advancedOpen}
              onClick={() => setAdvancedOpen((prev) => !prev)}
              className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-[#1F1F24]/50 transition-colors cursor-pointer"
            >
              <span className="text-[13px] font-medium text-[#F4F4F5]">
                Engine &amp; Segmentation Tuning
              </span>
              <ChevronRight
                className={`w-4 h-4 text-[#A1A1AA] transition-transform duration-200 ${
                  advancedOpen ? 'rotate-90' : ''
                }`}
              />
            </button>

            <AnimatePresence initial={false}>
              {advancedOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={APPLE_SPRING}
                  className="overflow-hidden border-t border-[#27272A] divide-y divide-[#27272A]"
                >
                  <div className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
                    <span className="text-[13px] font-medium text-[#F4F4F5]">
                      Segmentation Mode
                    </span>
                    <div className="inline-flex p-0.5 rounded-lg bg-[#09090B] border border-[#27272A]">
                      {(
                        [
                          { id: 'dynamic', label: 'Dynamic Splitting' },
                          { id: 'fixed', label: 'Fixed Chunks' },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() =>
                            commitSettings({ ...local, segmentationMode: m.id }, true)
                          }
                          className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                            local.segmentationMode === m.id
                              ? 'bg-[#2563EB] text-white'
                              : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                    <span className="text-[13px] font-medium text-[#F4F4F5]">
                      Connection Timeout (seconds)
                    </span>
                    <input
                      type="number"
                      min={5}
                      max={300}
                      value={local.connectionTimeoutSeconds}
                      onChange={(e) => {
                        const val = Math.max(5, Math.min(300, Number(e.target.value) || 30));
                        commitSettings({ ...local, connectionTimeoutSeconds: val }, false);
                      }}
                      className="w-24 h-8 px-2.5 rounded-lg bg-[#09090B] border border-[#3F3F46] focus:border-[#2563EB] focus:outline-none text-xs font-mono tabular-nums text-[#F4F4F5] select-text"
                    />
                  </div>

                  <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                    <span className="text-[13px] font-medium text-[#F4F4F5]">Max Retries</span>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      value={local.maxRetries}
                      onChange={(e) => {
                        const val = Math.max(0, Math.min(50, Number(e.target.value) || 0));
                        commitSettings({ ...local, maxRetries: val }, false);
                      }}
                      className="w-24 h-8 px-2.5 rounded-lg bg-[#09090B] border border-[#3F3F46] focus:border-[#2563EB] focus:outline-none text-xs font-mono tabular-nums text-[#F4F4F5] select-text"
                    />
                  </div>

                  <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                    <span className="text-[13px] font-medium text-[#F4F4F5]">
                      Pre-allocate disk space to prevent fragmentation
                    </span>
                    <Switch
                      checked={local.preallocateDiskSpace}
                      onChange={(checked) =>
                        commitSettings({ ...local, preallocateDiskSpace: checked }, true)
                      }
                      ariaLabel="Pre-allocate disk space to prevent fragmentation"
                    />
                  </div>

                  <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                    <span className="text-[13px] font-medium text-[#F4F4F5]">
                      Validate ETag &amp; Last-Modified before resuming segments
                    </span>
                    <Switch
                      checked={local.validateResumeHeaders}
                      onChange={(checked) =>
                        commitSettings({ ...local, validateResumeHeaders: checked }, true)
                      }
                      ariaLabel="Validate ETag and Last-Modified before resuming segments"
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </section>
      </div>
    </div>
  );
};
