import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  Check,
  CircleDot,
  Clock,
  FolderOpen,
  Gauge,
  HardDrive,
  Layers,
  Link2,
  ListOrdered,
  LogOut,
  Minus,
  Moon,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Power,
  Tag,
  XCircle,
} from 'lucide-react';
import type { DownloadItem } from '../types/download';
import type {
  QueueDetails,
  QueueRecord,
  SchedulerActionOnFinish,
  SchedulerSettings,
} from '../types/settings';
import { formatBytes } from '../utils/format';
import { POPOVER_VARIANTS, resolveMotionTransition, springSnappy } from '../utils/motion';
import { TimePicker } from './TimePicker';
import { Button } from './ui/Button';
import { Checkbox } from './ui/Checkbox';
import { FileTypeBadge } from './ui/FileTypeBadge';
import { Select } from './ui/Select';
import { StatusBadge } from './ui/StatusBadge';
import { Switch } from './ui/Switch';

export interface SchedulerViewProps {
  settings: SchedulerSettings;
  queueDetails: QueueDetails;
  queues: QueueRecord[];
  queuedDownloads: DownloadItem[];
  onSaveSettings: (updated: SchedulerSettings, isMasterToggle?: boolean) => Promise<void>;
  onStartQueue: (queueId?: string) => void;
  onPauseQueue: (queueId?: string) => void;
  onResumeDownload?: (id: string) => void;
  onStartDownloadNow?: (id: string) => void;
  onCancelDownload?: (id: string) => void;
  onOpenFolder?: (path: string) => void;
  onOpenAddModal: () => void;
  /** Optional mock-fixture control to open a TimePicker on mount (`03D`). */
  initialTimePickerOpen?: 'start' | 'stop' | null;
  /** Optional mock-fixture control to display the inline `Saved` feedback pill (`03A`/`03C`). */
  initialSavedIndicator?: boolean;
  /** Optional toggle for showing the Target Queue dropdown inside Queue & Completion. */
  showTargetQueueSelector?: boolean;
}

const WEEKDAYS = [
  { id: 1, label: 'Mon' },
  { id: 2, label: 'Tue' },
  { id: 3, label: 'Wed' },
  { id: 4, label: 'Thu' },
  { id: 5, label: 'Fri' },
  { id: 6, label: 'Sat' },
  { id: 7, label: 'Sun' },
];

const POST_ACTIONS: Array<{
  id: SchedulerActionOnFinish;
  label: string;
  icon: React.FC<{ size?: number; strokeWidth?: number; className?: string }>;
}> = [
  { id: 'none', label: 'Do Nothing', icon: AlertCircle },
  { id: 'shutdown', label: 'Shutdown PC', icon: Power },
  { id: 'sleep', label: 'Sleep PC', icon: Moon },
  { id: 'quit', label: 'Quit Rheow', icon: LogOut },
];

function extractHost(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

function formatQueuedBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const mb = 1024 * 1024;
  if (bytes >= mb && bytes < 1024 * mb) {
    const val = bytes / mb;
    if (val >= 100) return `${Math.round(val)} MB`;
    if (val >= 10) return `${val.toFixed(1)} MB`;
    return `${val.toFixed(2)} MB`;
  }
  return formatBytes(bytes);
}

/**
 * `SchedulerView` matching FigCraft `03A` (Active), `03B` (Off), `03C` (Empty Queue),
 * and `03D` (TimePicker Popover). Auto-saves every change without manual save buttons
 * or redundant summary subtitles (`AGENTS.md §6`).
 */
