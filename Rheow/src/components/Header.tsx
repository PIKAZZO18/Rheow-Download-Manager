import React from 'react';
import {
  Pause,
  Play,
  Plus,
  ListPlus,
  Square,
  FolderOpen,
  RotateCcw,
  Trash2,
  Download,
} from 'lucide-react';
import { Switch } from './ui/Switch';
import type { ActiveView, StatusViewFilter } from './Sidebar';

interface HeaderProps {
  activeView: ActiveView;
  statusFilter: StatusViewFilter;
  visibleCount: number;
  isAllPaused: boolean;
  onTogglePauseResumeAll: () => void;
  onAddClick: () => void;
  onAddBatchClick: () => void;
  onAddToQueueClick: () => void;
  onNewQueueClick: () => void;
  onStopAllQueuesClick: () => void;
  hasActiveQueues: boolean;
  schedulerEnabled: boolean;
  onToggleScheduler: (enabled: boolean) => void;
  grabberCount: number;
  grabberSelectedCount: number;
  onClearGrabber: () => void;
  onDownloadGrabberSelected: () => void;
  onOpenAppDataFolder: () => void;
  onResetSettingsDefaults: () => void;
}

const STATUS_LABELS: Record<StatusViewFilter, string> = {
  all: 'All Downloads',
  downloading: 'Downloading',
  completed: 'Completed',
  paused: 'Paused',
  queued: 'Queued',
};

const secondaryBtn =
  'h-8 px-3 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#27272A] hover:border-[#3F3F46] text-xs sm:text-[13px] font-medium text-[#F4F4F5] flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer whitespace-nowrap';

const primaryBtn =
  'h-8 px-3 sm:px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-xs sm:text-[13px] font-semibold text-white flex items-center gap-1.5 shadow-xs transition-all active:scale-95 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap';

