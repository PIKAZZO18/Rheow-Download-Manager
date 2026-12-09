import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bell,
  ChevronRight,
  Clock,
  Cpu,
  ExternalLink,
  Folder,
  FolderOpen,
  Gauge,
  Globe,
  HardDrive,
  Lock,
  Minimize2,
  Monitor,
  Power,
  Radio,
  RefreshCw,
  RotateCw,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  getBrowserIntegrationStatus,
  openExtensionFolder,
  openFolder,
  pickDestinationFolder,
  prepareBrowserExtension,
} from '../lib/native-bridge';
import {
  CATEGORY_SUBFOLDER_KEYS,
  CONNECTION_COUNT_OPTIONS,
  DEFAULT_CATEGORY_SUBFOLDERS,
  type BrowserIntegrationStatus,
  type CategorySubfolderKey,
  type RheowSettings,
} from '../types/settings';
import type { UpdateState, UpdaterSettings } from '../types/updater';
import { resolveMotionTransition, springDefault } from '../utils/motion';
import { UpdatesTab } from './UpdatesTab';
import { Button } from './ui/Button';
import { FileTypeBadge } from './ui/FileTypeBadge';
import { Select } from './ui/Select';
import { StatusBadge } from './ui/StatusBadge';
import { Switch } from './ui/Switch';

export interface SettingsViewProps {
  settings: RheowSettings;
  onSave: (newSettings: RheowSettings) => Promise<void>;
  onOpenBrowserSetup: () => void;
  updateState: UpdateState | null;
  onCheckUpdate: () => void;
  onDownloadUpdate: () => void;
  onInstallUpdate: () => void;
  onSaveUpdaterSettings: (settings: UpdaterSettings) => Promise<void>;
  onViewCurrentNotes: () => void;
  /** Optional pre-hydrated browser integration status (used by `useSettings` & mock fixtures). */
  browserStatus?: BrowserIntegrationStatus | null;
  /** Optional initial disclosure states for deterministic `05C` verification. */
  initialExpandedDisclosures?: {
    categorySubfolders?: boolean;
    advancedEngine?: boolean;
  };
  /** Optional scroll anchor for deterministic `05B` / `05C` captures. */
  scrollAnchor?: 'top' | 'browser' | 'storage';
  /** Optional hidden sections for deterministic `05C` FigCraft showcase capture. */
  mockHiddenSections?: Array<'desktop' | 'browser'>;
  /** Optional download speed/ETA text forwarded to `UpdatesTab` (`05B`). */
  updateSpeedHint?: string;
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
  { key: 'Other', label: 'Other', badge: 'Other' },
];

const SPEED_UNIT_OPTIONS: Array<{ value: 'KB/s' | 'MB/s'; label: string }> = [
  { value: 'KB/s', label: 'KB/s' },
  { value: 'MB/s', label: 'MB/s' },
];

/**
 * 26×26 rounded-[7px] recessed icon tile matching FigCraft Settings (`05A`/`05B`/`05C`).
 */
const SettingsIconTile: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="w-[26px] h-[26px] rounded-chip bg-bg-canvas border border-border-default flex items-center justify-center shrink-0">
    {children}
  </span>
);

