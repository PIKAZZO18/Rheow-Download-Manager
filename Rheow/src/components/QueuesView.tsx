import React from 'react';
import { motion } from 'motion/react';
import { X } from 'lucide-react';
import type { DownloadItem } from '../types/download';
import type { QueueRecord } from '../types/settings';
import { QueueControlBar } from './QueueControlBar';
import { DownloadTable } from './DownloadTable';
import type { ToolbarSortDirection, ToolbarSortField } from './FilterToolbar';
import { APPLE_SPRING } from '../utils/motion';

interface QueuesViewProps {
  queues: QueueRecord[];
  activeQueueId: string;
  onSelectQueue: (queueId: string) => void;
  onDeleteQueue: (queueId: string) => void;
  onStartQueue: (queueId: string) => void;
  onPauseQueue: (queueId: string) => void;
  onUpdateQueue: (
    queueId: string,
    patch: { maxConcurrent?: number; downloadOrder?: 'fifo' | 'smallest' }
  ) => void;
  onAddToQueue: () => void;
  downloads: DownloadItem[];
  selectedId?: string;
  onSelectItem: (item: DownloadItem) => void;
  onViewDetails?: (item: DownloadItem) => void;
  onPauseToggle: (id: string) => void;
  onCancel?: (id: string) => void;
  onOpenFolder: (path: string) => void;
  onOpenFile?: (path: string) => void;
  onDelete: (id: string, deleteFile?: boolean) => void;
  onRedownload?: (id: string) => void;
  onRefreshLink?: (item: DownloadItem) => void;
  onLimitSpeed?: (item: DownloadItem) => void;
  onCopyUrl?: (url: string) => void;
  onMoveToQueue?: (ids: string[], queueId: string) => void;
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onToggleSelectAll: () => void;
  sortField: ToolbarSortField | null;
  sortDirection: ToolbarSortDirection;
  onSortChange: (field: ToolbarSortField | null, direction: ToolbarSortDirection) => void;
}

export const QueuesView: React.FC<QueuesViewProps> = ({
  queues,
  activeQueueId,
  onSelectQueue,
  onDeleteQueue,
  onStartQueue,
  onPauseQueue,
  onUpdateQueue,
  onAddToQueue,
  downloads,
  selectedId,
  onSelectItem,
  onViewDetails,
  onPauseToggle,
  onCancel,
  onOpenFolder,
  onOpenFile,
  onDelete,
  onRedownload,
  onRefreshLink,
  onLimitSpeed,
  onCopyUrl,
  onMoveToQueue,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  sortField,
  sortDirection,
  onSortChange,
}) => {
  const activeQueue =
    queues.find((q) => q.id === activeQueueId) ??
    queues[0] ?? {
      id: 'main',
      name: 'Main Queue',
      maxConcurrent: 2,
      autoStart: false,
      downloadOrder: 'fifo' as const,
      isRunning: false,
      createdAt: '',
    };

  const queueDownloads = downloads.filter(
    (d) =>
      (d.queueId || 'main') === activeQueue.id &&
      (d.status === 'queued' || d.status === 'downloading' || d.status === 'paused')
  );
  const waitingCount = queueDownloads.filter((d) => d.status === 'queued').length;
  const activeCount = queueDownloads.filter((d) => d.status === 'downloading').length;

  return (
    <div className="flex-1 flex flex-col gap-3 min-h-0 overflow-hidden select-none">
      {/* Queue Switcher Pill Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 shrink-0">
        {queues.map((q) => {
          const isSelected = q.id === activeQueue.id;
          const count = downloads.filter(
            (d) => (d.queueId || 'main') === q.id && d.status === 'queued'
          ).length;

          return (
            <div
              key={q.id}
              className={`relative h-8 rounded-full flex items-center gap-1.5 px-3 text-xs font-medium border transition-colors shrink-0 ${
                isSelected
                  ? 'border-[#3F3F46] text-[#F4F4F5]'
                  : 'border-[#27272A] bg-[#141416] text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F24]/70'
              }`}
            >
              {isSelected && (
                <motion.span
                  layoutId="active-queue-pill"
                  transition={APPLE_SPRING}
                  className="absolute inset-0 rounded-full bg-[#1F1F24]"
                />
              )}
              <button
                type="button"
                onClick={() => onSelectQueue(q.id)}
                className="relative z-10 flex items-center gap-2 cursor-pointer"
              >
                {q.isRunning && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#34D399] animate-pulse shrink-0" />
                )}
                <span className="truncate max-w-[140px]">{q.name}</span>
                <span className="px-1.5 py-0.5 rounded-full bg-[#141416] border border-[#27272A] text-[10px] font-mono tabular-nums text-[#A1A1AA]">
                  {count}
                </span>
              </button>

              {q.id !== 'main' && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteQueue(q.id);
                  }}
                  title={`Delete ${q.name}`}
                  aria-label={`Delete ${q.name}`}
                  className="relative z-10 w-4 h-4 rounded-full flex items-center justify-center text-[#71717A] hover:text-[#F87171] hover:bg-[#27272D] cursor-pointer ml-0.5"
                >
                  <X className="w-3 h-3 stroke-[2.2]" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Queue Control Bar */}
      <QueueControlBar
        queue={activeQueue}
        waitingCount={waitingCount}
        activeCount={activeCount}
        onStartQueue={onStartQueue}
        onPauseQueue={onPauseQueue}
        onUpdateQueue={onUpdateQueue}
        onAddDownloadClick={onAddToQueue}
      />

      {/* Queue Items Table */}
      <DownloadTable
        items={queueDownloads}
        selectedId={selectedId}
        onSelectItem={onSelectItem}
        onViewDetails={onViewDetails}
        onPauseToggle={onPauseToggle}
        onCancel={onCancel}
        onOpenFolder={onOpenFolder}
        onOpenFile={onOpenFile}
        onDelete={onDelete}
        onRedownload={onRedownload}
        onRefreshLink={onRefreshLink}
        onLimitSpeed={onLimitSpeed}
        onCopyUrl={onCopyUrl}
        onMoveToQueue={onMoveToQueue}
        queues={queues}
        selectedIds={selectedIds}
        onToggleSelect={onToggleSelect}
        onToggleSelectAll={onToggleSelectAll}
        sortField={sortField}
        sortDirection={sortDirection}
        onSortChange={onSortChange}
        emptyTitle={`No items waiting in ${activeQueue.name}`}
        emptyActionLabel="Add to Queue"
        onEmptyAction={onAddToQueue}
      />
    </div>
  );
};
