import React from 'react';
import { Layers, Plus, X } from 'lucide-react';
import type { DownloadItem } from '../types/download';
import type { QueueDownloadOrder, QueueRecord } from '../types/settings';
import { DownloadTable } from './DownloadTable';
import { FilterToolbar, type ToolbarSortDirection, type ToolbarSortField } from './FilterToolbar';
import { QueueControlBar } from './QueueControlBar';
import { Button } from './ui/Button';

export interface QueuesViewProps {
  queues: QueueRecord[];
  activeQueueId: string;
  onSelectQueue: (queueId: string) => void;
  onDeleteQueue: (queueId: string) => void;
  onStartQueue: (queueId: string) => void;
  onPauseQueue: (queueId: string) => void;
  onUpdateQueue: (
    queueId: string,
    patch: { maxConcurrent?: number; downloadOrder?: QueueDownloadOrder }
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
    moveToQueue?: (queueId: string) => void;
    canPause: boolean;
    canResume: boolean;
    canDelete: boolean;
  };
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
  sortField: ToolbarSortField | null;
  sortDirection: ToolbarSortDirection;
  onSortChange: (field: ToolbarSortField | null, direction: ToolbarSortDirection) => void;
  /** Optional mock-fixture badge count overrides per queue ID (for deterministic 02A/02B verification). */
  queueCountsOverride?: Record<string, number>;
  /** Optional hero detail card slot rendered above the queue table. */
  heroSlot?: React.ReactNode;
}

const FALLBACK_QUEUE: QueueRecord = {
  id: 'main',
  name: 'Main Queue',
  maxConcurrent: 2,
  autoStart: false,
  downloadOrder: 'fifo',
  isRunning: false,
  createdAt: '',
};

/**
 * `QueuesView` matching FigCraft `02A` (Running), `02B` (Idle), and `02C` (Empty):
 * - Segmented queue pill bar shown when >1 queues exist (`02A`/`02B`), omitted on single empty queue (`02C`).
 * - Elevated `QueueControlBar` + `FilterToolbar` + `DownloadTable` or centered empty card.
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
  queueCountsOverride,
  heroSlot,
}) => {
  const activeQueue: QueueRecord =
    queues.find((q) => q.id === activeQueueId) ?? queues[0] ?? FALLBACK_QUEUE;

  const queueItems = downloads.filter((d) => (d.queueId || 'main') === activeQueue.id);
  const filteredItems = searchQuery.trim()
    ? queueItems.filter((d) => {
        const q = searchQuery.toLowerCase();
        return (
          d.fileName.toLowerCase().includes(q) ||
          d.url.toLowerCase().includes(q) ||
          d.domain.toLowerCase().includes(q)
        );
      })
    : queueItems;

  const waitingCount = queueItems.filter((d) => d.status === 'queued').length;
  const activeCount = queueItems.filter((d) => d.status === 'downloading').length;
  const emptyTitle =
    activeQueue.id === 'main' ? 'Main queue is empty' : `${activeQueue.name} is empty`;

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-4 overflow-hidden">
      {/* Multi-Queue Segmented Switcher Pill Tray (`02A`/`02B`) */}
      {queues.length > 1 && (
        <div className="flex items-center gap-2 overflow-x-auto custom-scrollbar shrink-0">
          <div
            role="tablist"
            aria-label="Download queues"
            className="inline-flex items-center gap-1 p-1 rounded-popover bg-bg-card border border-border-default"
          >
            {queues.map((q) => {
              const isActive = q.id === activeQueue.id;
              const count =
                queueCountsOverride?.[q.id] ??
                downloads.filter((d) => (d.queueId || 'main') === q.id).length;
              return (
                <div
                  key={q.id}
                  role="tab"
                  tabIndex={0}
                  aria-selected={isActive}
                  onClick={() => onSelectQueue(q.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectQueue(q.id);
                    }
                  }}
                  className={`group h-7 rounded-sm border px-3 flex items-center gap-2 text-[12px] font-medium transition-colors cursor-pointer select-none ${
                    isActive
                      ? 'bg-surface-info-subtle border-accent-primary text-white'
                      : 'bg-transparent border-transparent text-text-secondary hover:text-text-primary hover:bg-bg-secondary'
                  }`}
                >
                  {q.isRunning && (
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-status-success shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  <span className="whitespace-nowrap">{q.name}</span>
                  <span
                    className={`font-mono text-[11px] leading-none px-1.5 py-[2px] rounded-full ${
                      isActive
                        ? 'bg-surface-info-deep text-ink-info-light'
                        : 'bg-bg-secondary text-text-secondary'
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
                      className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 -mr-1 p-0.5 rounded hover:bg-black/25 text-ink-info-light hover:text-white transition-opacity"
                    >
                      <X size={11} aria-hidden="true" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Queue Control Bar */}
      <QueueControlBar
        queue={activeQueue}
        waitingCount={waitingCount}
        activeCount={activeCount}
        itemCount={queueItems.length}
        onStartQueue={onStartQueue}
        onPauseQueue={onPauseQueue}
        onUpdateQueue={onUpdateQueue}
        onAddDownloadClick={onAddToQueue}
      />

      {/* Toolbar & Table or Empty Queue Card (`02C`) */}
      {queueItems.length === 0 ? (
        <div className="flex-1 min-h-[260px] rounded-lg bg-bg-card/60 border border-border-default flex flex-col items-center justify-center text-center px-6 py-12 select-none">
          <div className="w-10 h-10 rounded-popover bg-bg-secondary border border-border-hover flex items-center justify-center text-text-muted mb-3.5">
            <Layers size={18} strokeWidth={1.7} aria-hidden="true" />
          </div>
          <p className="text-[14px] font-semibold text-text-primary tracking-[-0.005em]">
            {emptyTitle}
          </p>
          <p className="text-[12.5px] text-text-muted mt-1">
            Queue files with &ldquo;Download Later&rdquo; to process in sequence
          </p>
          <Button
            variant="primary"
            size="md"
            onClick={onAddToQueue}
            leftIcon={<Plus size={13} strokeWidth={2} aria-hidden="true" />}
            className="mt-4 px-3.5"
          >
            Add to Queue
          </Button>
        </div>
      ) : (
        <>
          {heroSlot}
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
