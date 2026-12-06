import React from 'react';
import {
  Pause,
  Play,
  Plus,
  ListPlus,
  FolderOpen,
  RotateCcw,
  Trash2,
  Globe,
} from 'lucide-react';
import type { ActiveView, StatusViewFilter } from './Sidebar';

interface HeaderProps {
  activeView: ActiveView;
  statusFilter?: StatusViewFilter;
  visibleCount?: number;
  isAllPaused: boolean;
  onTogglePauseResumeAll: () => void;
  onAddClick: () => void;
  onAddBatchClick: () => void;
  onAddToQueueClick?: () => void;
  onNewQueueClick: () => void;
  onStopAllQueuesClick: () => void;
  hasActiveQueues: boolean;
  schedulerEnabled?: boolean;
  onToggleScheduler?: (enabled: boolean) => void;
  onRunSchedulerNow?: () => void;
  grabberCount: number;
  grabberSelectedCount?: number;
  onClearGrabber: () => void;
  onNewGrabClick?: () => void;
  onDownloadGrabberSelected?: () => void;
  onOpenAppDataFolder: () => void;
  onResetSettingsDefaults: () => void;
}

/**
 * Floating 54px translucent Apple chrome (`Rheow / Top Header` from FigCraft Page 11):
 * - No left page title; contextual right-aligned 32px action buttons per screen.
 * - Positioned over the workspace so content scrolls smoothly underneath.
 */
export const Header: React.FC<HeaderProps> = ({
  activeView,
  isAllPaused,
  onTogglePauseResumeAll,
  onAddClick,
  onAddBatchClick,
  onNewQueueClick,
  onStopAllQueuesClick,
  hasActiveQueues,
  onRunSchedulerNow,
  grabberCount,
  onClearGrabber,
  onNewGrabClick,
  onOpenAppDataFolder,
  onResetSettingsDefaults,
}) => {
  return (
    <header className="rheow-header-glass absolute top-0 left-0 right-0 h-[54px] px-6 flex items-center justify-end z-30 select-none">
      <div className="flex items-center gap-3">
        {activeView === 'downloads' && (
          <>
            <button
              type="button"
              onClick={onTogglePauseResumeAll}
              className="rheow-btn-secondary h-8 pl-[11px] pr-[13px] text-[12px] font-medium flex items-center gap-1.5 whitespace-nowrap"
            >
              {isAllPaused ? <Play size={13} strokeWidth={1.8} /> : <Pause size={13} strokeWidth={1.8} />}
              <span>{isAllPaused ? 'Resume All' : 'Pause All'}</span>
            </button>
            <button
              type="button"
              onClick={onAddBatchClick}
              className="rheow-btn-ghost h-8 pl-[11px] pr-[13px] text-[12px] font-medium flex items-center gap-1.5 whitespace-nowrap"
            >
              <ListPlus size={13} strokeWidth={1.8} />
              <span>Add Batch</span>
            </button>
            <button
              type="button"
              onClick={onAddClick}
              className="rheow-btn-primary h-8 pl-[11px] pr-[13px] text-[12px] font-medium flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus size={13} strokeWidth={2} />
              <span>Add Download</span>
            </button>
          </>
        )}

        {activeView === 'queues' && (
          <>
            <button
              type="button"
              onClick={onStopAllQueuesClick}
              disabled={!hasActiveQueues}
              className="rheow-btn-ghost h-8 pl-[11px] pr-[13px] text-[12px] font-medium flex items-center gap-1.5 whitespace-nowrap disabled:opacity-45"
            >
              <Pause size={13} strokeWidth={1.8} />
              <span>Stop All Queues</span>
            </button>
            <button
              type="button"
              onClick={onNewQueueClick}
              className="rheow-btn-secondary h-8 pl-[11px] pr-[13px] text-[12px] font-medium flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus size={13} strokeWidth={2} />
              <span>New Queue</span>
            </button>
          </>
        )}

        {activeView === 'scheduler' && (
          <>
            <button
              type="button"
              onClick={onRunSchedulerNow}
              className="rheow-btn-ghost h-8 pl-[11px] pr-[13px] text-[12px] font-medium flex items-center gap-1.5 whitespace-nowrap"
            >
              <Play size={13} strokeWidth={1.8} />
              <span>Run Now</span>
            </button>
            <button
              type="button"
              onClick={onAddClick}
              className="rheow-btn-primary h-8 pl-[11px] pr-[13px] text-[12px] font-medium flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus size={13} strokeWidth={2} />
              <span>New Schedule</span>
            </button>
          </>
        )}

        {activeView === 'grabber' && (
          <>
            <button
              type="button"
              onClick={onClearGrabber}
              disabled={grabberCount === 0}
              className="rheow-btn-ghost h-8 pl-[11px] pr-[13px] text-[12px] font-medium flex items-center gap-1.5 whitespace-nowrap disabled:opacity-45"
            >
              <Trash2 size={13} strokeWidth={1.8} />
              <span>Clear List</span>
            </button>
            <button
              type="button"
              onClick={onNewGrabClick}
              className="rheow-btn-secondary h-8 pl-[11px] pr-[13px] text-[12px] font-medium flex items-center gap-1.5 whitespace-nowrap"
            >
              <Globe size={13} strokeWidth={1.8} />
              <span>New Grab</span>
            </button>
          </>
        )}

        {activeView === 'settings' && (
          <>
            <button
              type="button"
              onClick={onResetSettingsDefaults}
              className="rheow-btn-ghost h-8 pl-[11px] pr-[13px] text-[12px] font-medium flex items-center gap-1.5 whitespace-nowrap"
            >
              <RotateCcw size={13} strokeWidth={1.8} />
              <span>Reset Defaults</span>
            </button>
            <button
              type="button"
              onClick={onOpenAppDataFolder}
              className="rheow-btn-secondary h-8 pl-[11px] pr-[13px] text-[12px] font-medium flex items-center gap-1.5 whitespace-nowrap"
            >
              <FolderOpen size={13} strokeWidth={1.8} />
              <span>Open App Folder</span>
            </button>
          </>
        )}
      </div>
    </header>
  );
};
