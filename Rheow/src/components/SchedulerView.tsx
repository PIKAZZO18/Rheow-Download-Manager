import React, { useState, useEffect, useRef } from 'react';
import {
  Clock,
  Power,
  Layers,
  Play,
  Pause,
  Check,
  Plus,
  Moon,
  LogOut,
  Minus,
  ListOrdered,
  AlertCircle,
  MoreHorizontal,
} from 'lucide-react';
import type { DownloadItem } from '../types/download';
import type {
  SchedulerSettings,
  QueueDetails,
  QueueRecord,
  SchedulerActionOnFinish,
} from '../types/settings';
import { formatBytes } from '../utils/format';
import { TimePicker } from './TimePicker';
import { Switch } from './ui/Switch';
import { StatusBadge } from './ui/StatusBadge';
import { FileTypeBadge } from './ui/FileTypeBadge';
import { Select } from './ui/Select';

interface SchedulerViewProps {
  settings: SchedulerSettings;
  queueDetails: QueueDetails;
  queues: QueueRecord[];
  queuedDownloads: DownloadItem[];
  onSaveSettings: (updated: SchedulerSettings, isMasterToggle?: boolean) => Promise<void>;
  onStartQueue: (queueId?: string) => void;
  onPauseQueue: (queueId?: string) => void;
  onResumeDownload: (id: string) => void;
  onCancelDownload: (id: string) => void;
  onOpenFolder: (path: string) => void;
  onOpenAddModal: () => void;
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

/**
 * `SchedulerView` matching FigCraft `03A`/`03B`/`03C`/`03D` (`27921`, `27941`, `46699`)
 * + Decision #3 minimalist `Target Queue` selector inside `Queue & Completion`.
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
  onCancelDownload,
  onOpenAddModal,
}) => {
  const [formState, setFormState] = useState<SchedulerSettings>(settings);
  const [justSaved, setJustSaved] = useState(false);
  const [startPickerOpen, setStartPickerOpen] = useState(false);
  const [stopPickerOpen, setStopPickerOpen] = useState(false);
  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setFormState(settings);
  }, [settings]);

  const persist = async (next: SchedulerSettings, isMasterToggle = false) => {
    setFormState(next);
    await onSaveSettings(next, isMasterToggle);
    setJustSaved(true);
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => setJustSaved(false), 1800);
  };

  const targetQueueId = formState.targetQueueId || 'main';
  const targetQueue = queues.find((q) => q.id === targetQueueId);
  const isQueueRunning = targetQueue ? targetQueue.isRunning : queueDetails.isRunning;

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
      {/* Top Master Switch Card (`27921`) */}
      <div className="rheow-card-elevated min-h-[60px] px-4 py-3 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-[34px] h-[34px] rounded-[9px] border flex items-center justify-center shrink-0 transition-colors ${
              formState.enabled
                ? 'bg-[#052E16] border-[#166534] text-[#10B981]'
                : 'bg-[#1F1F24] border-[#34343D] text-[#8B8B94]'
            }`}
          >
            <Clock size={16} strokeWidth={1.8} />
          </div>
          <div className="flex items-center gap-2.5 min-w-0">
            <h2 className="text-[14px] font-semibold text-[#F4F4F5] truncate">
              Download Scheduler
            </h2>
            <StatusBadge
              status={formState.enabled ? 'active' : 'idle'}
              label={formState.enabled ? 'Active' : 'Off'}
              showDot
            />
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {justSaved && (
            <span className="inline-flex items-center gap-[5px] text-[11px] font-medium text-[#10B981]">
              <Check size={12} strokeWidth={2.4} />
              <span>Saved</span>
            </span>
          )}
          <span className="text-[12px] font-medium text-[#A1A1AA]">Enabled</span>
          <Switch
            checked={formState.enabled}
            onChange={(checked) => void persist({ ...formState, enabled: checked }, true)}
            ariaLabel="Enable Download Scheduler"
          />
        </div>
      </div>

      {/* 2-Column Bento Grid (`27941` & `46699`) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 shrink-0">
        {/* Left Card: Execution Schedule */}
        <div className="rheow-card p-4 flex flex-col gap-3.5">
          <div className="flex items-center justify-between gap-2 flex-wrap min-h-[28px]">
            <div className="flex items-center gap-1.5 min-w-0 shrink-0">
              <Clock size={14} className="text-[#60A5FA] shrink-0" />
              <h3 className="text-[13px] font-medium text-[#F4F4F5] whitespace-nowrap">
                Execution Schedule
              </h3>
            </div>

            {/* Day Presets */}
            <div className="inline-flex items-center gap-[2px] p-[2px] rounded-[8px] bg-[#141416] border border-[#242429] shrink-0">
              {[
                { label: 'Everyday', active: isEveryday, days: [] as number[] },
                { label: 'Weekdays', active: isWeekdays, days: [1, 2, 3, 4, 5] },
                { label: 'Weekends', active: isWeekends, days: [6, 7] },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => void persist({ ...formState, days: preset.days })}
                  className={`h-[22px] px-1.5 rounded-[6px] text-[10.5px] font-medium border transition-colors whitespace-nowrap ${
                    preset.active
                      ? 'bg-[#172554] border-[#3B82F6] text-white'
                      : 'border-transparent text-[#8B8B94] hover:text-[#F4F4F5]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Symmetrical Start / Stop Time Subcards (highlight on open per `46699`) */}
          <div className="grid grid-cols-2 gap-3">
            <div
              className={`rounded-[10px] border p-3 flex flex-col gap-2 transition-colors ${
                startPickerOpen
                  ? 'bg-[#1F1F24] border-[#3B82F6]'
                  : 'bg-[#141416] border-[#242429] hover:border-[#34343D]'
              }`}
            >
              <div className="h-[22px] flex items-center justify-between">
                <span
                  className={`text-[11px] font-medium transition-colors ${
                    startPickerOpen ? 'text-[#93C5FD]' : 'text-[#8B8B94]'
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
                onOpenChange={setStartPickerOpen}
                onChange={(val) => void persist({ ...formState, startTime: val })}
              />
            </div>

            <div
              className={`rounded-[10px] border p-3 flex flex-col gap-2 transition-colors ${
                stopPickerOpen
                  ? 'bg-[#1F1F24] border-[#3B82F6]'
                  : 'bg-[#141416] border-[#242429] hover:border-[#34343D]'
              }`}
            >
              <div className="h-[22px] flex items-center justify-between gap-2">
                <span
                  className={`text-[11px] font-medium transition-colors ${
                    stopPickerOpen ? 'text-[#93C5FD]' : 'text-[#8B8B94]'
                  }`}
                >
                  Stop Queue At
                </span>
                <label className="inline-flex items-center gap-1.5 text-[12px] font-normal text-[#F4F4F5] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={stopEnabled}
                    onChange={(e) =>
                      void persist({
                        ...formState,
                        stopTime: e.target.checked ? formState.stopTime || '06:00' : null,
                      })
                    }
                    className="w-4 h-4 rounded-[4px] accent-[#2563EB]"
                  />
                  <span>On</span>
                </label>
              </div>
              <TimePicker
                id="scheduler-stop-time"
                label="Stop Time"
                value={formState.stopTime || '06:00'}
                disabled={!stopEnabled}
                presets={['04:00', '06:00', '08:00']}
                onOpenChange={setStopPickerOpen}
                onChange={(val) => void persist({ ...formState, stopTime: val })}
              />
            </div>
          </div>

          {/* Active Days */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between text-[11px] font-medium">
              <span className="text-[#8B8B94]">Active Days</span>
              <span className="text-[#A1A1AA]">
                {activeDays.length === 7 ? 'All 7 days' : `${activeDays.length} days`}
              </span>
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {WEEKDAYS.map((day) => {
                const active = activeDays.includes(day.id);
                return (
                  <button
                    key={day.id}
                    type="button"
                    onClick={() => toggleDay(day.id)}
                    className={`h-8 rounded-[8px] text-[12px] font-medium transition-colors ${
                      active
                        ? 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
                        : 'bg-[#141416] border border-[#242429] text-[#A1A1AA] hover:border-[#34343D] hover:text-[#F4F4F5]'
                    }`}
                  >
                    {day.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Card: Queue & Completion (`27941`) */}
        <div className="rheow-card p-4 flex flex-col gap-3.5">
          <div className="flex items-center justify-between gap-2 min-h-[28px]">
            <div className="flex items-center gap-2">
              <Layers size={14} className="text-[#10B981]" />
              <h3 className="text-[13px] font-medium text-[#F4F4F5]">Queue &amp; Completion</h3>
            </div>
            <StatusBadge
              status={isQueueRunning ? 'active' : 'idle'}
              label={isQueueRunning ? 'Queue Running' : 'Queue Idle'}
              showDot
            />
          </div>

          {/* qctrl: Max Concurrent Stepper Subcard (`42px`) + Pause/Start Queue Button (`42px`) */}
          <div className="flex items-center gap-3">
            <div className="flex-1 min-w-0 h-[42px] px-3 rounded-[10px] bg-[#141416] border border-[#242429] flex items-center justify-between gap-3">
              <span className="text-[13px] font-normal text-[#A1A1AA] truncate">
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
                  className="w-6 h-6 rounded-[6px] bg-[#141416] border border-[#52525B] hover:border-[#71717A] text-[#A1A1AA] hover:text-[#F4F4F5] flex items-center justify-center transition-colors"
                >
                  <Minus size={12} />
                </button>
                <span className="min-w-[14px] text-center font-mono text-[12px] text-[#F4F4F5]">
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
                  className="w-6 h-6 rounded-[6px] bg-[#141416] border border-[#52525B] hover:border-[#71717A] text-[#A1A1AA] hover:text-[#F4F4F5] flex items-center justify-center transition-colors"
                >
                  <Plus size={12} />
                </button>
              </div>
            </div>

            {isQueueRunning ? (
              <button
                type="button"
                onClick={() => onPauseQueue(targetQueueId)}
                className="rheow-btn-secondary h-[42px] pl-[13px] pr-[15px] text-[12px] font-medium flex items-center gap-1.5 shrink-0 whitespace-nowrap"
              >
                <Pause size={13} />
                <span>Pause Queue</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onStartQueue(targetQueueId)}
                className="rheow-btn-secondary h-[42px] pl-[13px] pr-[15px] text-[12px] font-medium flex items-center gap-1.5 shrink-0 whitespace-nowrap"
              >
                <Play size={13} />
                <span>Start Queue</span>
              </button>
            )}
          </div>

          {/* Minimalist Target Queue Row (Decision #3) */}
          {queues.length > 0 && (
            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] font-medium text-[#8B8B94]">Target Queue</span>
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

          {/* When Queue Finishes 2x2 Grid (`27941`: active `bg-[#1F1F24] border-[#3B82F6] text-[#F4F4F5]`) */}
          <div className="flex flex-col gap-2">
            <span className="text-[11px] font-medium text-[#8B8B94]">When Queue Finishes</span>
            <div className="grid grid-cols-2 gap-2">
              {POST_ACTIONS.map((action) => {
                const Icon = action.icon;
                const active = formState.actionOnFinish === action.id;
                return (
                  <button
                    key={action.id}
                    type="button"
                    onClick={() => void persist({ ...formState, actionOnFinish: action.id })}
                    className={`h-[34px] px-3 rounded-[8px] border text-[12px] font-medium flex items-center gap-2 transition-colors text-left ${
                      active
                        ? 'bg-[#1F1F24] border-[#3B82F6] text-[#F4F4F5]'
                        : 'bg-[#141416] border-[#242429] text-[#A1A1AA] hover:border-[#34343D] hover:text-[#F4F4F5]'
                    }`}
                  >
                    <Icon
                      size={13}
                      strokeWidth={1.75}
                      className={`shrink-0 ${active ? 'text-[#60A5FA]' : 'text-[#8B8B94]'}`}
                    />
                    <span className="truncate">{action.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom: Queued Downloads List or Empty Card (`03A`/`03C`) */}
      {queuedDownloads.length === 0 ? (
        <div className="flex-1 min-h-[210px] rounded-[12px] bg-[#18181B]/60 border border-[#242429] flex flex-col items-center justify-center text-center px-6 py-10">
          <ListOrdered size={20} strokeWidth={1.6} className="text-[#8B8B94] mb-3" />
          <p className="text-[13.5px] font-semibold text-[#F4F4F5]">
            No downloads waiting in schedule
          </p>
          <p className="text-[12px] text-[#8B8B94] mt-1">
            Choose &ldquo;Download Later&rdquo; when adding a link to queue it here
          </p>
          <button
            type="button"
            onClick={onOpenAddModal}
            className="rheow-btn-ghost h-8 px-3.5 text-[12px] font-medium mt-4"
          >
            Add to Schedule
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ListOrdered size={14} className="text-[#8B8B94]" />
              <span className="text-[13px] font-semibold text-[#F4F4F5]">
                Queued Downloads ({queuedDownloads.length})
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenAddModal}
              className="rheow-btn-ghost h-7 px-2.5 text-[12px] font-medium flex items-center gap-1.5"
            >
              <Plus size={12} />
              <span>Add Download</span>
            </button>
          </div>

          <div className="flex flex-col">
            {queuedDownloads.map((item, idx) => (
              <div
                key={item.id}
                className="h-[57px] px-3 border-b border-[#1E1E22] grid grid-cols-[minmax(200px,2.2fr)_90px_150px_76px_74px_92px_62px] items-center gap-2 hover:bg-[#18181B]/75 transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileTypeBadge category={item.category} size="row" />
                  <div className="flex flex-col min-w-0">
                    <span className="text-[13px] font-medium text-[#F4F4F5] truncate">
                      {item.fileName}
                    </span>
                    <span className="text-[11.5px] text-[#8B8B94] truncate">
                      {item.domain || extractHost(item.url)}
                    </span>
                  </div>
                </div>
                <span className="text-[13px] text-[#A1A1AA] truncate">{item.category}</span>
                <div className="flex flex-col gap-1 pr-2">
                  <div className="flex items-center justify-between font-mono text-[11.5px] text-[#A1A1AA]">
                    <span>
                      {formatBytes(item.downloadedSize)} / {formatBytes(item.totalSize)}
                    </span>
                    <span>{Math.round(item.progressPercentage)}%</span>
                  </div>
                  <div className="h-[3px] rounded-full bg-[#686873] overflow-hidden">
                    <div
                      className="h-full bg-[#3B82F6]"
                      style={{ width: `${Math.round(item.progressPercentage)}%` }}
                    />
                  </div>
                </div>
                <span className="font-mono text-[12px] text-[#8B8B94]">Waiting</span>
                <span className="font-mono text-[12px] text-[#8B8B94]">Queue #{idx + 1}</span>
                <StatusBadge status="queued" showDot />
                <div className="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => onResumeDownload(item.id)}
                    title="Start now"
                    className="w-[26px] h-[26px] rounded-[6px] flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#27272D]"
                  >
                    <Play size={12} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onCancelDownload(item.id)}
                    title="Remove from queue"
                    className="w-[26px] h-[26px] rounded-[6px] flex items-center justify-center text-[#8B8B94] hover:text-[#F87171] hover:bg-[#27272D]"
                  >
                    <MoreHorizontal size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