export const Header: React.FC<HeaderProps> = ({
  activeView,
  statusFilter,
  visibleCount,
  isAllPaused,
  onTogglePauseResumeAll,
  onAddClick,
  onAddBatchClick,
  onAddToQueueClick,
  onNewQueueClick,
  onStopAllQueuesClick,
  hasActiveQueues,
  schedulerEnabled,
  onToggleScheduler,
  grabberCount,
  grabberSelectedCount,
  onClearGrabber,
  onDownloadGrabberSelected,
  onOpenAppDataFolder,
  onResetSettingsDefaults,
}) => {
  const renderTitleCluster = () => {
    switch (activeView) {
      case 'downloads':
        return (
          <div className="flex items-center gap-2.5 min-w-0">
            <h1 className="text-[15px] sm:text-base font-semibold tracking-tight text-[#F4F4F5] truncate">
              {STATUS_LABELS[statusFilter]}
            </h1>
            <span className="px-2 py-0.5 rounded-full bg-[#1F1F24] border border-[#27272A] text-[11px] font-mono tabular-nums text-[#A1A1AA]">
              {visibleCount}
            </span>
          </div>
        );

      case 'queues':
        return (
          <h1 className="text-[15px] sm:text-base font-semibold tracking-tight text-[#F4F4F5]">
            Queues
          </h1>
        );

      case 'scheduler':
        return (
          <div className="flex items-center gap-2.5">
            <h1 className="text-[15px] sm:text-base font-semibold tracking-tight text-[#F4F4F5]">
              Scheduler
            </h1>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                schedulerEnabled
                  ? 'bg-[#10B981]/15 text-[#34D399] border-[#10B981]/30'
                  : 'bg-[#1F1F24] text-[#71717A] border-[#27272A]'
              }`}
            >
              {schedulerEnabled ? 'Active' : 'Off'}
            </span>
          </div>
        );

      case 'grabber':
        return (
          <div className="flex items-center gap-2.5">
            <h1 className="text-[15px] sm:text-base font-semibold tracking-tight text-[#F4F4F5]">
              Site Grabber
            </h1>
            {grabberCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[#1F1F24] border border-[#27272A] text-[11px] font-mono tabular-nums text-[#A1A1AA]">
                {grabberCount}
              </span>
            )}
          </div>
        );

      case 'settings':
        return (
          <h1 className="text-[15px] sm:text-base font-semibold tracking-tight text-[#F4F4F5]">
            Settings
          </h1>
        );
    }
  };

  const renderRightActions = () => {
    switch (activeView) {
      case 'downloads':
        return (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onTogglePauseResumeAll}
              title={isAllPaused ? 'Resume all downloads' : 'Pause all active downloads'}
              className={`h-8 px-3 rounded-lg border text-xs sm:text-[13px] font-medium flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer whitespace-nowrap ${
                isAllPaused
                  ? 'bg-[#2563EB]/15 border-[#2563EB]/40 text-[#60A5FA] hover:bg-[#2563EB]/25'
                  : 'bg-[#1F1F24] hover:bg-[#27272D] border-[#27272A] hover:border-[#3F3F46] text-[#F4F4F5]'
              }`}
            >
              {isAllPaused ? (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Resume All</span>
                </>
              ) : (
                <>
                  <Pause className="w-3.5 h-3.5 stroke-[2.2]" />
                  <span>Pause All</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onAddBatchClick}
              title="Import Multiple URLs"
              className={secondaryBtn}
            >
              <ListPlus className="w-3.5 h-3.5 stroke-[2] text-[#60A5FA]" />
              <span>Batch URLs</span>
            </button>

            <button type="button" onClick={onAddClick} className={primaryBtn}>
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Add URL</span>
            </button>
          </div>
        );

      case 'queues':
        return (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onStopAllQueuesClick}
              disabled={!hasActiveQueues}
              className={`${secondaryBtn} disabled:opacity-40 disabled:cursor-not-allowed`}
            >
              <Square className="w-3 h-3 fill-current text-[#F87171]" />
              <span>Stop All Queues</span>
            </button>

            <button type="button" onClick={onNewQueueClick} className={secondaryBtn}>
              <Plus className="w-3.5 h-3.5 stroke-[2.2]" />
              <span>New Queue</span>
            </button>

            <button type="button" onClick={onAddToQueueClick} className={primaryBtn}>
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Add to Queue</span>
            </button>
          </div>
        );

      case 'scheduler':
        return (
          <div className="flex items-center gap-3 shrink-0">
            <span className="text-xs sm:text-[13px] font-medium text-[#A1A1AA]">
              Enable Scheduler
            </span>
            <Switch
              checked={schedulerEnabled}
              onChange={onToggleScheduler}
              tone="emerald"
              ariaLabel="Enable Scheduler"
            />
          </div>
        );

      case 'grabber':
        return (
          <div className="flex items-center gap-2 shrink-0">
            {grabberCount > 0 && (
              <button type="button" onClick={onClearGrabber} className={secondaryBtn}>
                <Trash2 className="w-3.5 h-3.5 stroke-[2]" />
                <span>Clear List</span>
              </button>
            )}
            <button
              type="button"
              onClick={onDownloadGrabberSelected}
              disabled={grabberSelectedCount === 0}
              className={primaryBtn}
            >
              <Download className="w-3.5 h-3.5 stroke-[2.2]" />
              <span>
                {grabberSelectedCount > 0
                  ? `Download Selected (${grabberSelectedCount})`
                  : 'Download Selected'}
              </span>
            </button>
          </div>
        );

      case 'settings':
        return (
          <div className="flex items-center gap-2 shrink-0">
            <button type="button" onClick={onOpenAppDataFolder} className={secondaryBtn}>
              <FolderOpen className="w-3.5 h-3.5 stroke-[2]" />
              <span>Open App Folder</span>
            </button>
            <button type="button" onClick={onResetSettingsDefaults} className={secondaryBtn}>
              <RotateCcw className="w-3.5 h-3.5 stroke-[2]" />
              <span>Reset Defaults</span>
            </button>
          </div>
        );
    }
  };

  return (
    <header className="h-14 shrink-0 border-b border-[#27272A] bg-[#09090B]/85 backdrop-blur-md flex items-center justify-between px-4 sm:px-5 select-none gap-3 z-20">
      {renderTitleCluster()}
      {renderRightActions()}
    </header>
  );
};
