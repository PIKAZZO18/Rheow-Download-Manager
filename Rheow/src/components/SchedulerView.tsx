import React, { useState, useEffect, useRef } from 'react';
import {
  Clock,
  Power,
  Layers,
  Play,
  Pause,
  Check,
  Plus,
  Trash2,
  FolderOpen,
  AlertCircle,
  FileText,
  Moon,
  LogOut,
  ListOrdered,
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
  { id: 1, label: 'Mon', full: 'Monday' },
  { id: 2, label: 'Tue', full: 'Tuesday' },
  { id: 3, label: 'Wed', full: 'Wednesday' },
  { id: 4, label: 'Thu', full: 'Thursday' },
  { id: 5, label: 'Fri', full: 'Friday' },
  { id: 6, label: 'Sat', full: 'Saturday' },
  { id: 7, label: 'Sun', full: 'Sunday' },
];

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
  onOpenFolder,
  onOpenAddModal,
}) => {
  const [formState, setFormState] = useState<SchedulerSettings>(settings);
  const [enableStopTime, setEnableStopTime] = useState<boolean>(!!settings.stopTime);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const savedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setFormState(settings);
    setEnableStopTime(!!settings.stopTime);
  }, [settings]);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current) window.clearTimeout(savedTimerRef.current);
    };
  }, []);

  const persist = async (nextSettings: SchedulerSettings) => {
    try {
      await onSaveSettings(nextSettings, false);
      setSavedFeedback(true);
      if (savedTimerRef.current) window.clearTimeout(savedTimerRef.current);
      savedTimerRef.current = window.setTimeout(() => setSavedFeedback(false), 1800);
    } catch (err) {
      console.error('Failed to auto-save scheduler settings:', err);
    }
  };

  const withStop = (patch: Partial<SchedulerSettings>): SchedulerSettings => ({
    ...formState,
    ...patch,
    stopTime:
      patch.stopTime !== undefined
        ? patch.stopTime
        : enableStopTime && formState.stopTime
        ? formState.stopTime
        : null,
  });

  const handleSetDays = (days: number[]) => {
    const updated = withStop({ days });
    setFormState(updated);
    void persist(updated);
  };

  const toggleDay = (dayId: number) => {
    const currentDays = formState.days.length === 0 ? [1, 2, 3, 4, 5, 6, 7] : formState.days;
    const exists = currentDays.includes(dayId);
    let newDays = exists ? currentDays.filter((d) => d !== dayId) : [...currentDays, dayId];
    newDays.sort((a, b) => a - b);
    if (newDays.length === 7) newDays = [];
    const updated = withStop({ days: newDays });
    setFormState(updated);
    void persist(updated);
  };

  const handleSetStartTime = (startTime: string) => {
    const updated = withStop({ startTime });
    setFormState(updated);
    void persist(updated);
  };

  const handleToggleStopTime = (enabled: boolean) => {
    setEnableStopTime(enabled);
    const nextStop = enabled ? formState.stopTime || '06:00' : null;
    const updated = withStop({ stopTime: nextStop });
    setFormState(updated);
    void persist(updated);
  };

  const handleSetStopTime = (stopTime: string) => {
    const updated = withStop({ stopTime: enableStopTime ? stopTime : null });
    setFormState(updated);
    void persist(updated);
  };

  const handleSetConcurrency = (maxConcurrentQueue: number) => {
    const updated = withStop({ maxConcurrentQueue });
    setFormState(updated);
    void persist(updated);
  };

  const handleSetTargetQueue = (targetQueueId: string) => {
    const updated = withStop({ targetQueueId });
    setFormState(updated);
    void persist(updated);
  };

  const handleSetActionOnFinish = (actionOnFinish: SchedulerActionOnFinish) => {
    const updated = withStop({ actionOnFinish });
    setFormState(updated);
    void persist(updated);
  };

  const isDayActive = (dayId: number) =>
    formState.days.length === 0 || formState.days.includes(dayId);

  const isAll = formState.days.length === 0 || formState.days.length === 7;
  const isWeekdays =
    formState.days.length === 5 && [1, 2, 3, 4, 5].every((d) => formState.days.includes(d));
  const isWeekends =
    formState.days.length === 2 && [6, 7].every((d) => formState.days.includes(d));

  const targetQueue =
    queues.find((q) => q.id === (formState.targetQueueId || 'main')) ?? queues[0];
  const isTargetQueueRunning = targetQueue ? targetQueue.isRunning : queueDetails.isRunning;

  return (
    <div className="flex-1 flex flex-col gap-3.5 overflow-y-auto rheow-scrollbar pr-0.5 select-none">
      {/* Configuration Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        {/* Card 1: Execution Schedule */}
        <div className="bg-[#141416] border border-[#27272A] rounded-[14px] p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#F4F4F5]">
                <Clock className="w-4 h-4 text-[#60A5FA]" />
                <span>Execution Schedule</span>
                {savedFeedback && (
                  <span className="text-[11px] font-medium text-[#34D399] flex items-center gap-1 ml-1">
                    <Check className="w-3 h-3 stroke-[2.5]" />
                    Saved
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1 bg-[#1F1F24] p-0.5 rounded-lg border border-[#27272A]">
                {[
                  { label: 'Everyday', active: isAll, days: [] as number[] },
                  { label: 'Weekdays', active: isWeekdays, days: [1, 2, 3, 4, 5] },
                  { label: 'Weekends', active: isWeekends, days: [6, 7] },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => handleSetDays(preset.days)}
                    className={`px-2 py-0.5 text-[10px] font-semibold rounded-md transition-colors cursor-pointer ${
                      preset.active
                        ? 'bg-[#2563EB] text-white'
                        : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Symmetrical Time Window Cards (Comment #7) */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="bg-[#18181B] border border-[#27272A] rounded-xl p-3 flex flex-col justify-between">
                <div className="h-5 flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-medium text-[#A1A1AA]">Start Queue At</span>
                </div>
                <TimePicker
                  value={formState.startTime}
                  onChange={handleSetStartTime}
                  align="left"
                />
              </div>

              <div className="bg-[#18181B] border border-[#27272A] rounded-xl p-3 flex flex-col justify-between">
                <div className="h-5 flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-medium text-[#A1A1AA]">Stop Queue At</span>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={enableStopTime}
                      onChange={(e) => handleToggleStopTime(e.target.checked)}
                      className="w-3.5 h-3.5 rounded accent-[#2563EB] cursor-pointer"
                    />
                    <span className="text-[10px] font-medium text-[#A1A1AA]">Enable</span>
                  </label>
                </div>
                <TimePicker
                  value={formState.stopTime || '06:00'}
                  disabled={!enableStopTime}
                  onChange={handleSetStopTime}
                  align="right"
                />
              </div>
            </div>

            {/* Active Days */}
            <div className="mt-3.5">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-medium text-[#A1A1AA]">Active Days</span>
                <span className="text-[10px] text-[#71717A] tabular-nums">
                  {isAll ? 'All 7 days' : `${formState.days.length} days selected`}
                </span>
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {WEEKDAYS.map((day) => {
                  const active = isDayActive(day.id);
                  return (
                    <button
                      key={day.id}
                      type="button"
                      onClick={() => toggleDay(day.id)}
                      title={day.full}
                      className={`h-8 rounded-lg text-xs font-semibold transition-all active:scale-95 cursor-pointer flex items-center justify-center border ${
                        active
                          ? 'bg-[#2563EB] border-[#2563EB] text-white'
                          : 'bg-[#18181B] border-[#27272A] text-[#71717A] hover:text-[#F4F4F5] hover:border-[#3F3F46]'
                      }`}
                    >
                      {day.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Card 2: Queue & Post-Completion */}
        <div className="bg-[#141416] border border-[#27272A] rounded-[14px] p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#F4F4F5]">
                <Layers className="w-4 h-4 text-[#34D399]" />
                <span>Queue &amp; Completion</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span
                  className={`w-2 h-2 rounded-full ${
                    isTargetQueueRunning ? 'bg-[#34D399] animate-pulse' : 'bg-[#71717A]'
                  }`}
                />
                <span className="text-[11px] font-medium text-[#A1A1AA]">
                  {isTargetQueueRunning ? 'Queue Active' : 'Queue Idle'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="bg-[#18181B] border border-[#27272A] rounded-xl px-3 py-2 flex items-center justify-between min-h-[46px]">
                <div className="flex flex-col min-w-0">
                  <span className="text-[11px] font-semibold text-[#F4F4F5]">Concurrency</span>
                  <span className="text-[10px] text-[#71717A]">Max parallel</span>
                </div>
                <div className="flex items-center border border-[#3F3F46] rounded-lg overflow-hidden bg-[#141416]">
                  <button
                    type="button"
                    onClick={() =>
                      handleSetConcurrency(Math.max(1, formState.maxConcurrentQueue - 1))
                    }
                    className="w-6 h-7 flex items-center justify-center text-xs hover:bg-[#1F1F24] text-[#F4F4F5] font-bold cursor-pointer"
                  >
                    -
                  </button>
                  <span className="w-7 h-7 flex items-center justify-center text-xs font-mono font-bold text-[#F4F4F5] tabular-nums border-x border-[#27272A]">
                    {formState.maxConcurrentQueue}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleSetConcurrency(Math.min(10, formState.maxConcurrentQueue + 1))
                    }
                    className="w-6 h-7 flex items-center justify-center text-xs hover:bg-[#1F1F24] text-[#F4F4F5] font-bold cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>

              {isTargetQueueRunning ? (
                <button
                  type="button"
                  onClick={() => onPauseQueue(formState.targetQueueId || 'main')}
                  className="w-full min-h-[46px] px-3 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#09090B] text-xs sm:text-[13px] font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <Pause className="w-4 h-4 fill-current shrink-0" />
                  <span>Pause Queue</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onStartQueue(formState.targetQueueId || 'main')}
                  className="w-full min-h-[46px] px-3 rounded-xl bg-[#10B981] hover:bg-[#059669] text-[#09090B] text-xs sm:text-[13px] font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current shrink-0" />
                  <span>Start Queue Now</span>
                </button>
              )}
            </div>

            {queues.length > 0 && (
              <div className="mt-2.5 flex items-center justify-between bg-[#18181B] border border-[#27272A] rounded-xl px-3 py-2">
                <span className="text-[11px] font-medium text-[#A1A1AA]">Target Queue</span>
                <select
                  value={formState.targetQueueId || 'main'}
                  onChange={(e) => handleSetTargetQueue(e.target.value)}
                  aria-label="Target queue"
                  className="bg-transparent text-xs font-semibold text-[#F4F4F5] outline-none cursor-pointer"
                >
                  {queues.map((q) => (
                    <option key={q.id} value={q.id} className="bg-[#18181B] text-[#F4F4F5]">
                      {q.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="mt-3">
              <div className="mb-1.5">
                <span className="text-[11px] font-medium text-[#A1A1AA]">
                  Action When All Downloads Finish
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: 'none', label: 'Do Nothing', icon: AlertCircle },
                  { id: 'shutdown', label: 'Shut Down PC', icon: Power },
                  { id: 'sleep', label: 'Sleep Computer', icon: Moon },
                  { id: 'quit', label: 'Exit Rheow', icon: LogOut },
                ].map((act) => {
                  const isSelected = formState.actionOnFinish === act.id;
                  const Icon = act.icon;
                  return (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() =>
                        handleSetActionOnFinish(act.id as SchedulerActionOnFinish)
                      }
                      className={`h-8.5 px-3 rounded-lg border text-xs font-semibold transition-all active:scale-95 cursor-pointer flex items-center gap-2 ${
                        isSelected
                          ? 'bg-[#2563EB] border-[#2563EB] text-white'
                          : 'bg-[#18181B] border-[#27272A] text-[#A1A1AA] hover:border-[#3F3F46] hover:text-[#F4F4F5]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{act.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Scheduled Queue Items */}
      <div className="bg-[#141416] border border-[#27272A] rounded-[14px] p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ListOrdered className="w-4 h-4 text-[#A78BFA]" />
            <h3 className="text-xs font-semibold text-[#F4F4F5]">
              Queued Downloads ({queuedDownloads.length})
            </h3>
          </div>
          <button
            type="button"
            onClick={onOpenAddModal}
            className="h-7 px-2.5 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#27272A] text-[#F4F4F5] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Download</span>
          </button>
        </div>

        {queuedDownloads.length === 0 ? (
          <div className="py-8 text-center border border-dashed border-[#27272A] rounded-xl bg-[#18181B]">
            <ListOrdered className="w-7 h-7 text-[#71717A] mx-auto mb-2 opacity-60" />
            <p className="text-xs font-semibold text-[#F4F4F5]">No downloads waiting in queue</p>
          </div>
        ) : (
          <div className="divide-y divide-[#27272A] border border-[#27272A] rounded-xl overflow-hidden">
            {queuedDownloads.map((item, index) => (
              <div
                key={item.id}
                className="p-3 bg-[#18181B] hover:bg-[#1F1F24]/70 flex items-center justify-between gap-3 transition-colors text-xs"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <span className="text-[11px] font-mono text-[#71717A] w-4 shrink-0 text-center tabular-nums">
                    {index + 1}
                  </span>
                  <div className="w-7 h-7 rounded-lg bg-[#1F1F24] border border-[#27272A] flex items-center justify-center shrink-0">
                    <FileText className="w-3.5 h-3.5 text-[#A1A1AA]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span
                      className="font-semibold text-[#F4F4F5] truncate block"
                      title={item.fileName}
                    >
                      {item.fileName}
                    </span>
                    <div className="flex items-center gap-2 text-[10px] text-[#71717A] mt-0.5 font-mono">
                      <span>{formatBytes(item.totalSize)}</span>
                      <span>•</span>
                      <span>{item.category}</span>
                      <span>•</span>
                      <span className="truncate max-w-[240px]" title={item.destinationPath}>
                        {item.destinationPath}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onResumeDownload(item.id)}
                    className="p-1.5 rounded-md hover:bg-[#10B981]/15 text-[#34D399] transition-colors cursor-pointer"
                    title="Start download now"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenFolder(item.destinationPath)}
                    className="p-1.5 rounded-md hover:bg-[#27272D] text-[#A1A1AA] transition-colors cursor-pointer"
                    title="Open destination folder"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onCancelDownload(item.id)}
                    className="p-1.5 rounded-md hover:bg-[#EF4444]/15 text-[#F87171] transition-colors cursor-pointer"
                    title="Remove from queue"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