export const SchedulerView: React.FC<SchedulerViewProps> = ({
  settings,
  queueDetails,
  queues,
  queuedDownloads,
  onSaveSettings,
  onStartQueue,
  onPauseQueue,
  onResumeDownload,
  onStartDownloadNow,
  onCancelDownload,
  onOpenFolder,
  onOpenAddModal,
  initialTimePickerOpen = null,
  initialSavedIndicator = false,
  showTargetQueueSelector = false,
}) => {
  const [draftOverride, setDraftOverride] = useState<SchedulerSettings | null>(null);
  const [justSaved, setJustSaved] = useState(initialSavedIndicator);
  const [startPickerOpen, setStartPickerOpen] = useState(initialTimePickerOpen === 'start');
  const [stopPickerOpen, setStopPickerOpen] = useState(initialTimePickerOpen === 'stop');
  const [openMenu, setOpenMenu] = useState<{
    item: DownloadItem;
    anchorRect: DOMRect;
  } | null>(null);
  const [menuPos, setMenuPos] = useState<{ left: number; top: number; placement: 'bottom' | 'top' }>({
    left: 0,
    top: 0,
    placement: 'bottom',
  });
  const saveTimerRef = useRef<number | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, []);

  useLayoutEffect(() => {
    if (!openMenu) return;
    const menuWidth = 204;
    const measuredHeight = menuRef.current?.getBoundingClientRect().height || 124;
    const { anchorRect } = openMenu;
    const left = Math.max(8, Math.min(anchorRect.right - menuWidth, window.innerWidth - menuWidth - 8));
    const fitsBelow = anchorRect.bottom + 6 + measuredHeight <= window.innerHeight - 8;
    const top = fitsBelow
      ? anchorRect.bottom + 6
      : Math.max(8, anchorRect.top - measuredHeight - 6);
    setMenuPos({ left, top, placement: fitsBelow ? 'bottom' : 'top' });
  }, [openMenu]);

  useEffect(() => {
    if (!openMenu) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (menuRef.current && !menuRef.current.contains(target)) {
        setOpenMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpenMenu(null);
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const items = menuRef.current?.querySelectorAll<HTMLButtonElement>(
          '[role="menuitem"]:not(:disabled)'
        );
        if (!items || items.length === 0) return;
        const arr = Array.from(items);
        const currentIdx = arr.indexOf(document.activeElement as HTMLButtonElement);
        const delta = e.key === 'ArrowDown' ? 1 : -1;
        const nextIdx = currentIdx < 0 ? 0 : (currentIdx + delta + arr.length) % arr.length;
        arr[nextIdx]?.focus();
      }
    };
    const onViewportChange = () => setOpenMenu(null);
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onViewportChange);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onViewportChange);
    };
  }, [openMenu]);

  const formState = draftOverride ?? settings;

  const persist = async (next: SchedulerSettings, isMasterToggle = false) => {
    setDraftOverride(next);
    try {
      await onSaveSettings(next, isMasterToggle);
      setJustSaved(true);
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => setJustSaved(false), 1800);
    } finally {
      setDraftOverride(null);
    }
  };

  const targetQueueId = formState.targetQueueId || 'main';
  const targetQueue = queues.find((q) => q.id === targetQueueId);
  const isQueueRunning = targetQueue ? targetQueue.isRunning : queueDetails.isRunning;

  const targetQueueItems = queuedDownloads.filter(
    (item) => (item.queueId || 'main') === targetQueueId
  );
  const usingFallbackAll =
    targetQueueItems.length === 0 && queuedDownloads.length > 0 && targetQueueId === 'main';
  const displayedQueuedDownloads = usingFallbackAll ? queuedDownloads : targetQueueItems;

  const queueNameById = new Map(queues.map((q) => [q.id, q.name]));
  const handleStartNow = (id: string) => {
    if (onStartDownloadNow) {
      onStartDownloadNow(id);
    } else {
      onResumeDownload?.(id);
    }
  };

  const activeDays =
    formState.days && formState.days.length > 0 ? formState.days : [1, 2, 3, 4, 5, 6, 7];
  const isEveryday = activeDays.length === 7;
  const isWeekdays =
    activeDays.length === 5 && [1, 2, 3, 4, 5].every((d) => activeDays.includes(d));
  const isWeekends =
    activeDays.length === 2 && [6, 7].every((d) => activeDays.includes(d));
  const stopEnabled = Boolean(formState.stopTime);

  const toggleDay = (dayId: number) => {
    const exists = activeDays.includes(dayId);
    let nextDays = exists
      ? activeDays.filter((d) => d !== dayId)
      : [...activeDays, dayId].sort((a, b) => a - b);
    if (nextDays.length === 0) nextDays = [dayId];
    void persist({ ...formState, days: nextDays.length === 7 ? [] : nextDays });
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar flex flex-col gap-4 pr-0.5 select-none">
      {/* Top Master Switch Card (`03A`/`03B`/`03C`/`03D`) */}
      <div className="rheow-card-elevated min-h-[60px] px-4 py-3 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-[34px] h-[34px] rounded-[9px] border flex items-center justify-center shrink-0 transition-colors ${
              formState.enabled
                ? 'bg-surface-success-subtle border-border-success-subtle text-status-success'
                : 'bg-bg-secondary border-border-hover text-text-muted'
            }`}
          >
            <Clock size={16} strokeWidth={1.8} aria-hidden="true" />
          </div>
          <div className="flex items-center gap-2.5 min-w-0">
            <h2 className="text-[14px] font-semibold text-text-primary truncate">
              Download Scheduler
            </h2>
            <StatusBadge
              status={formState.enabled ? 'active' : 'idle'}
              label={formState.enabled ? 'Active' : 'Off'}
            />
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {justSaved && formState.enabled && (
            <span className="inline-flex items-center gap-[5px] text-[11px] font-medium text-status-success">
              <Check size={12} strokeWidth={2.4} aria-hidden="true" />
              <span>Saved</span>
            </span>
          )}
          <span className="text-[12px] font-medium text-text-secondary">
            {formState.enabled ? 'Enabled' : 'Disabled'}
          </span>
          <Switch
            checked={formState.enabled}
            onChange={(checked) => void persist({ ...formState, enabled: checked }, true)}
            ariaLabel="Enable Download Scheduler"
          />
        </div>
      </div>

      {/* 2-Column Bento Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 shrink-0">
        {/* Left Card: Execution Schedule */}
        <div className="rheow-card p-4 flex flex-col gap-3.5">
          <div className="flex items-center justify-between gap-2 flex-wrap min-h-[28px]">
            <div className="flex items-center gap-2 min-w-0 shrink-0">
              <Clock size={14} strokeWidth={1.8} className="text-accent-text shrink-0" aria-hidden="true" />
              <h3 className="text-[13px] font-medium text-text-primary whitespace-nowrap">
                Execution Schedule
              </h3>
            </div>

            {/* Day Presets */}
            <div className="inline-flex items-center gap-[2px] p-[2px] rounded-md bg-bg-canvas border border-border-default shrink-0">
              {[
                { label: 'Everyday', active: isEveryday, days: [] as number[] },
                { label: 'Weekdays', active: isWeekdays, days: [1, 2, 3, 4, 5] },
                { label: 'Weekends', active: isWeekends, days: [6, 7] },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => void persist({ ...formState, days: preset.days })}
                  className={`h-[22px] px-2 rounded-sm text-[11px] font-medium border transition-colors whitespace-nowrap ${
                    preset.active
                      ? startPickerOpen || stopPickerOpen
                        ? 'bg-surface-info-subtle border-accent-primary text-white'
                        : 'bg-bg-popover border-border-hover text-text-primary'
                      : 'border-transparent text-text-muted hover:text-text-primary'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Symmetrical Start / Stop Time Subcards */}
          <div className="grid grid-cols-2 gap-3">
            <div
              className={`min-h-[82px] rounded-popover border p-3 flex flex-col gap-2 transition-colors ${
                startPickerOpen
                  ? 'bg-bg-popover border-accent-primary'
                  : 'bg-bg-canvas border-border-default hover:border-border-hover'
              }`}
            >
              <div className="h-[22px] flex items-center justify-between">
                <span
                  className={`text-[11px] font-medium transition-colors ${
                    startPickerOpen ? 'text-ink-info-light' : 'text-text-muted'
                  }`}
                >
                  Start Queue At
                </span>
              </div>
              <TimePicker
                id="scheduler-start-time"
                label="Start Time"
                value={formState.startTime || '02:00'}
                presets={['00:00', '02:00', '04:00']}
                initialOpen={initialTimePickerOpen === 'start'}
                onOpenChange={setStartPickerOpen}
                onChange={(val) => void persist({ ...formState, startTime: val })}
              />
            </div>

            <div
              className={`min-h-[82px] rounded-popover border p-3 flex flex-col gap-2 transition-all ${
                stopPickerOpen
                  ? 'bg-bg-popover border-accent-primary'
                  : 'bg-bg-canvas border-border-default hover:border-border-hover'
              } ${!formState.enabled ? 'opacity-65' : ''}`}
            >
              <div className="h-[22px] flex items-center justify-between gap-2">
                <span
                  className={`text-[11px] font-medium transition-colors ${
                    stopPickerOpen ? 'text-ink-info-light' : 'text-text-muted'
                  }`}
                >
                  Stop Queue At
                </span>
                <Checkbox
                  id="scheduler-stop-enabled"
                  checked={stopEnabled}
                  onChange={(checked) =>
                    void persist({
                      ...formState,
                      stopTime: checked ? formState.stopTime || '06:00' : null,
                    })
                  }
                  label="On"
                />
              </div>
              <TimePicker
                id="scheduler-stop-time"
                label="Stop Time"
                value={formState.stopTime || '06:00'}
                disabled={!stopEnabled}
                presets={['04:00', '06:00', '08:00']}
                initialOpen={initialTimePickerOpen === 'stop'}
                onOpenChange={setStopPickerOpen}
                onChange={(val) => void persist({ ...formState, stopTime: val })}
              />
            </div>
          </div>

          {/* Active Days */}
          <div className={`flex flex-col gap-2 transition-opacity ${!formState.enabled ? 'opacity-65' : ''}`}>
            <div className="flex items-center justify-between text-[11px] font-medium">
              <span className="text-text-muted">Active Days</span>
              <span className="text-text-secondary">
                {!formState.enabled
                  ? 'Paused'
                  : activeDays.length === 7
                    ? 'All 7 days'
                    : `${activeDays.length} days`}
              </span>
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {WEEKDAYS.map((day) => {
                const active = activeDays.includes(day.id);
                return (
                  <button
                    key={day.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleDay(day.id)}
                    className={`h-8 rounded-md text-[12px] font-medium transition-colors ${
                      active
                        ? 'bg-accent-blue hover:bg-accent-hover text-white'
                        : 'bg-bg-canvas border border-border-default text-text-muted hover:border-border-hover hover:text-text-primary'
                    }`}
                  >
                    {day.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Card: Queue & Completion */}
        <div className="rheow-card p-4 flex flex-col gap-3.5">
          <div className="flex items-center justify-between gap-2 min-h-[24px]">
            <div className="flex items-center gap-2">
              <Layers size={14} strokeWidth={1.8} className="text-status-success" aria-hidden="true" />
              <h3 className="text-[13px] font-medium text-text-primary">Queue &amp; Completion</h3>
            </div>
            <StatusBadge
              status={isQueueRunning ? 'running' : 'idle'}
              label={isQueueRunning ? 'Queue Running' : 'Queue Idle'}
            />
          </div>

          {/* Max Concurrent Stepper (`238×42px`) + Pause/Start Queue Button (`42px`) */}
          <div className="flex items-center justify-between gap-3">
            <div className="w-full max-w-[238px] min-w-0 h-[42px] px-3 rounded-popover bg-bg-canvas border border-border-default flex items-center justify-between gap-3">
              <span className="text-[13px] font-normal text-text-secondary truncate">
                Max Concurrent
              </span>
              <div className="inline-flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  aria-label="Decrease max concurrent"
                  onClick={() =>
                    void persist({
                      ...formState,
                      maxConcurrentQueue: Math.max(1, formState.maxConcurrentQueue - 1),
                    })
                  }
                  className="w-6 h-6 rounded-sm bg-bg-canvas border border-border-control hover:border-border-input text-text-secondary hover:text-text-primary flex items-center justify-center transition-colors"
                >
                  <Minus size={12} aria-hidden="true" />
                </button>
                <span className="min-w-[14px] text-center font-mono text-[12px] text-text-primary">
                  {formState.maxConcurrentQueue}
                </span>
                <button
                  type="button"
                  aria-label="Increase max concurrent"
                  onClick={() =>
                    void persist({
                      ...formState,
                      maxConcurrentQueue: Math.min(10, formState.maxConcurrentQueue + 1),
                    })
                  }
                  className="w-6 h-6 rounded-sm bg-bg-canvas border border-border-control hover:border-border-input text-text-secondary hover:text-text-primary flex items-center justify-center transition-colors"
                >
                  <Plus size={12} aria-hidden="true" />
                </button>
              </div>
            </div>

            {isQueueRunning ? (
              <Button
                variant="secondary"
                size="md"
                onClick={() => onPauseQueue(targetQueueId)}
                leftIcon={<Pause size={13} aria-hidden="true" />}
                className="h-[42px] pl-[13px] pr-[15px]"
              >
                Pause Queue
              </Button>
            ) : (
              <Button
                variant={displayedQueuedDownloads.length > 0 && !formState.enabled ? 'primary' : 'secondary'}
                size="md"
                onClick={() => onStartQueue(targetQueueId)}
                leftIcon={<Play size={13} aria-hidden="true" />}
                className="h-[42px] pl-[13px] pr-[15px]"
              >
                Start Queue
              </Button>
            )}
          </div>

          {showTargetQueueSelector && queues.length > 1 && (
            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] font-medium text-text-muted">Target Queue</span>
              <Select
                ariaLabel="Target Queue"
                value={targetQueueId}
                onChange={(val) => void persist({ ...formState, targetQueueId: val })}
                options={queues.map((q) => ({ value: q.id, label: q.name }))}
                className="h-7 min-w-[118px]"
                align="right"
              />
            </div>
          )}

          {/* When Queue Finishes 2x2 Grid */}
          <div className="flex flex-col gap-2">
            <span className="text-[11px] font-medium text-text-muted">When Queue Finishes</span>
            <div className="grid grid-cols-2 gap-2">
              {POST_ACTIONS.map((action) => {
                const Icon = action.icon;
                const active = formState.actionOnFinish === action.id;
                return (
                  <button
                    key={action.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => void persist({ ...formState, actionOnFinish: action.id })}
                    className={`h-[34px] px-3 rounded-md border text-[12px] font-medium flex items-center gap-2 transition-colors text-left ${
                      active
                        ? 'bg-bg-popover border-accent-primary text-text-primary'
                        : 'bg-bg-canvas border-border-default text-text-secondary hover:border-border-hover hover:text-text-primary'
                    }`}
                  >
                    <Icon
                      size={13}
                      strokeWidth={1.75}
                      className={`shrink-0 ${active ? 'text-accent-text' : 'text-text-muted'}`}
                    />
                    <span className="truncate">{action.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom: Queued Downloads Table (`03A`/`03B`/`03D`) or Empty Card (`03C`) */}
      {displayedQueuedDownloads.length === 0 ? (
        <div className="flex-1 min-h-[210px] rounded-lg bg-bg-card/60 border border-border-default flex flex-col items-center justify-center text-center px-6 py-10">
          <ListOrdered size={20} strokeWidth={1.6} className="text-text-muted mb-3" aria-hidden="true" />
          <p className="text-[13.5px] font-semibold text-text-primary">
            No downloads waiting in schedule
          </p>
          <p className="text-[12px] text-text-muted mt-1">
            Choose &ldquo;Download Later&rdquo; when adding a link to queue it here
          </p>
          <Button
            variant="ghost"
            size="md"
            onClick={onOpenAddModal}
            className="mt-4 px-3.5"
          >
            Add to Schedule
          </Button>
        </div>
      ) : (
        <div className="flex flex-col">
          {/* Section Header Row (`03A`/`03B`) */}
          <div className="h-[28px] flex items-center justify-between mb-[10px]">
            <div className="flex items-center gap-2">
              <ListOrdered size={14} strokeWidth={1.8} className="text-icon-violet" aria-hidden="true" />
              <span className="text-[13px] font-semibold text-text-primary">
                Queued Downloads ({displayedQueuedDownloads.length})
              </span>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={onOpenAddModal}
              leftIcon={<Plus size={12} aria-hidden="true" />}
            >
              Add Download
            </Button>
          </div>

          {/* Table Header Row matching `03A`/`03B`/`03D` (`932px` total, `908px` inner) */}
          <div className="h-[45px] px-3 bg-bg-canvas border-b border-border-divider grid grid-cols-[minmax(272px,1fr)_100px_186px_96px_72px_106px_76px] items-center gap-0 text-[12px] font-medium text-text-muted">
            <div className="flex items-center gap-2.5 min-w-0 pr-3">
              <span>Name &amp; Origin</span>
            </div>
            <span className="flex items-center gap-1.5 truncate pr-2">
              <Tag size={12} strokeWidth={1.7} className="shrink-0" aria-hidden="true" />
              <span>Category</span>
            </span>
            <span className="flex items-center gap-1.5 truncate pr-4">
              <HardDrive size={12} strokeWidth={1.7} className="shrink-0" aria-hidden="true" />
              <span>Size &amp; Progress</span>
            </span>
            <span className="flex items-center justify-end gap-1.5 truncate pr-2">
              <Gauge size={12} strokeWidth={1.7} className="shrink-0" aria-hidden="true" />
              <span>Speed</span>
            </span>
            <span className="flex items-center justify-end gap-1.5 truncate pr-2">
              <Clock size={12} strokeWidth={1.7} className="shrink-0" aria-hidden="true" />
              <span>ETA</span>
            </span>
            <span className="flex items-center gap-1.5 truncate pl-1">
              <CircleDot size={12} strokeWidth={1.7} className="shrink-0" aria-hidden="true" />
              <span>Status</span>
            </span>
            <span className="text-right pr-1">Actions</span>
          </div>

          {/* Rows */}
          <div className="flex flex-col">
            {displayedQueuedDownloads.map((item, idx) => {
              const itemQueueId = item.queueId || 'main';
              const showQueueBadge =
                queues.length > 1 && (usingFallbackAll || itemQueueId !== targetQueueId);
              const queueBadgeName = queueNameById.get(itemQueueId) ?? itemQueueId;
              const isMenuOpenForRow = openMenu?.item.id === item.id;
              return (
                <div
                  key={item.id}
                  className="h-[57px] px-3 border-b border-border-divider grid grid-cols-[minmax(272px,1fr)_100px_186px_96px_72px_106px_76px] items-center gap-0 transition-colors hover:bg-bg-card/75"
                >
                  <div className="flex items-center gap-2.5 min-w-0 pr-3">
                    <FileTypeBadge category={item.category} size="row" />
                    <div className="flex flex-col min-w-0 leading-tight gap-0.5">
                      <span className="text-[13px] font-medium text-text-primary truncate">
                        {item.fileName}
                      </span>
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="flex items-center gap-1 text-[11.5px] text-text-muted truncate">
                          <Link2 size={10} className="shrink-0 opacity-75" aria-hidden="true" />
                          <span className="truncate">{item.domain || extractHost(item.url)}</span>
                        </span>
                        {showQueueBadge && (
                          <span className="shrink-0 h-4 px-1.5 rounded-sm bg-bg-muted border border-badge-neutral-border text-[10px] font-medium text-text-secondary inline-flex items-center leading-none">
                            {queueBadgeName}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <span className="text-[13px] text-text-secondary truncate pr-2">{item.category}</span>
                  <div className="flex flex-col gap-[5px] pr-4 min-w-0">
                    <div className="flex items-center justify-between gap-2 font-mono text-[11.5px] leading-none text-text-secondary">
                      <span className="truncate">
                        {formatQueuedBytes(item.downloadedSize)} / {formatQueuedBytes(item.totalSize)}
                      </span>
                      <span className="shrink-0">{Math.round(item.progressPercentage)}%</span>
                    </div>
                    <div className="h-[3px] rounded-full bg-track overflow-hidden">
                      <div
                        className="h-full bg-accent-primary"
                        style={{ width: `${Math.round(item.progressPercentage)}%` }}
                      />
                    </div>
                  </div>
                  <span className="font-mono text-[12px] text-text-muted text-right pr-2">Waiting</span>
                  <span className="font-mono text-[12px] text-text-muted text-right pr-2">
                    Queue #{idx + 1}
                  </span>
                  <div className="pl-1">
                    <StatusBadge status="queued" />
                  </div>
                  <div className="flex items-center justify-end gap-1.5">
                    <Button
                      variant="icon"
                      size="sm"
                      onClick={() => handleStartNow(item.id)}
                      title="Start now"
                      aria-label={`Start ${item.fileName} now`}
                    >
                      <Play size={12} aria-hidden="true" />
                    </Button>
                    <Button
                      variant="icon"
                      size="sm"
                      aria-haspopup="menu"
                      aria-expanded={isMenuOpenForRow}
                      onClick={(e) => {
                        e.stopPropagation();
                        const rect = e.currentTarget.getBoundingClientRect();
                        setOpenMenu((prev) =>
                          prev?.item.id === item.id ? null : { item, anchorRect: rect }
                        );
                      }}
                      title="More actions"
                      aria-label={`More actions for ${item.fileName}`}
                    >
                      <MoreHorizontal size={13} aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {openMenu && (
              <motion.div
                ref={menuRef}
                role="menu"
                aria-label={`Actions for ${openMenu.item.fileName}`}
                variants={POPOVER_VARIANTS}
                initial="initial"
                animate="animate"
                exit="exit"
                transition={resolveMotionTransition(springSnappy)}
                style={{
                  position: 'fixed',
                  left: menuPos.left,
                  top: menuPos.top,
                  width: 204,
                  transformOrigin: `${menuPos.placement === 'top' ? 'bottom' : 'top'} right`,
                }}
                className="rheow-popover-glass z-50 rounded-[10px] p-1.5 select-none flex flex-col gap-0.5"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    handleStartNow(openMenu.item.id);
                    setOpenMenu(null);
                  }}
                  className="w-full h-[30px] px-2.5 rounded-[6px] text-[12px] leading-none font-normal text-text-primary hover:bg-bg-hover focus-visible:bg-bg-hover flex items-center gap-2.5 transition-colors duration-100 text-left"
                >
                  <Play size={13} strokeWidth={1.75} className="text-text-primary shrink-0" aria-hidden="true" />
                  <span>Start Now</span>
                </button>
                {onOpenFolder && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onOpenFolder(openMenu.item.destinationPath);
                      setOpenMenu(null);
                    }}
                    className="w-full h-[30px] px-2.5 rounded-[6px] text-[12px] leading-none font-normal text-text-primary hover:bg-bg-hover focus-visible:bg-bg-hover flex items-center gap-2.5 transition-colors duration-100 text-left"
                  >
                    <FolderOpen size={13} strokeWidth={1.75} className="text-text-primary shrink-0" aria-hidden="true" />
                    <span>Open Containing Folder</span>
                  </button>
                )}
                {onCancelDownload && (
                  <>
                    <div role="separator" className="h-px bg-border-hover/70 mx-1.5 my-1 shrink-0" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onCancelDownload(openMenu.item.id);
                        setOpenMenu(null);
                      }}
                      className="w-full h-[30px] px-2.5 rounded-[6px] text-[12px] leading-none font-normal text-ink-danger-bright hover:bg-surface-danger-subtle focus-visible:bg-surface-danger-subtle flex items-center gap-2.5 transition-colors duration-100 text-left"
                    >
                      <XCircle size={13} strokeWidth={1.75} className="text-ink-danger-bright shrink-0" aria-hidden="true" />
                      <span>Cancel Download</span>
                    </button>
                  </>
                )}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
};