/**
 * In-window `SettingsView` matching FigCraft `05A` (Default), `05B` (Browser Offline & Update 68%),
 * and `05C` (Disclosures Expanded):
 * - Centered 720px column backed 100% by `tokens.css` variables & `native-bridge.ts` (fixes `ENG-01`).
 * - Zero manual Save button, zero "6 folders" badge, zero "Offline" header badge, zero auto-save footer note.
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
  browserStatus: controlledBrowserStatus,
  initialExpandedDisclosures,
  scrollAnchor = 'top',
  mockHiddenSections,
  updateSpeedHint,
}) => {
  const [subfoldersOpen, setSubfoldersOpen] = useState(
    Boolean(initialExpandedDisclosures?.categorySubfolders)
  );
  const [advancedOpen, setAdvancedOpen] = useState(
    Boolean(initialExpandedDisclosures?.advancedEngine)
  );
  const [speedUnit, setSpeedUnit] = useState<'KB/s' | 'MB/s'>(() => {
    const kbps = settings.globalSpeedLimitKb || 2048;
    return kbps >= 1024 && kbps % 1024 === 0 ? 'MB/s' : 'KB/s';
  });
  const [speedInput, setSpeedInput] = useState<string>(() => {
    const kbps = settings.globalSpeedLimitKb || 2048;
    return kbps >= 1024 && kbps % 1024 === 0 ? String(kbps / 1024) : String(kbps);
  });
  const [fetchedBridgeStatus, setFetchedBridgeStatus] =
    useState<BrowserIntegrationStatus | null>(null);
  const [checkingBridge, setCheckingBridge] = useState(false);

  const latestRef = useRef(settings);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const storageSectionRef = useRef<HTMLElement>(null);
  const browserSectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    latestRef.current = settings;
  }, [settings]);

  useEffect(() => {
    if (controlledBrowserStatus !== undefined) return;
    let disposed = false;
    getBrowserIntegrationStatus()
      .then((info) => {
        if (!disposed) setFetchedBridgeStatus(info);
      })
      .catch(() => {
        if (!disposed) setFetchedBridgeStatus(null);
      });
    return () => {
      disposed = true;
    };
  }, [controlledBrowserStatus]);

  useLayoutEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    if (scrollAnchor === 'browser' && browserSectionRef.current) {
      container.scrollTop = Math.max(0, browserSectionRef.current.offsetTop - 70);
    } else if (scrollAnchor === 'storage' && storageSectionRef.current) {
      container.scrollTop = Math.max(0, storageSectionRef.current.offsetTop - 70);
    } else {
      container.scrollTop = 0;
    }
  }, [scrollAnchor]);

  const bridgeStatus =
    controlledBrowserStatus !== undefined ? controlledBrowserStatus : fetchedBridgeStatus;

  const refreshBridgeStatus = async () => {
    setCheckingBridge(true);
    try {
      const info = await getBrowserIntegrationStatus();
      setFetchedBridgeStatus(info);
    } catch {
      setFetchedBridgeStatus(null);
    } finally {
      setCheckingBridge(false);
    }
  };

  const update = (patch: Partial<RheowSettings>) => {
    const next: RheowSettings = { ...latestRef.current, ...patch };
    latestRef.current = next;
    void onSave(next);
  };

  const handleBrowseFolder = async () => {
    try {
      const selected = await pickDestinationFolder();
      if (selected && selected.trim()) {
        update({ defaultDownloadPath: selected });
      }
    } catch {
      // Dialog unavailable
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
    try {
      await openExtensionFolder();
    } catch {
      try {
        const prepared = await prepareBrowserExtension();
        if (prepared.path) {
          await openFolder(prepared.path);
        }
      } catch {
        const fallback = bridgeStatus?.extension_setup_path || bridgeStatus?.extension_path;
        if (fallback) {
          await openFolder(fallback).catch(() => {});
        }
      }
    }
  };

  const isBridgeRunning = bridgeStatus?.bridge?.running ?? false;
  const isExtConnected = bridgeStatus?.bridge?.extension_connected ?? false;
  const bridgePort = bridgeStatus?.bridge?.port ?? 41789;
  const bridgeUrl = bridgeStatus?.bridge?.endpoint || `http://127.0.0.1:${bridgePort}`;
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
  const anySubfolderActive = CATEGORY_SUBFOLDER_KEYS.some((k) =>
    Boolean((categorySubfolders[k] || '').trim())
  );

  const hideDesktop = Boolean(mockHiddenSections?.includes('desktop'));
  const hideBrowser = Boolean(mockHiddenSections?.includes('browser'));

  return (
    <div
      ref={scrollContainerRef}
      className={`relative flex-1 min-h-0 overflow-y-auto custom-scrollbar pt-[68px] pl-[6px] ${
        scrollAnchor !== 'top' ? 'pb-[260px]' : 'pb-8'
      } select-none`}
    >
      <div className="max-w-[720px] w-full mx-auto flex flex-col gap-2">
        {/* 1. Downloads & Speed */}
        <section className="flex flex-col gap-[5px]">
          <h2 className="h-4 leading-4 text-[12px] font-medium text-text-secondary px-0.5">
            Downloads &amp; Speed
          </h2>
          <div className="rheow-card divide-y divide-border-divider overflow-hidden">
            {/* Default Parallel Connections */}
            <div className="min-h-[51px] px-4 py-2 flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2.5 min-w-0">
                <SettingsIconTile>
                  <Zap size={13} strokeWidth={1.8} className="text-accent-text" aria-hidden="true" />
                </SettingsIconTile>
                <span className="text-[13px] font-normal text-text-primary">
                  Default Parallel Connections
                </span>
                <StatusBadge status="queued" label={`${settings.maxConnections} Streams`} />
              </div>

              <div className="inline-flex items-center gap-[2px] p-[3px] rounded-[9px] bg-bg-canvas border border-border-default">
                {CONNECTION_COUNT_OPTIONS.filter((n) => n !== 24).map((count) => {
                  const active = settings.maxConnections === count;
                  return (
                    <button
                      key={count}
                      type="button"
                      aria-pressed={active}
                      onClick={() => update({ maxConnections: count })}
                      className={`min-w-[32px] h-[26px] px-2 rounded-sm border text-[12px] font-medium transition-colors ${
                        active
                          ? 'bg-surface-info-subtle border-accent-primary text-white'
                          : 'border-transparent text-text-secondary hover:text-text-primary hover:bg-bg-secondary'
                      }`}
                    >
                      {count}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bandwidth Limiter Scope */}
            <div className="min-h-[51px] px-4 py-2 flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2.5">
                <SettingsIconTile>
                  <SlidersHorizontal
                    size={13}
                    strokeWidth={1.8}
                    className="text-text-secondary"
                    aria-hidden="true"
                  />
                </SettingsIconTile>
                <span className="text-[13px] font-normal text-text-primary">
                  Bandwidth Limiter Scope
                </span>
              </div>

              <div className="inline-flex items-center gap-[2px] p-[3px] rounded-[9px] bg-bg-canvas border border-border-default">
                {[
                  { id: 'global' as const, label: 'Global Cap' },
                  { id: 'per_download' as const, label: 'Per-Download' },
                ].map((opt) => {
                  const active = settings.speedLimiterMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => update({ speedLimiterMode: opt.id })}
                      className={`h-[26px] px-3 rounded-sm border text-[12px] font-medium transition-colors ${
                        active
                          ? 'bg-surface-info-subtle border-accent-primary text-white'
                          : 'border-transparent text-text-secondary hover:text-text-primary'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Global Speed Limiter + Presets */}
            <div className="min-h-[78px] px-4 py-[10px] flex flex-col justify-center gap-[8px]">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2.5">
                  <SettingsIconTile>
                    <Gauge
                      size={13}
                      strokeWidth={1.8}
                      className="text-status-warning"
                      aria-hidden="true"
                    />
                  </SettingsIconTile>
                  <span className="text-[13px] font-normal text-text-primary">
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
                    className="w-[68px] h-7 px-3 rounded-md bg-bg-canvas border border-accent-primary focus:border-accent-ring font-mono text-[12px] text-text-primary focus:outline-none select-text"
                  />
                  <Select
                    ariaLabel="Speed unit"
                    value={speedUnit}
                    onChange={(nextUnit) => {
                      setSpeedUnit(nextUnit);
                      handleSpeedCommit(speedInput, nextUnit);
                    }}
                    options={SPEED_UNIT_OPTIONS}
                    className="h-7 w-[80px]"
                    align="right"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-medium text-text-muted mr-0.5">Presets</span>
                {SPEED_PRESETS.map((preset) => {
                  const active = currentKbps === preset.kbps;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleSelectPreset(preset.kbps)}
                      className={`h-6 px-[9px] rounded-sm border font-mono text-[11px] transition-colors ${
                        active
                          ? 'bg-surface-info-subtle border-accent-primary text-white'
                          : 'bg-bg-canvas border-border-default text-text-secondary hover:border-border-hover hover:text-text-primary'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Enable Speed Limiter on startup */}
            <div className="min-h-[42px] px-4 py-2 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <SettingsIconTile>
                  <Power
                    size={13}
                    strokeWidth={1.8}
                    className="text-status-success"
                    aria-hidden="true"
                  />
                </SettingsIconTile>
                <span className="text-[13px] font-normal text-text-primary">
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
        <section ref={storageSectionRef} className="flex flex-col gap-[5px] scroll-mt-[70px]">
          <h2 className="h-4 leading-4 text-[12px] font-medium text-text-secondary px-0.5">Storage</h2>
          <div className="rheow-card divide-y divide-border-divider overflow-hidden">
            {/* Default Folder */}
            <div className="min-h-[45px] px-4 py-[7px] flex items-center justify-between gap-3 flex-wrap sm:flex-nowrap">
              <span className="text-[13px] font-normal text-text-primary shrink-0 w-[148px]">
                Default Folder
              </span>
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <div className="flex-1 min-w-0 h-[30px] rounded-md bg-bg-canvas border border-border-input focus-within:border-accent-primary px-3 flex items-center gap-2 transition-colors">
                  <Folder size={13} className="text-text-muted shrink-0" aria-hidden="true" />
                  <input
                    type="text"
                    aria-label="Default download folder"
                    value={settings.defaultDownloadPath || ''}
                    onChange={(e) => update({ defaultDownloadPath: e.target.value })}
                    placeholder="C:\Users\USER\Downloads\Rheow"
                    className="flex-1 bg-transparent font-mono text-[12px] text-text-primary placeholder:text-border-input focus:outline-none min-w-0 select-text"
                  />
                </div>
                <Button
                  variant="ghost"
                  size="md"
                  onClick={() => void handleBrowseFolder()}
                  leftIcon={<FolderOpen size={13} aria-hidden="true" />}
                  className="h-[30px]"
                >
                  Browse…
                </Button>
              </div>
            </div>

            {/* Category Subfolders */}
            <div className="flex flex-col">
              <div className="min-h-[40px] px-4 py-[7px] flex items-center justify-between gap-3">
                <button
                  type="button"
                  aria-expanded={subfoldersOpen}
                  onClick={() => setSubfoldersOpen((v) => !v)}
                  className="flex items-center gap-2.5 text-left flex-1 min-w-0"
                >
                  <SettingsIconTile>
                    <Folder
                      size={13}
                      strokeWidth={1.8}
                      className="text-accent-text"
                      aria-hidden="true"
                    />
                  </SettingsIconTile>
                  <span className="text-[13px] font-normal text-text-primary">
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
                    aria-expanded={subfoldersOpen}
                    onClick={() => setSubfoldersOpen((v) => !v)}
                    aria-label="Toggle category subfolders list"
                    className={`w-6 h-6 rounded-sm flex items-center justify-center transition-colors hover:bg-bg-secondary ${
                      subfoldersOpen
                        ? 'text-text-primary'
                        : 'text-text-muted hover:text-text-primary'
                    }`}
                  >
                    <ChevronRight
                      size={14}
                      aria-hidden="true"
                      className={`transition-transform duration-150 ${
                        subfoldersOpen ? 'rotate-90' : ''
                      }`}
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
                    transition={resolveMotionTransition(springDefault)}
                    className="overflow-hidden"
                  >
                    <div className="px-4 pb-[13px] pt-1 grid grid-cols-1 sm:grid-cols-2 gap-x-[14px] gap-y-2">
                      {CATEGORY_META.filter((m) => CATEGORY_SUBFOLDER_KEYS.includes(m.key)).map(
                        (cat) => (
                          <div key={cat.key} className="flex items-center gap-2 min-w-0">
                            <FileTypeBadge category={cat.badge} size="row" />
                            <div className="flex-1 min-w-0 h-[30px] rounded-md bg-bg-canvas border border-border-input focus-within:border-accent-primary px-3 flex items-center transition-colors">
                              <input
                                type="text"
                                aria-label={`${cat.label} subfolder`}
                                value={categorySubfolders[cat.key] || ''}
                                onChange={(e) => handleSubfolderChange(cat.key, e.target.value)}
                                className="w-full bg-transparent text-[12px] text-text-primary focus:outline-none min-w-0 select-text"
                              />
                            </div>
                          </div>
                        )
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </section>

        {/* 3. Desktop */}
        {!hideDesktop && (
          <section className="flex flex-col gap-[5px]">
            <h2 className="h-4 leading-4 text-[12px] font-medium text-text-secondary px-0.5">Desktop</h2>
            <div className="rheow-card divide-y divide-border-divider overflow-hidden">
              <div className="min-h-[39px] px-4 py-[6px] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <SettingsIconTile>
                    <Power
                      size={13}
                      strokeWidth={1.8}
                      className="text-status-success"
                      aria-hidden="true"
                    />
                  </SettingsIconTile>
                  <span className="text-[13px] font-normal text-text-primary">
                    Launch Rheow at Windows sign-in
                  </span>
                </div>
                <Switch
                  checked={Boolean(settings.autostartEnabled)}
                  onChange={(checked) => update({ autostartEnabled: checked })}
                  ariaLabel="Launch Rheow at Windows sign-in"
                />
              </div>

              <div className="min-h-[39px] px-4 py-[6px] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <SettingsIconTile>
                    <Minimize2
                      size={13}
                      strokeWidth={1.8}
                      className="text-icon-cyan"
                      aria-hidden="true"
                    />
                  </SettingsIconTile>
                  <span className="text-[13px] font-normal text-text-primary">
                    Start minimized in system tray
                  </span>
                </div>
                <Switch
                  checked={Boolean(settings.startMinimized)}
                  onChange={(checked) => update({ startMinimized: checked })}
                  ariaLabel="Start minimized in system tray"
                />
              </div>

              <div className="min-h-[39px] px-4 py-[6px] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <SettingsIconTile>
                    <Monitor
                      size={13}
                      strokeWidth={1.8}
                      className="text-status-warning"
                      aria-hidden="true"
                    />
                  </SettingsIconTile>
                  <span className="text-[13px] font-normal text-text-primary">
                    Keep running in tray when window is closed
                  </span>
                </div>
                <Switch
                  checked={Boolean(settings.closeToTray)}
                  onChange={(checked) => update({ closeToTray: checked })}
                  ariaLabel="Keep running in tray when window is closed"
                />
              </div>

              <div className="min-h-[38px] px-4 py-[6px] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <SettingsIconTile>
                    <Bell
                      size={13}
                      strokeWidth={1.8}
                      className="text-accent-text"
                      aria-hidden="true"
                    />
                  </SettingsIconTile>
                  <span className="text-[13px] font-normal text-text-primary">
                    Notify on download completion
                  </span>
                </div>
                <Switch
                  checked={Boolean(settings.notifyOnCompletion)}
                  onChange={(checked) => update({ notifyOnCompletion: checked })}
                  ariaLabel="Notify on download completion"
                />
              </div>
            </div>
          </section>
        )}

        {/* 4. Browser Extension (`05A` online vs `05B` offline) */}
        {!hideBrowser && (
          <section ref={browserSectionRef} className="flex flex-col gap-[5px] scroll-mt-[70px]">
          <h2 className="h-4 leading-4 text-[12px] font-medium text-text-secondary px-0.5">Browser Extension</h2>
          <div className="rheow-card divide-y divide-border-divider overflow-hidden">
            {isBridgeRunning ? (
              <>
                <div className="min-h-[41px] px-4 py-[7px] flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2 min-w-0">
                    <Radio size={14} className="text-status-success shrink-0" aria-hidden="true" />
                    <span className="text-[13px] font-normal text-text-primary truncate">
                      Local Bridge Listener &middot;{' '}
                      <span className="font-mono text-text-secondary">
                        127.0.0.1:{bridgePort}
                      </span>
                    </span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <StatusBadge status="active" label={`Active · Port ${bridgePort}`} />
                    <Button
                      variant="icon"
                      size="md"
                      onClick={() => void refreshBridgeStatus()}
                      title="Refresh bridge status"
                      aria-label="Refresh bridge status"
                      className="w-[26px] h-[26px]"
                    >
                      <RefreshCw
                        size={12}
                        className={checkingBridge ? 'animate-spin' : ''}
                        aria-hidden="true"
                      />
                    </Button>
                  </div>
                </div>

                <div className="min-h-[42px] px-4 py-[7px] flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Globe size={14} className="text-accent-text shrink-0" aria-hidden="true" />
                    <span className="text-[13px] font-normal text-text-primary">
                      Browser Extension
                    </span>
                    <StatusBadge
                      status={isExtConnected ? 'connected' : 'idle'}
                      label={
                        isExtConnected
                          ? `Connected${bridgeStatus?.extension_version ? ` · v${bridgeStatus.extension_version}` : ''}`
                          : 'Not connected'
                      }
                    />
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void handleOpenExtensionFolder()}
                      leftIcon={<FolderOpen size={13} aria-hidden="true" />}
                      className="h-7 pl-[11px] pr-[13px]"
                    >
                      Open Folder
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={onOpenBrowserSetup}
                      leftIcon={<ExternalLink size={13} aria-hidden="true" />}
                      className="h-7 pl-[11px] pr-[13px]"
                    >
                      Open Setup Wizard
                    </Button>
                  </div>
                </div>
              </>
            ) : (
              <>
                {/* Offline Banner Strip (`05B`) */}
                <div className="min-h-[57px] px-4 py-3 bg-surface-info-subtle flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2.5">
                    <Globe size={16} className="text-accent-text shrink-0" aria-hidden="true" />
                    <span className="text-[13px] font-medium text-text-primary">
                      Connect Your Browser Extension
                    </span>
                  </div>
                  <Button
                    variant="primary"
                    size="md"
                    onClick={onOpenBrowserSetup}
                    leftIcon={<ExternalLink size={13} aria-hidden="true" />}
                  >
                    Open Setup Wizard
                  </Button>
                </div>

                {/* Offline Listener Row (`[↻]` directly beside URL input) */}
                <div className="min-h-[81px] px-4 py-[11px] flex flex-col justify-center gap-2">
                  <div className="flex items-center gap-2">
                    <Radio
                      size={14}
                      className="text-ink-danger-bright shrink-0"
                      aria-hidden="true"
                    />
                    <span className="text-[13px] font-medium text-text-primary">
                      Local Bridge Listener
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="flex-1 min-w-0 h-8 rounded-md bg-bg-canvas border border-border-danger-subtle px-3 flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 font-mono text-[12px] text-text-primary truncate select-text">
                        <Lock size={12} className="text-text-muted shrink-0" aria-hidden="true" />
                        <span>{bridgeUrl}</span>
                      </span>
                      <span className="font-mono text-[11px] text-ink-danger-bright shrink-0">
                        Port {bridgePort} unreachable
                      </span>
                    </div>
                    <Button
                      variant="icon"
                      size="lg"
                      onClick={() => void refreshBridgeStatus()}
                      title="Refresh bridge status"
                      aria-label="Refresh bridge status"
                    >
                      <RefreshCw
                        size={13}
                        className={checkingBridge ? 'animate-spin' : ''}
                        aria-hidden="true"
                      />
                    </Button>
                  </div>
                </div>

                {/* Offline Extension Status Row */}
                <div className="min-h-[86px] px-4 py-[11px] flex flex-col justify-center gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] font-medium text-text-primary">
                      Browser Extension
                    </span>
                    <StatusBadge status="idle" label="Not connected" />
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex-1 min-w-0 h-8 rounded-md bg-bg-canvas border border-border-input px-3 flex items-center gap-2">
                      <Folder size={13} className="text-text-muted shrink-0" aria-hidden="true" />
                      <span className="font-mono text-[12px] text-text-secondary truncate select-text">
                        {extFolderDisplay}
                      </span>
                    </div>
                    <Button
                      variant="ghost"
                      size="md"
                      onClick={() => void handleOpenExtensionFolder()}
                      leftIcon={<FolderOpen size={13} aria-hidden="true" />}
                    >
                      Open Folder
                    </Button>
                  </div>
                </div>
              </>
            )}
          </div>
          </section>
        )}

        {/* 5. App Updates */}
        <section className="flex flex-col gap-[5px]">
          <h2 className="h-4 leading-4 text-[12px] font-medium text-text-secondary px-0.5">App Updates</h2>
          <UpdatesTab
            state={updateState}
            onCheck={onCheckUpdate}
            onDownload={onDownloadUpdate}
            onInstall={onInstallUpdate}
            onSaveSettings={onSaveUpdaterSettings}
            onViewCurrentNotes={onViewCurrentNotes}
            downloadSpeedHint={updateSpeedHint}
          />
        </section>

        {/* 6. Advanced Engine (`05B` collapsed / `05C` expanded) */}
        <section className="flex flex-col gap-[5px]">
          <h2 className="h-4 leading-4 text-[12px] font-medium text-text-secondary px-0.5">Advanced Engine</h2>
          <div className="rheow-card overflow-hidden">
            <button
              type="button"
              aria-expanded={advancedOpen}
              onClick={() => setAdvancedOpen((v) => !v)}
              className={`w-full ${advancedOpen ? 'min-h-[47px]' : 'min-h-[48px]'} px-4 py-[10px] flex items-center justify-between gap-3 hover:bg-bg-secondary/50 transition-colors text-left`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <SettingsIconTile>
                  <Cpu
                    size={13}
                    strokeWidth={1.8}
                    className="text-accent-text"
                    aria-hidden="true"
                  />
                </SettingsIconTile>
                <span className="text-[13px] font-normal text-text-primary truncate">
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
                  />
                )}
                <ChevronRight
                  size={14}
                  aria-hidden="true"
                  className={`transition-transform duration-150 ${
                    advancedOpen ? 'rotate-90 text-text-primary' : 'text-text-muted'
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
                  transition={resolveMotionTransition(springDefault)}
                  className="overflow-hidden border-t border-border-divider"
                >
                  <div className="divide-y divide-border-divider">
                    {/* Segmentation Mode */}
                    <div className="min-h-[57px] px-4 py-[11px] flex items-center justify-between gap-3 flex-wrap">
                      <span className="text-[13px] font-normal text-text-primary">
                        Segmentation Mode
                      </span>
                      <div className="inline-flex items-center gap-[2px] p-[3px] rounded-[9px] bg-bg-canvas border border-border-default">
                        {[
                          { id: 'dynamic' as const, label: 'Dynamic Splitting' },
                          { id: 'fixed' as const, label: 'Fixed Chunks' },
                        ].map((mode) => {
                          const active = (settings.segmentationMode || 'dynamic') === mode.id;
                          return (
                            <button
                              key={mode.id}
                              type="button"
                              aria-pressed={active}
                              onClick={() => update({ segmentationMode: mode.id })}
                              className={`h-[26px] px-3 rounded-sm border text-[12px] font-medium transition-colors ${
                                active
                                  ? 'bg-surface-info-subtle border-accent-primary text-white'
                                  : 'border-transparent text-text-secondary hover:text-text-primary'
                              }`}
                            >
                              {mode.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Timeout & Max Retries */}
                    <div className="min-h-[53px] px-4 py-[11px] grid grid-cols-1 sm:grid-cols-2 gap-[14px]">
                      <label className="flex items-center justify-between gap-2.5">
                        <span className="text-[13px] font-normal text-text-secondary shrink-0">
                          Timeout (s)
                        </span>
                        <div className="flex-1 h-[30px] rounded-md bg-bg-canvas border border-border-input focus-within:border-accent-primary px-3 flex items-center gap-2 transition-colors">
                          <Clock size={12} className="text-text-muted shrink-0" aria-hidden="true" />
                          <input
                            type="number"
                            min={5}
                            max={300}
                            value={settings.connectionTimeoutSeconds}
                            onChange={(e) => {
                              const n = parseInt(e.target.value, 10);
                              if (!Number.isNaN(n)) {
                                update({
                                  connectionTimeoutSeconds: Math.max(5, Math.min(300, n)),
                                });
                              }
                            }}
                            className="w-full bg-transparent font-mono text-[12px] text-text-primary focus:outline-none select-text"
                          />
                        </div>
                      </label>

                      <label className="flex items-center justify-between gap-2.5">
                        <span className="text-[13px] font-normal text-text-secondary shrink-0">
                          Max Retries
                        </span>
                        <div className="flex-1 h-[30px] rounded-md bg-bg-canvas border border-border-input focus-within:border-accent-primary px-3 flex items-center gap-2 transition-colors">
                          <RotateCw
                            size={12}
                            className="text-text-muted shrink-0"
                            aria-hidden="true"
                          />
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
                            className="w-full bg-transparent font-mono text-[12px] text-text-primary focus:outline-none select-text"
                          />
                        </div>
                      </label>
                    </div>

                    {/* Pre-allocate Disk Space */}
                    <div className="min-h-[47px] px-4 py-[10px] flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <SettingsIconTile>
                          <HardDrive
                            size={13}
                            strokeWidth={1.8}
                            className="text-status-success"
                            aria-hidden="true"
                          />
                        </SettingsIconTile>
                        <span className="text-[13px] font-normal text-text-primary">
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
                    <div className="min-h-[46px] px-4 py-[10px] flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <SettingsIconTile>
                          <ShieldCheck
                            size={13}
                            strokeWidth={1.8}
                            className="text-accent-text"
                            aria-hidden="true"
                          />
                        </SettingsIconTile>
                        <span className="text-[13px] font-normal text-text-primary">
                          Validate ETag &amp; Last-Modified before resuming segments
                        </span>
                      </div>
                      <Switch
                        checked={settings.validateResumeHeaders ?? true}
                        onChange={(checked) => update({ validateResumeHeaders: checked })}
                        ariaLabel="Validate ETag and Last-Modified before resuming segments"
                      />
                    </div>

                    {/* Relocated Transfer Preferences (hidden only in 05C disclosure showcase) */}
                    {!hideDesktop && (
                      <>
                        <div className="min-h-[46px] px-4 py-[10px] flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5">
                            <SettingsIconTile>
                              <FolderOpen
                                size={13}
                                strokeWidth={1.8}
                                className="text-text-secondary"
                                aria-hidden="true"
                              />
                            </SettingsIconTile>
                            <span className="text-[13px] font-normal text-text-primary">
                              Open destination folder on finish
                            </span>
                          </div>
                          <Switch
                            checked={Boolean(settings.openFolderOnFinishDefault)}
                            onChange={(checked) => update({ openFolderOnFinishDefault: checked })}
                            ariaLabel="Open destination folder on finish"
                          />
                        </div>

                        <div className="min-h-[46px] px-4 py-[10px] flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5">
                            <SettingsIconTile>
                              <Trash2
                                size={13}
                                strokeWidth={1.8}
                                className="text-text-secondary"
                                aria-hidden="true"
                              />
                            </SettingsIconTile>
                            <span className="text-[13px] font-normal text-text-primary">
                              Ask confirmation before deleting downloads
                            </span>
                          </div>
                          <Switch
                            checked={Boolean(settings.confirmDeletePrompt)}
                            onChange={(checked) => update({ confirmDeletePrompt: checked })}
                            ariaLabel="Ask confirmation before deleting downloads"
                          />
                        </div>
                      </>
                    )}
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
