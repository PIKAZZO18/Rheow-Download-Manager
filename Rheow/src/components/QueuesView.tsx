import React from 'react';
import { X, Layers, Plus } from 'lucide-react';
import type { DownloadItem } from '../types/download';
import type { QueueRecord } from '../types/settings';
import { QueueControlBar } from './QueueControlBar';
import { FilterToolbar, type ToolbarSortDirection, type ToolbarSortField } from './FilterToolbar';
import { DownloadTable } from './DownloadTable';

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
  bulkActions?: {
    pause: () => void;
    resume: () => void;
    delete: () => void;
    canPause: boolean;
    canResume: boolean;
    canDelete: boolean;
  };
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
  sortField: ToolbarSortField | null;
  sortDirection: ToolbarSortDirection;
  onSortChange: (field: ToolbarSortField | null, direction: ToolbarSortDirection) => void;
}

/**
 * `QueuesView` matching FigCraft `02A`/`02B`/`02C` & `R02_MultiQueue_Switcher.png`.
 */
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
  bulkActions,
  searchQuery = '',
  onSearchChange,
  sortField,
  sortDirection,
  onSortChange,
}) => {
  const activeQueue: QueueRecord =
    queues.find((q) => q.id === activeQueueId) ||
    queues[0] || {
      id: 'main',
      name: 'Main Queue',
      maxConcurrent: 2,
      autoStart: true,
      downloadOrder: 'fifo',
      isRunning: false,
      createdAt: '',
    };

  const queueItems = downloads.filter((d) => (d.queueId || 'main') === activeQueue.id);
  const filteredItems = searchQuery.trim()
    ? queueItems.filter((d) => {
        const q = searchQuery.toLowerCase();
        return d.fileName.toLowerCase().includes(q) || d.url.toLowerCase().includes(q);
      })
    : queueItems;

  const waitingCount = queueItems.filter((d) => d.status === 'queued').length;
  const activeCount = queueItems.filter((d) => d.status === 'downloading').length;

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-4 overflow-hidden">
      {/* Multi-Queue Segmented Switcher Pill Tray (`R02_MultiQueue_Switcher.png`) */}
      <div className="flex items-center gap-2 overflow-x-auto custom-scrollbar shrink-0">
        <div className="inline-flex items-center gap-1 p-1 rounded-[10px] bg-[#18181B] border border-[#242429]">
          {queues.map((q) => {
            const isActive = q.id === activeQueue.id;
            const count = downloads.filter((d) => (d.queueId || 'main') === q.id).length;
            return (
              <div
                key={q.id}
                className={`group h-7 rounded-[6px] border px-3 flex items-center gap-2 text-[12px] font-medium transition-colors cursor-pointer select-none ${
                  isActive
                    ? 'bg-[#172554] border-[#3B82F6] text-white'
                    : 'bg-transparent border-transparent text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F24]'
                }`}
                onClick={() => onSelectQueue(q.id)}
              >
                {q.isRunning && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] shrink-0" />
                )}
                <span className="whitespace-nowrap">{q.name}</span>
                <span
                  className={`font-mono text-[11px] leading-none px-1.5 py-[2px] rounded-full ${
                    isActive
                      ? 'bg-[#1E3A8A] text-[#93C5FD]'
                      : 'bg-[#1F1F24] text-[#A1A1AA]'
                  }`}
                >
                  {count}
                </span>
                {q.id !== 'main' && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteQueue(q.id);
                    }}
                    title={`Delete ${q.name}`}
                    aria-label={`Delete ${q.name}`}
                    className="opacity-0 group-hover:opacity-100 -mr-1 p-0.5 rounded hover:bg-black/25 text-[#93C5FD] hover:text-white transition-opacity"
                  >
                    <X size={11} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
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

      {/* Toolbar & Table or Empty Queue Card (`02C`) */}
      {queueItems.length === 0 ? (
        <div className="flex-1 min-h-[260px] rounded-[12px] bg-[#18181B]/60 border border-[#242429] flex flex-col items-center justify-center text-center px-6 py-12 select-none">
          <div className="w-10 h-10 rounded-[10px] bg-[#1F1F24] border border-[#34343D] flex items-center justify-center text-[#8B8B94] mb-3.5">
            <Layers size={18} strokeWidth={1.7} />
          </div>
          <p className="text-[14px] font-semibold text-[#F4F4F5] tracking-[-0.005em]">
            {activeQueue.name} is empty
          </p>
          <p className="text-[12.5px] text-[#8B8B94] mt-1">
            Queue files with &ldquo;Download Later&rdquo; to process in sequence
          </p>
          <button
            type="button"
            onClick={onAddToQueue}
            className="rheow-btn-primary h-8 px-3.5 text-[12px] font-medium flex items-center gap-1.5 mt-4"
          >
            <Plus size={13} strokeWidth={2} />
            <span>Add to Queue</span>
          </button>
        </div>
      ) : (
        <>
          {onSearchChange && (
            <FilterToolbar
              searchQuery={searchQuery}
              onSearchChange={onSearchChange}
              sortField={sortField}
              sortDirection={sortDirection}
              onSortChange={onSortChange}
            />
          )}
          <DownloadTable
            items={filteredItems}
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
            bulkActions={bulkActions}
            sortField={sortField}
            sortDirection={sortDirection}
            onSortChange={onSortChange}
            searchQuery={searchQuery}
            onClearSearch={onSearchChange ? () => onSearchChange('') : undefined}
          />
        </>
      )}
    </div>
  );
};
