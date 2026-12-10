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
import type { ActiveView, StatusViewFilter } from '../types/settings';
import { Button } from './ui/Button';

export interface HeaderProps {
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
 * Floating 54px translucent Apple chrome (`Rheow / Top Header` from FigCraft Page 10 & 11):
 * - No left page title; contextual right-aligned 32px action buttons per screen (`gap-3`).
 * - Positioned over the workspace (`h-[54px] px-6`) so content scrolls cleanly underneath.
 */
export const Header: React.FC<HeaderProps> = ({
  activeView,
  isAllPaused,
  onTogglePauseResumeAll,
  onAddClick,
  onAddBatchClick,
  onAddToQueueClick,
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
            <Button
              variant="secondary"
              size="md"
              onClick={onTogglePauseResumeAll}
              leftIcon={
                isAllPaused ? (
                  <Play size={13} strokeWidth={1.8} aria-hidden="true" />
                ) : (
                  <Pause size={13} strokeWidth={1.8} aria-hidden="true" />
                )
              }
            >
              {isAllPaused ? 'Resume All' : 'Pause All'}
            </Button>
            <Button
              variant="ghost"
              size="md"
              onClick={onAddBatchClick}
              leftIcon={<ListPlus size={13} strokeWidth={1.8} aria-hidden="true" />}
            >
              Add Batch
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={onAddClick}
              leftIcon={<Plus size={13} strokeWidth={2} aria-hidden="true" />}
            >
              Add Download
            </Button>
          </>
        )}

        {activeView === 'queues' && (
          <>
            <Button
              variant="ghost"
              size="md"
              onClick={onStopAllQueuesClick}
              disabled={!hasActiveQueues}
              leftIcon={<Pause size={13} strokeWidth={1.8} aria-hidden="true" />}
            >
              Stop All Queues
            </Button>
            <Button
              variant="secondary"
              size="md"
              onClick={onNewQueueClick}
              leftIcon={<Plus size={13} strokeWidth={2} aria-hidden="true" />}
            >
              New Queue
            </Button>
            {onAddToQueueClick && (
              <Button
                variant="primary"
                size="md"
                onClick={onAddToQueueClick}
                leftIcon={<Plus size={13} strokeWidth={2} aria-hidden="true" />}
              >
                Add to Queue
              </Button>
            )}
          </>
        )}

        {activeView === 'scheduler' && (
          <>
            <Button
              variant="ghost"
              size="md"
              onClick={onRunSchedulerNow}
              leftIcon={<Play size={13} strokeWidth={1.8} aria-hidden="true" />}
            >
              Run Now
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={onAddClick}
              leftIcon={<Plus size={13} strokeWidth={2} aria-hidden="true" />}
            >
              Add to Queue
            </Button>
          </>
        )}

        {activeView === 'grabber' && (
          <>
            <Button
              variant="ghost"
              size="md"
              onClick={onClearGrabber}
              disabled={grabberCount === 0}
              leftIcon={<Trash2 size={13} strokeWidth={1.8} aria-hidden="true" />}
            >
              Clear List
            </Button>
            <Button
              variant="secondary"
              size="md"
              onClick={onNewGrabClick}
              leftIcon={<Globe size={13} strokeWidth={1.8} aria-hidden="true" />}
            >
              New Grab
            </Button>
          </>
        )}

        {activeView === 'settings' && (
          <>
            <Button
              variant="ghost"
              size="md"
              onClick={onResetSettingsDefaults}
              leftIcon={<RotateCcw size={13} strokeWidth={1.8} aria-hidden="true" />}
            >
              Reset Defaults
            </Button>
            <Button
              variant="secondary"
              size="md"
              onClick={onOpenAppDataFolder}
              leftIcon={<FolderOpen size={13} strokeWidth={1.8} aria-hidden="true" />}
            >
              Open App Folder
            </Button>
          </>
        )}
      </div>
    </header>
  );
};
