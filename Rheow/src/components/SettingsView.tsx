import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  FolderOpen,
  RefreshCw,
  ChevronRight,
  ExternalLink,
  Zap,
  SlidersHorizontal,
  Gauge,
  Power,
  Folder,
  Minimize2,
  Monitor,
  Bell,
  Trash2,
  Radio,
  Globe,
  Cpu,
  Clock,
  RotateCw,
  HardDrive,
  ShieldCheck,
  Lock,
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
import { FileTypeBadge } from './ui/FileTypeBadge';
import { StatusBadge } from './ui/StatusBadge';
import { Select } from './ui/Select';
import { springDefault } from '../utils/motion';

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

interface BridgeStatus {
  running: boolean;
  port: number;
  host: string;
  extension_connected: boolean;
  last_extension_seen: string | null;
}

interface BrowserIntegrationStatus {
  bridge: BridgeStatus;
  extension_path: string | null;
  extension_setup_path: string | null;
  extension_version: string | null;
}

const SPEED_PRESETS: Array<{ label: string; kbps: number }> = [
  { label: '256 KB/s', kbps: 256 },
  { label: '500 KB/s', kbps: 500 },
  { label: '1 MB/s', kbps: 1024 },
  { label: '2 MB/s', kbps: 2048 },
  { label: '5 MB/s', kbps: 5120 },
  { label: '10 MB/s', kbps: 10240 },
];

const CATEGORY_META: Array<{ key: CategorySubfolderKey; label: string; badge: string }> = [
  { key: 'Compressed', label: 'Compressed', badge: 'Compressed' },
  { key: 'Documents', label: 'Documents', badge: 'Documents' },
  { key: 'Programs', label: 'Programs', badge: 'Programs' },
  { key: 'Music', label: 'Music', badge: 'Music' },
  { key: 'Video', label: 'Video', badge: 'Video' },
  { key: 'Other', label: 'Other', badge: 'General' },
];

/**
 * 26×26 rounded-[7px] recessed icon tile matching FigCraft Settings (`40213`/`40528`/`40762`).
 */
const SettingsIconTile: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="w-[26px] h-[26px] rounded-[7px] bg-[#141416] border border-[#242429] flex items-center justify-center shrink-0">
    {children}
  </span>
);

/**
 * In-window `SettingsView` matching FigCraft `05A` (`40213`), `05B` (`40528`), and `05C` (`40762`):
 * - Centered 720px column with subtle 12px section headings and Mintify Bites cards.
 * - Zero `"6 folders"` badge, zero `"Offline"` header badge, `[↻]` directly beside URL box,
 *   zero `"Save Settings"` button or auto-save footer text.
 */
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
  const [subfoldersOpen, setSubfoldersOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [speedUnit, setSpeedUnit] = useState<'KB/s' | 'MB/s'>(() =>
    (settings.globalSpeedLimitKb || 2048) >= 1024 &&
    (settings.globalSpeedLimitKb || 2048) % 1024 === 0
      ? 'MB/s'
      : 'KB/s'
  );
  const [speedInput, setSpeedInput] = useState<string>(() => {
    const kbps = settings.globalSpeedLimitKb || 2048;
    return kbps >= 1024 && kbps % 1024 === 0 ? String(kbps / 1024) : String(kbps);
  });
  const [bridgeStatus, setBridgeStatus] = useState<BrowserIntegrationStatus | null>(null);
  const [checkingBridge, setCheckingBridge] = useState(false);
  const latestRef = useRef(settings);

  useEffect(() => {
    latestRef.current = settings;
  }, [settings]);

  const fetchBridgeStatus = async () => {
    setCheckingBridge(true);
    try {
      const info = await invoke<BrowserIntegrationStatus>('get_browser_integration_status');
      setBridgeStatus(info);
    } catch {
      setBridgeStatus(null);
    } finally {
      setCheckingBridge(false);
    }
  };

  useEffect(() => {
    void fetchBridgeStatus();
  }, []);

  const update = (patch: Partial<RheowSettings>) => {
    const next: RheowSettings = { ...latestRef.current, ...patch };
    latestRef.current = next;
    void onSave(next);
  };

  const handleBrowseFolder = async () => {
    try {
      const selected = await openDialog({
        directory: true,
        multiple: false,
        defaultPath: settings.defaultDownloadPath || undefined,
      });
      if (typeof selected === 'string' && selected.trim()) {
        update({ defaultDownloadPath: selected });
      }
    } catch {
      // Dialog unavailable in standalone browser
    }
  };

  const handleSpeedCommit = (rawVal: string, unit: 'KB/s' | 'MB/s') => {
    const parsed = parseFloat(rawVal);
    if (Number.isNaN(parsed) || parsed <= 0) return;
    const kbps = unit === 'MB/s' ? Math.round(parsed * 1024) : Math.round(parsed);
    update({ globalSpeedLimitKb: Math.max(16, kbps) });
  };

  const handleSelectPreset = (kbps: number) => {
    const nextUnit: 'KB/s' | 'MB/s' = kbps >= 1024 && kbps % 1024 === 0 ? 'MB/s' : 'KB/s';
    setSpeedUnit(nextUnit);
    setSpeedInput(nextUnit === 'MB/s' ? String(kbps / 1024) : String(kbps));
    update({ globalSpeedLimitKb: kbps });
  };

  const handleSubfolderChange = (key: CategorySubfolderKey, value: string) => {
    const merged = {
      ...DEFAULT_CATEGORY_SUBFOLDERS,
      ...(settings.categorySubfolders || {}),
      [key]: value,
    };
    update({ categorySubfolders: merged });
  };

  const handleOpenExtensionFolder = async () => {
    const path = bridgeStatus?.extension_setup_path || bridgeStatus?.extension_path;
    if (path) {
      await invoke('open_folder', { path }).catch(() => {});
    } else {
      await invoke('prepare_extension_setup')
        .then((info: unknown) => {
          const p = (info as { path?: string })?.path;
          if (p) return invoke('open_folder', { path: p });
        })
        .catch(() => {});
    }
  };

  const isBridgeRunning = bridgeStatus?.bridge?.running ?? false;
  const isExtConnected = bridgeStatus?.bridge?.extension_connected ?? false;
  const bridgePort = bridgeStatus?.bridge?.port ?? 41789;
  const bridgeUrl = `http://127.0.0.1:${bridgePort}`;
  const extFolderDisplay =
    bridgeStatus?.extension_setup_path ||
    bridgeStatus?.extension_path ||
    '%LOCALAPPDATA%\\com.rheow.app\\browser-extension';

  const currentKbps = settings.globalSpeedLimitKb || 2048;
  const segLabel = settings.segmentationMode === 'fixed' ? 'Fixed' : 'Dynamic';

  const categorySubfolders = {
    ...DEFAULT_CATEGORY_SUBFOLDERS,
    ...(settings.categorySubfolders || {}),
  };
  const anySubfolderActive = CATEGORY_SUBFOLDER_KEYS.some(
    (k) => Boolean((categorySubfolders[k] || '').trim())
  );

  return (
    <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar pt-[68px] pb-8 select-none">
      <div className="max-w-[720px] w-full mx-auto flex flex-col gap-3">
        {/* 1. Downloads & Speed */}
        <section className="flex flex-col gap-[5px]">
          <h2 className="text-[12px] font-medium text-[#A1A1AA] px-0.5">Downloads &amp; Speed</h2>
          <div className="rheow-card divide-y divide-[#1E1E22] overflow-hidden">
            {/* Default Parallel Connections */}
            <div className="px-4 py-2 flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2.5 min-w-0">
                <SettingsIconTile>
                  <Zap size={13} strokeWidth={1.8} className="text-[#60A5FA]" />
                </SettingsIconTile>
                <span className="text-[13px] font-normal text-[#F4F4F5]">
                  Default Parallel Connections
                </span>
                <StatusBadge status="queued" label={`${settings.maxConnections} Streams`} showDot />
              </div>

              <div className="inline-flex items-center gap-[2px] p-[3px] rounded-[9px] bg-[#141416] border border-[#242429]">
                {CONNECTION_COUNT_OPTIONS.filter((n) => n !== 24).map((count) => {
                  const active = settings.maxConnections === count;
                  return (
                    <button
                      key={count}
                      type="button"
                      onClick={() => update({ maxConnections: count })}
                      className={`min-w-[32px] h-[26px] px-2 rounded-[6px] border text-[12px] font-medium transition-colors ${
                        active
                          ? 'bg-[#172554] border-[#3B82F6] text-white'
                          : 'border-transparent text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F24]'
                      }`}
                    >
                      {count}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bandwidth Limiter Scope */}
            <div className="px-4 py-2 flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2.5">
                <SettingsIconTile>
                  <SlidersHorizontal size={13} strokeWidth={1.8} className="text-[#A1A1AA]" />
                </SettingsIconTile>
                <span className="text-[13px] font-normal text-[#F4F4F5]">
                  Bandwidth Limiter Scope
                </span>
              </div>

              <div className="inline-flex items-center gap-[2px] p-[3px] rounded-[9px] bg-[#141416] border border-[#242429]">
                {[
                  { id: 'global' as const, label: 'Global Cap' },
                  { id: 'per_download' as const, label: 'Per-Download' },
                ].map((opt) => {
                  const active = settings.speedLimiterMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => update({ speedLimiterMode: opt.id })}
                      className={`h-[26px] px-3 rounded-[6px] border text-[12px] font-medium transition-colors ${
                        active
                          ? 'bg-[#172554] border-[#3B82F6] text-white'
                          : 'border-transparent text-[#A1A1AA] hover:text-[#F4F4F5]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Global Speed Limiter + Presets */}
            <div className="px-4 py-[9px] flex flex-col gap-[7px]">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2.5">
                  <SettingsIconTile>
                    <Gauge size={13} strokeWidth={1.8} className="text-[#A1A1AA]" />
                  </SettingsIconTile>
                  <span className="text-[13px] font-normal text-[#F4F4F5]">
                    Global Speed Limiter
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <input
                    type="number"
                    min={1}
                    aria-label="Global speed limit"
                    value={speedInput}
                    onChange={(e) => {
                      setSpeedInput(e.target.value);
                      handleSpeedCommit(e.target.value, speedUnit);
                    }}
                    className="w-[68px] h-7 px-3 rounded-[8px] bg-[#141416] border border-[#71717A] focus:border-[#3B82F6] font-mono text-[12px] text-[#F4F4F5] focus:outline-none"
                  />
                  <Select
                    ariaLabel="Speed unit"
                    value={speedUnit}
                    onChange={(nextUnit) => {
                      setSpeedUnit(nextUnit);
                      handleSpeedCommit(speedInput, nextUnit);
                    }}
                    options={[
                      { value: 'KB/s' as const, label: 'KB/s' },
                      { value: 'MB/s' as const, label: 'MB/s' },
                    ]}
                    className="h-7 w-[80px]"
                    align="right"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-medium text-[#8B8B94] mr-0.5">Presets</span>
                {SPEED_PRESETS.map((preset) => {
                  const active = currentKbps === preset.kbps;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => handleSelectPreset(preset.kbps)}
                      className={`h-6 px-[9px] rounded-[6px] border font-mono text-[11px] transition-colors ${
                        active
                          ? 'bg-[#172554] border-[#3B82F6] text-white'
                          : 'bg-[#141416] border-[#242429] text-[#A1A1AA] hover:border-[#34343D] hover:text-[#F4F4F5]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Enable Speed Limiter on startup */}
            <div className="px-4 py-2 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <SettingsIconTile>
                  <Power size={13} strokeWidth={1.8} className="text-[#10B981]" />
                </SettingsIconTile>
                <span className="text-[13px] font-normal text-[#F4F4F5]">
                  Enable Speed Limiter automatically on startup
                </span>
              </div>
              <Switch
                checked={Boolean(settings.enableSpeedLimiterOnStartup)}
                onChange={(checked) => update({ enableSpeedLimiterOnStartup: checked })}
                ariaLabel="Enable Speed Limiter automatically on startup"
              />
            </div>
          </div>
        </section>

        {/* 2. Storage */}
        <section className="flex flex-col gap-[5px]">
          <h2 className="text-[12px] font-medium text-[#A1A1AA] px-0.5">Storage</h2>
          <div className="rheow-card divide-y divide-[#1E1E22] overflow-hidden">
            {/* Default Folder */}
            <div className="px-4 py-[7px] flex items-center justify-between gap-3 flex-wrap sm:flex-nowrap">
              <span className="text-[13px] font-normal text-[#F4F4F5] shrink-0 w-[148px]">
                Default Folder
              </span>
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <div className="flex-1 min-w-0 h-[30px] rounded-[8px] bg-[#141416] border border-[#71717A] focus-within:border-[#3B82F6] px-3 flex items-center gap-2 transition-colors">
                  <Folder size={13} className="text-[#8B8B94] shrink-0" />
                  <input
                    type="text"
                    value={settings.defaultDownloadPath || ''}
                    onChange={(e) => update({ defaultDownloadPath: e.target.value })}
                    placeholder="C:\Users\USER\Downloads\Rheow"
                    className="flex-1 bg-transparent font-mono text-[12px] text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none min-w-0"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void handleBrowseFolder()}
                  className="rheow-btn-ghost h-[30px] pl-[11px] pr-[13px] text-[12px] font-medium flex items-center gap-1.5 shrink-0"
                >
                  <FolderOpen size={13} />
                  <span>Browse…</span>
                </button>
              </div>
            </div>

            {/* Category Subfolders (NO "6 folders" badge!) */}
            <div className="flex flex-col">
              <div className="px-4 py-[7px] flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setSubfoldersOpen((v) => !v)}
                  className="flex items-center gap-2.5 text-left flex-1 min-w-0"
                >
                  <SettingsIconTile>
                    <Folder size={13} strokeWidth={1.8} className="text-[#A1A1AA]" />
                  </SettingsIconTile>
                  <span className="text-[13px] font-normal text-[#F4F4F5]">
                    Category Subfolders
                  </span>
                </button>
                <div className="flex items-center gap-3 shrink-0">
                  <Switch
                    checked={anySubfolderActive}
                    onChange={(checked) => {
                      if (checked) {
                        update({ categorySubfolders: { ...DEFAULT_CATEGORY_SUBFOLDERS } });
                      } else {
                        const cleared: Record<string, string> = {};
                        for (const k of CATEGORY_SUBFOLDER_KEYS) cleared[k] = '';
                        update({ categorySubfolders: cleared });
                      }
                    }}
                    ariaLabel="Use category subfolders"
                  />
                  <button
                    type="button"
                    onClick={() => setSubfoldersOpen((v) => !v)}
                    aria-label="Toggle category subfolders list"
                    className={`w-6 h-6 rounded-[6px] flex items-center justify-center transition-colors ${
                      subfoldersOpen ? 'text-[#F4F4F5]' : 'text-[#8B8B94] hover:text-[#F4F4F5]'
                    } hover:bg-[#1F1F24]`}
                  >
                    <ChevronRight
                      size={14}
                      className={`transition-transform duration-150 ${subfoldersOpen ? 'rotate-90' : ''}`}
                    />
                  </button>
                </div>
              </div>

              <AnimatePresence initial={false}>
                {subfoldersOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={springDefault}
                    className="overflow-hidden"
                  >
                    <div className="px-4 pb-3 pt-1.5 grid grid-cols-1 sm:grid-cols-2 gap-x-[14px] gap-y-2">
                      {CATEGORY_META.filter((m) =>
                        CATEGORY_SUBFOLDER_KEYS.includes(m.key)
                      ).map((cat) => (
                        <div key={cat.key} className="flex items-center gap-2 min-w-0">
                          <FileTypeBadge category={cat.badge} size="row" />
                          <div className="flex-1 min-w-0 h-[30px] rounded-[8px] bg-[#141416] border border-[#71717A] focus-within:border-[#3B82F6] px-3 flex items-center transition-colors">
                            <input
                              type="text"
                              aria-label={`${cat.label} subfolder`}
                              value={categorySubfolders[cat.key] || ''}
                              onChange={(e) => handleSubfolderChange(cat.key, e.target.value)}
                              className="w-full bg-transparent text-[12px] text-[#F4F4F5] focus:outline-none min-w-0"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </section>

        {/* 3. Desktop */}
        <section className="flex flex-col gap-[5px]">
          <h2 className="text-[12px] font-medium text-[#A1A1AA] px-0.5">Desktop</h2>
          <div className="rheow-card divide-y divide-[#1E1E22] overflow-hidden">
            <div className="px-4 py-[6px] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <SettingsIconTile>
                  <Power size={13} strokeWidth={1.8} className="text-[#10B981]" />
                </SettingsIconTile>
                <span className="text-[13px] font-normal text-[#F4F4F5]">
                  Launch Rheow at Windows sign-in
                </span>
              </div>
              <Switch
                checked={Boolean(settings.autostartEnabled)}
                onChange={(checked) => update({ autostartEnabled: checked })}
                ariaLabel="Launch Rheow at Windows sign-in"
              />
            </div>

            <div className="px-4 py-[6px] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <SettingsIconTile>
                  <Minimize2 size={13} strokeWidth={1.8} className="text-[#22D3EE]" />
                </SettingsIconTile>
                <span className="text-[13px] font-normal text-[#F4F4F5]">
                  Start minimized in system tray
                </span>
              </div>
              <Switch
                checked={Boolean(settings.startMinimized)}
                onChange={(checked) => update({ startMinimized: checked })}
                ariaLabel="Start minimized in system tray"
              />
            </div>

            <div className="px-4 py-[6px] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <SettingsIconTile>
                  <Monitor size={13} strokeWidth={1.8} className="text-[#F59E0B]" />
                </SettingsIconTile>
                <span className="text-[13px] font-normal text-[#F4F4F5]">
                  Keep running in tray when window is closed
                </span>
              </div>
              <Switch
                checked={Boolean(settings.closeToTray)}
                onChange={(checked) => update({ closeToTray: checked })}
                ariaLabel="Keep running in tray when window is closed"
              />
            </div>

            <div className="px-4 py-[6px] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <SettingsIconTile>
                  <Bell size={13} strokeWidth={1.8} className="text-[#60A5FA]" />
                </SettingsIconTile>
                <span className="text-[13px] font-normal text-[#F4F4F5]">
                  Notify on download completion
                </span>
              </div>
              <Switch
                checked={Boolean(settings.notifyOnCompletion)}
                onChange={(checked) => update({ notifyOnCompletion: checked })}
                ariaLabel="Notify on download completion"
              />
            </div>

            <div className="px-4 py-[6px] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <SettingsIconTile>
                  <FolderOpen size={13} strokeWidth={1.8} className="text-[#A1A1AA]" />
                </SettingsIconTile>
                <span className="text-[13px] font-normal text-[#F4F4F5]">
                  Open destination folder on finish
                </span>
              </div>
              <Switch
                checked={Boolean(settings.openFolderOnFinishDefault)}
                onChange={(checked) => update({ openFolderOnFinishDefault: checked })}
                ariaLabel="Open destination folder on finish"
              />
            </div>

            <div className="px-4 py-[6px] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <SettingsIconTile>
                  <Trash2 size={13} strokeWidth={1.8} className="text-[#A1A1AA]" />
                </SettingsIconTile>
                <span className="text-[13px] font-normal text-[#F4F4F5]">
                  Ask confirmation before deleting downloads
                </span>
              </div>
              <Switch
                checked={Boolean(settings.confirmDeletePrompt)}
                onChange={(checked) => update({ confirmDeletePrompt: checked })}
                ariaLabel="Ask confirmation before deleting downloads"
              />
            </div>
          </div>
        </section>

        {/* 4. Browser Extension (`05A` online vs `05B` offline) */}
        <section className="flex flex-col gap-[5px]">
          <h2 className="text-[12px] font-medium text-[#A1A1AA] px-0.5">Browser Extension</h2>
          <div className="rheow-card divide-y divide-[#1E1E22] overflow-hidden">
            {isBridgeRunning ? (
              <>
                <div className="px-4 py-[7px] flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2 min-w-0">
                    <Radio size={14} className="text-[#10B981] shrink-0" />
                    <span className="text-[13px] font-normal text-[#F4F4F5] truncate">
                      Local Bridge Listener · <span className="font-mono text-[#A1A1AA]">127.0.0.1:{bridgePort}</span>
                    </span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <StatusBadge status="active" label={`Active · Port ${bridgePort}`} showDot />
                    <button
                      type="button"
                      onClick={() => void fetchBridgeStatus()}
                      title="Refresh bridge status"
                      aria-label="Refresh bridge status"
                      className="w-[26px] h-[26px] rounded-[6px] bg-[#141416] border border-[#52525B] hover:border-[#71717A] text-[#A1A1AA] hover:text-[#F4F4F5] flex items-center justify-center transition-colors"
                    >
                      <RefreshCw size={12} className={checkingBridge ? 'animate-spin' : ''} />
                    </button>
                  </div>
                </div>

                <div className="px-4 py-[7px] flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Globe size={14} className="text-[#60A5FA] shrink-0" />
                    <span className="text-[13px] font-normal text-[#F4F4F5]">
                      Browser Extension
                    </span>
                    <StatusBadge
                      status={isExtConnected ? 'active' : 'idle'}
                      label={
                        isExtConnected
                          ? `Connected${bridgeStatus?.extension_version ? ` · v${bridgeStatus.extension_version}` : ''}`
                          : 'Not connected'
                      }
                      showDot
                    />
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleOpenExtensionFolder()}
                      className="rheow-btn-ghost h-[28px] pl-[11px] pr-[13px] text-[12px] font-medium flex items-center gap-1.5"
                    >
                      <FolderOpen size={13} />
                      <span>Open Folder</span>
                    </button>
                    <button
                      type="button"
                      onClick={onOpenBrowserSetup}
                      className="rheow-btn-ghost h-[28px] pl-[11px] pr-[13px] text-[12px] font-medium flex items-center gap-1.5"
                    >
                      <ExternalLink size={13} />
                      <span>Open Setup Wizard</span>
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <>
                {/* Offline Banner Strip (`05B` node 40528) */}
                <div className="px-4 py-3 bg-[#172554] flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2.5">
                    <Globe size={16} className="text-[#60A5FA] shrink-0" />
                    <span className="text-[13px] font-medium text-[#F4F4F5]">
                      Connect Your Browser Extension
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenBrowserSetup}
                    className="rheow-btn-primary h-8 pl-[11px] pr-[13px] text-[12px] font-medium flex items-center gap-1.5"
                  >
                    <ExternalLink size={13} />
                    <span>Open Setup Wizard</span>
                  </button>
                </div>

                {/* Offline Listener Row (NO "Offline" header badge; `[↻]` directly beside URL input) */}
                <div className="px-4 py-[11px] flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <Radio size={14} className="text-[#F87171] shrink-0" />
                    <span className="text-[13px] font-medium text-[#F4F4F5]">
                      Local Bridge Listener
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="flex-1 min-w-0 h-8 rounded-[8px] bg-[#141416] border border-[#EF4444] px-3 flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 font-mono text-[12px] text-[#F4F4F5] truncate">
                        <Lock size={12} className="text-[#8B8B94] shrink-0" />
                        <span>{bridgeUrl}</span>
                      </span>
                      <span className="font-mono text-[11px] text-[#F87171] shrink-0">
                        Port {bridgePort} unreachable
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void fetchBridgeStatus()}
                      title="Refresh bridge status"
                      aria-label="Refresh bridge status"
                      className="w-8 h-8 rounded-[6px] bg-[#141416] border border-[#52525B] hover:border-[#71717A] text-[#A1A1AA] hover:text-[#F4F4F5] flex items-center justify-center shrink-0 transition-colors"
                    >
                      <RefreshCw size={13} className={checkingBridge ? 'animate-spin' : ''} />
                    </button>
                  </div>
                </div>

                {/* Offline Extension Status Row */}
                <div className="px-4 py-[11px] flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] font-medium text-[#F4F4F5]">
                      Browser Extension
                    </span>
                    <StatusBadge status="idle" label="Not connected" showDot />
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex-1 min-w-0 h-8 rounded-[8px] bg-[#141416] border border-[#71717A] px-3 flex items-center gap-2">
                      <Folder size={13} className="text-[#8B8B94] shrink-0" />
                      <span className="font-mono text-[12px] text-[#A1A1AA] truncate">
                        {extFolderDisplay}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleOpenExtensionFolder()}
                      className="rheow-btn-ghost h-8 pl-[11px] pr-[13px] text-[12px] font-medium flex items-center gap-1.5 shrink-0"
                    >
                      <FolderOpen size={13} />
                      <span>Open Folder</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </section>

        {/* 5. App Updates */}
        <section className="flex flex-col gap-[5px]">
          <h2 className="text-[12px] font-medium text-[#A1A1AA] px-0.5">App Updates</h2>
          <UpdatesTab
            state={updateState}
            onCheck={onCheckUpdate}
            onDownload={onDownloadUpdate}
            onInstall={onInstallUpdate}
            onSaveSettings={onSaveUpdaterSettings}
            onViewCurrentNotes={onViewCurrentNotes}
          />
        </section>

        {/* 6. Advanced Engine (`05B` collapsed / `05C` expanded) */}
        <section className="flex flex-col gap-[5px]">
          <h2 className="text-[12px] font-medium text-[#A1A1AA] px-0.5">Advanced Engine</h2>
          <div className="rheow-card overflow-hidden">
            <button
              type="button"
              onClick={() => setAdvancedOpen((v) => !v)}
              className="w-full px-4 py-[10px] flex items-center justify-between gap-3 hover:bg-[#1F1F24]/50 transition-colors text-left"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <SettingsIconTile>
                  <Cpu size={13} strokeWidth={1.8} className="text-[#60A5FA]" />
                </SettingsIconTile>
                <span className="text-[13px] font-normal text-[#F4F4F5] truncate">
                  {advancedOpen
                    ? 'Engine Configuration'
                    : 'Segmentation, timeouts, retries & disk validation'}
                </span>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                {!advancedOpen && (
                  <StatusBadge
                    status="queued"
                    label={`${segLabel} · ${settings.connectionTimeoutSeconds}s · ${settings.maxRetries} retries`}
                    showDot
                  />
                )}
                <ChevronRight
                  size={14}
                  className={`transition-transform duration-150 ${
                    advancedOpen ? 'rotate-90 text-[#F4F4F5]' : 'text-[#8B8B94]'
                  }`}
                />
              </div>
            </button>

            <AnimatePresence initial={false}>
              {advancedOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={springDefault}
                  className="overflow-hidden border-t border-[#1E1E22]"
                >
                  <div className="divide-y divide-[#1E1E22]">
                    {/* Segmentation Mode */}
                    <div className="px-4 py-[11px] flex items-center justify-between gap-3 flex-wrap">
                      <span className="text-[13px] font-normal text-[#F4F4F5]">
                        Segmentation Mode
                      </span>
                      <div className="inline-flex items-center gap-[2px] p-[3px] rounded-[9px] bg-[#141416] border border-[#242429]">
                        {[
                          { id: 'dynamic' as const, label: 'Dynamic Splitting' },
                          { id: 'fixed' as const, label: 'Fixed Chunks' },
                        ].map((mode) => {
                          const active = (settings.segmentationMode || 'dynamic') === mode.id;
                          return (
                            <button
                              key={mode.id}
                              type="button"
                              onClick={() => update({ segmentationMode: mode.id })}
                              className={`h-[26px] px-3 rounded-[6px] border text-[12px] font-medium transition-colors ${
                                active
                                  ? 'bg-[#172554] border-[#3B82F6] text-white'
                                  : 'border-transparent text-[#A1A1AA] hover:text-[#F4F4F5]'
                              }`}
                            >
                              {mode.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Timeout & Max Retries */}
                    <div className="px-4 py-[11px] grid grid-cols-1 sm:grid-cols-2 gap-[14px]">
                      <label className="flex items-center justify-between gap-2.5">
                        <span className="text-[13px] font-normal text-[#A1A1AA] shrink-0">
                          Timeout (s)
                        </span>
                        <div className="flex-1 h-[30px] rounded-[8px] bg-[#141416] border border-[#71717A] focus-within:border-[#3B82F6] px-3 flex items-center gap-2 transition-colors">
                          <Clock size={12} className="text-[#8B8B94] shrink-0" />
                          <input
                            type="number"
                            min={5}
                            max={300}
                            value={settings.connectionTimeoutSeconds}
                            onChange={(e) => {
                              const n = parseInt(e.target.value, 10);
                              if (!Number.isNaN(n)) {
                                update({ connectionTimeoutSeconds: Math.max(5, Math.min(300, n)) });
                              }
                            }}
                            className="w-full bg-transparent font-mono text-[12px] text-[#F4F4F5] focus:outline-none"
                          />
                        </div>
                      </label>

                      <label className="flex items-center justify-between gap-2.5">
                        <span className="text-[13px] font-normal text-[#A1A1AA] shrink-0">
                          Max Retries
                        </span>
                        <div className="flex-1 h-[30px] rounded-[8px] bg-[#141416] border border-[#71717A] focus-within:border-[#3B82F6] px-3 flex items-center gap-2 transition-colors">
                          <RotateCw size={12} className="text-[#8B8B94] shrink-0" />
                          <input
                            type="number"
                            min={0}
                            max={50}
                            value={settings.maxRetries}
                            onChange={(e) => {
                              const n = parseInt(e.target.value, 10);
                              if (!Number.isNaN(n)) {
                                update({ maxRetries: Math.max(0, Math.min(50, n)) });
                              }
                            }}
                            className="w-full bg-transparent font-mono text-[12px] text-[#F4F4F5] focus:outline-none"
                          />
                        </div>
                      </label>
                    </div>

                    {/* Pre-allocate Disk Space */}
                    <div className="px-4 py-[10px] flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <SettingsIconTile>
                          <HardDrive size={13} strokeWidth={1.8} className="text-[#10B981]" />
                        </SettingsIconTile>
                        <span className="text-[13px] font-normal text-[#F4F4F5]">
                          Pre-allocate disk space to prevent fragmentation
                        </span>
                      </div>
                      <Switch
                        checked={Boolean(settings.preallocateDiskSpace)}
                        onChange={(checked) => update({ preallocateDiskSpace: checked })}
                        ariaLabel="Pre-allocate disk space to prevent fragmentation"
                      />
                    </div>

                    {/* Validate ETag & Last-Modified */}
                    <div className="px-4 py-[10px] flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <SettingsIconTile>
                          <ShieldCheck size={13} strokeWidth={1.8} className="text-[#60A5FA]" />
                        </SettingsIconTile>
                        <span className="text-[13px] font-normal text-[#F4F4F5]">
                          Validate ETag &amp; Last-Modified before resuming segments
                        </span>
                      </div>
                      <Switch
                        checked={settings.validateResumeHeaders ?? true}
                        onChange={(checked) => update({ validateResumeHeaders: checked })}
                        ariaLabel="Validate ETag and Last-Modified before resuming segments"
                      />
                    </div>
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
