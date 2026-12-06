import React, { useState, useMemo } from 'react';
import {
  Pause,
  Play,
  FolderOpen,
  Check,
  Minus,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Tag,
  HardDrive,
  Gauge,
  Clock,
  CircleDot,
  Link2,
  DownloadCloud,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { DownloadItem } from '../types/download';
import type { QueueRecord } from '../types/settings';
import { formatBytes, formatSpeed } from '../utils/format';
import { FileTypeBadge } from './ui/FileTypeBadge';
import { StatusBadge } from './ui/StatusBadge';
import { DownloadContextMenu } from './DownloadContextMenu';
import type { ToolbarSortDirection, ToolbarSortField } from './FilterToolbar';

const parseEtaToSeconds = (eta: string): number => {
  if (!eta || eta === '--:--:--') return 99999999;
  if (eta === 'Finished') return 0;
  if (eta === 'Paused') return 99999990;
  if (eta === 'Queued') return 99999995;
  if (eta === 'Failed' || eta === 'Cancelled') return 99999999;

  let total = 0;
  const hMatch = eta.match(/(\d+)\s*h/);
  const mMatch = eta.match(/(\d+)\s*m/);
  const sMatch = eta.match(/(\d+)\s*s/);
  if (hMatch) total += parseInt(hMatch[1], 10) * 3600;
  if (mMatch) total += parseInt(mMatch[1], 10) * 60;
  if (sMatch) total += parseInt(sMatch[1], 10);
  return total > 0 ? total : 99999999;
};

const STATUS_ORDER: Record<string, number> = {
  downloading: 1,
  queued: 2,
  paused: 3,
  completed: 4,
  error: 5,
  cancelled: 6,
};

function extractHost(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

function formatCompactSizePair(downloaded: number, total: number): string {
  if (total <= 0) {
    return downloaded > 0 ? formatBytes(downloaded) : '0 B';
  }
  return `${formatBytes(downloaded)} / ${formatBytes(total)}`;
}

interface DownloadTableProps {
  items: DownloadItem[];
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
  queues?: QueueRecord[];
  selectedIds?: Set<string>;
  onToggleSelect?: (id: string) => void;
  onToggleSelectAll?: () => void;
  bulkActions?: {
    pause: () => void;
    resume: () => void;
    delete: () => void;
    canPause: boolean;
    canResume: boolean;
    canDelete: boolean;
  };
  sortField: ToolbarSortField | null;
  sortDirection: ToolbarSortDirection;
  onSortChange: (field: ToolbarSortField | null, direction: ToolbarSortDirection) => void;
  searchQuery?: string;
  onClearSearch?: () => void;
  emptyTitle?: string;
  emptySubtitle?: string;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
}

/**
 * `Rheow / Download Table` matching FigCraft Page 11 (`11_Sec3_Header_Hero_Table.png`)
 * & `01A` Multi-Select + `01D`/`01E` Empty states:
 * - Flat directly on `#141416` with `#1E1E22` hairline row dividers.
 * - Header transforms in-place to Multi-Select Bulk Action Bar (`01A`) when rows are checked.
 * - Rows: `h-[57px]`, selected row `bg-[#1F1F24]` with `#71717A` elevated progress track.
 */
export const DownloadTable: React.FC<DownloadTableProps> = ({
  items,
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
  queues = [],
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  bulkActions,
  sortField,
  sortDirection,
  onSortChange,
  searchQuery,
  onClearSearch,
  emptyTitle = 'No downloads yet',
  emptySubtitle = 'Add a link or capture downloads from your browser',
  emptyActionLabel,
  onEmptyAction,
}) => {
  const [contextMenu, setContextMenu] = useState<{
    item: DownloadItem;
    position: { x: number; y: number };
  } | null>(null);

  const sortedItems = useMemo(() => {
    if (!sortField) return items;
    const copy = [...items];
    copy.sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case 'name':
          cmp = a.fileName.localeCompare(b.fileName);
          break;
        case 'size':
          cmp = (a.totalSize || 0) - (b.totalSize || 0);
          break;
        case 'speed':
          cmp = (a.speedBytesPerSecond || 0) - (b.speedBytesPerSecond || 0);
          break;
        case 'timeLeft':
          cmp = parseEtaToSeconds(a.eta) - parseEtaToSeconds(b.eta);
          break;
        case 'status':
          cmp = (STATUS_ORDER[a.status] ?? 99) - (STATUS_ORDER[b.status] ?? 99);
          break;
        case 'createdAt':
        default:
          cmp = (a.createdAt || '').localeCompare(b.createdAt || '');
          break;
      }
      return sortDirection === 'asc' ? cmp : -cmp;
    });
    return copy;
  }, [items, sortField, sortDirection]);

  const checkedCount = selectedIds?.size ?? 0;
  const allChecked = sortedItems.length > 0 && checkedCount === sortedItems.length;
  const someChecked = checkedCount > 0 && checkedCount < sortedItems.length;

  const handleSortClick = (field: ToolbarSortField) => {
    if (sortField === field) {
      onSortChange(field, sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      onSortChange(field, field === 'name' ? 'asc' : 'desc');
    }
  };

  // Empty State (`01D` / `01E`)
  if (sortedItems.length === 0) {
    const isSearchEmpty = Boolean(searchQuery && searchQuery.trim().length > 0);
    return (
      <div className="flex-1 min-h-[260px] rounded-[12px] bg-[#18181B]/60 border border-[#242429] flex flex-col items-center justify-center text-center px-6 py-12 select-none">
        <div className="w-10 h-10 rounded-[10px] bg-[#1F1F24] border border-[#34343D] flex items-center justify-center text-[#8B8B94] mb-3.5">
          {isSearchEmpty ? <Search size={18} strokeWidth={1.7} /> : <DownloadCloud size={18} strokeWidth={1.7} />}
        </div>
        <p className="text-[14px] font-semibold text-[#F4F4F5] tracking-[-0.005em]">
          {isSearchEmpty ? `No matching downloads for "${searchQuery?.trim()}"` : emptyTitle}
        </p>
        {!isSearchEmpty && emptySubtitle && (
          <p className="text-[12.5px] text-[#8B8B94] mt-1 max-w-[340px]">{emptySubtitle}</p>
        )}
        {isSearchEmpty && onClearSearch ? (
          <button
            type="button"
            onClick={onClearSearch}
            className="rheow-btn-ghost h-8 px-3.5 text-[12px] font-medium flex items-center gap-1.5 mt-4"
          >
            <X size={13} />
            <span>Clear Search</span>
          </button>
        ) : emptyActionLabel && onEmptyAction ? (
          <button
            type="button"
            onClick={onEmptyAction}
            className="rheow-btn-primary h-8 px-3.5 text-[12px] font-medium flex items-center gap-1.5 mt-4"
          >
            <Plus size={13} strokeWidth={2} />
            <span>{emptyActionLabel}</span>
          </button>
        ) : null}
      </div>
    );
  }

  let queuedIndexCounter = 0;

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden select-none">
      {/* Header Row — Transforms into Multi-Select Bulk Action Bar (`01A`) */}
      {checkedCount > 0 && bulkActions ? (
        <div className="h-[45px] px-3 bg-[#18181B] border-y border-[#242429] rounded-t-[8px] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onToggleSelectAll}
              aria-label="Toggle select all"
              className="w-4 h-4 rounded-[4px] bg-[#2563EB] border border-[#3B82F6] text-white flex items-center justify-center shrink-0"
            >
              {allChecked ? <Check size={11} strokeWidth={2.6} /> : <Minus size={11} strokeWidth={2.6} />}
            </button>
            <span className="text-[12.5px] font-medium text-[#F4F4F5] tabular-nums">
              {checkedCount} selected
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={bulkActions.pause}
              disabled={!bulkActions.canPause}
              className="rheow-btn-secondary h-7 px-2.5 text-[12px] font-medium flex items-center gap-1.5 disabled:opacity-40"
            >
              <Pause size={12} />
              <span>Pause</span>
            </button>
            <button
              type="button"
              onClick={bulkActions.resume}
              disabled={!bulkActions.canResume}
              className="rheow-btn-ghost h-7 px-2.5 text-[12px] font-medium flex items-center gap-1.5 disabled:opacity-40"
            >
              <Play size={12} />
              <span>Resume</span>
            </button>
            <button
              type="button"
              onClick={bulkActions.delete}
              disabled={!bulkActions.canDelete}
              className="rheow-btn-danger-soft h-7 px-2.5 text-[12px] font-medium flex items-center gap-1.5 disabled:opacity-40"
            >
              <Trash2 size={12} />
              <span>Delete</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="h-[45px] px-3 bg-[#141416] border-b border-[#1E1E22] grid grid-cols-[minmax(210px,2.2fr)_88px_minmax(150px,1.5fr)_84px_66px_100px_68px] items-center gap-2 text-[12px] font-medium text-[#8B8B94] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {onToggleSelectAll && (
              <button
                type="button"
                onClick={onToggleSelectAll}
                aria-label="Select all downloads"
                className={`w-4 h-4 rounded-[4px] border flex items-center justify-center shrink-0 transition-colors ${
                  allChecked || someChecked
                    ? 'bg-[#2563EB] border-[#3B82F6] text-white'
                    : 'bg-transparent border-[#52525B] hover:border-[#71717A]'
                }`}
              >
                {allChecked ? (
                  <Check size={11} strokeWidth={2.6} />
                ) : someChecked ? (
                  <Minus size={11} strokeWidth={2.6} />
                ) : null}
              </button>
            )}
            <button
              type="button"
              onClick={() => handleSortClick('name')}
              className="truncate hover:text-[#F4F4F5] transition-colors text-left"
            >
              Name & Origin
            </button>
          </div>

          <div className="flex items-center gap-1.5 truncate">
            <Tag size={12} strokeWidth={1.7} className="shrink-0" />
            <span>Category</span>
          </div>

          <button
            type="button"
            onClick={() => handleSortClick('size')}
            className="flex items-center gap-1.5 truncate hover:text-[#F4F4F5] transition-colors text-left"
          >
            <HardDrive size={12} strokeWidth={1.7} className="shrink-0" />
            <span>Size & Progress</span>
          </button>

          <button
            type="button"
            onClick={() => handleSortClick('speed')}
            className="flex items-center gap-1.5 truncate hover:text-[#F4F4F5] transition-colors text-left"
          >
            <Gauge size={12} strokeWidth={1.7} className="shrink-0" />
            <span>Speed</span>
          </button>

          <button
            type="button"
            onClick={() => handleSortClick('timeLeft')}
            className="flex items-center gap-1.5 truncate hover:text-[#F4F4F5] transition-colors text-left"
          >
            <Clock size={12} strokeWidth={1.7} className="shrink-0" />
            <span>ETA</span>
          </button>

          <button
            type="button"
            onClick={() => handleSortClick('status')}
            className="flex items-center gap-1.5 truncate hover:text-[#F4F4F5] transition-colors text-left"
          >
            <CircleDot size={12} strokeWidth={1.7} className="shrink-0" />
            <span>Status</span>
          </button>

          <div className="text-right pr-1">Actions</div>
        </div>
      )}

      {/* Table Rows */}
      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
        {sortedItems.map((item) => {
          if (item.status === 'queued') queuedIndexCounter += 1;
          const isChecked = selectedIds?.has(item.id) ?? false;
          const isSelected = selectedId === item.id || isChecked;
          const isDownloading = item.status === 'downloading';
          const isCompleted = item.status === 'completed';
          const isPaused = item.status === 'paused';
          const isError = item.status === 'error' || item.status === 'cancelled';
          const isQueued = item.status === 'queued';

          const pct = Math.min(100, Math.max(0, Math.round(item.progressPercentage)));
          const barFill = isCompleted
            ? 'bg-[#10B981]'
            : isError
            ? 'bg-[#EF4444]'
            : isPaused
            ? 'bg-[#F59E0B]'
            : 'bg-[#3B82F6]';
          const pctColor = isCompleted
            ? 'text-[#34D399]'
            : isError
            ? 'text-[#F87171]'
            : isPaused
            ? 'text-[#FBBF24]'
            : isQueued
            ? 'text-[#8B8B94]'
            : 'text-[#60A5FA]';

          const etaText = isCompleted
            ? 'Done'
            : isQueued
            ? `Queue #${queuedIndexCounter}`
            : isError
            ? item.status === 'cancelled'
              ? 'Cancelled'
              : 'Error'
            : isPaused
            ? '—'
            : item.eta && item.eta !== '--:--:--'
            ? item.eta
            : '—';

          const speedText = isQueued
            ? 'Waiting'
            : isError
            ? '—'
            : isPaused
            ? '0 B/s'
            : formatSpeed(item.speedBytesPerSecond || 0);

          return (
            <div
              key={item.id}
              onClick={() => onSelectItem(item)}
              onContextMenu={(e) => {
                e.preventDefault();
                onSelectItem(item);
                setContextMenu({ item, position: { x: e.clientX, y: e.clientY } });
              }}
              className={`h-[57px] px-3 border-b border-[#1E1E22] grid grid-cols-[minmax(210px,2.2fr)_88px_minmax(150px,1.5fr)_84px_66px_100px_68px] items-center gap-2 transition-colors cursor-pointer ${
                isSelected ? 'bg-[#1F1F24]' : 'bg-transparent hover:bg-[#18181B]/75'
              }`}
            >
              {/* Name & Origin */}
              <div className="flex items-center gap-2.5 min-w-0">
                {onToggleSelect && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleSelect(item.id);
                    }}
                    aria-label={`Select ${item.fileName}`}
                    className={`w-4 h-4 rounded-[4px] border flex items-center justify-center shrink-0 transition-colors ${
                      isChecked
                        ? 'bg-[#2563EB] border-[#3B82F6] text-white'
                        : 'bg-transparent border-[#52525B] hover:border-[#71717A]'
                    }`}
                  >
                    {isChecked && <Check size={11} strokeWidth={2.6} />}
                  </button>
                )}
                <FileTypeBadge category={item.category} size="row" />
                <div className="flex flex-col min-w-0 leading-tight gap-0.5">
                  <span
                    className="text-[13px] font-medium text-[#F4F4F5] truncate"
                    title={item.fileName}
                  >
                    {item.fileName}
                  </span>
                  <span className="flex items-center gap-1 text-[11.5px] text-[#8B8B94] truncate">
                    <Link2 size={10} className="shrink-0 opacity-75" />
                    <span className="truncate">{item.domain || extractHost(item.url)}</span>
                  </span>
                </div>
              </div>

              {/* Category */}
              <div className="text-[13px] text-[#A1A1AA] truncate">{item.category}</div>

              {/* Size & Progress */}
              <div className="flex flex-col gap-[5px] pr-3 min-w-0">
                <div className="flex items-center justify-between gap-2 font-mono text-[11.5px] leading-none">
                  <span className="text-[#A1A1AA] truncate">
                    {formatCompactSizePair(item.downloadedSize, item.totalSize)}
                  </span>
                  <span className={`${pctColor} shrink-0`}>{pct}%</span>
                </div>
                <div
                  className={`w-full h-[3px] rounded-full overflow-hidden ${
                    isSelected ? 'bg-[#71717A]' : 'bg-[#686873]'
                  }`}
                >
                  <div
                    className={`h-full rounded-full transition-all duration-200 ${barFill}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>

              {/* Speed */}
              <div
                className={`font-mono text-[12px] truncate ${
                  isDownloading || isCompleted ? 'text-[#F4F4F5]' : 'text-[#8B8B94]'
                }`}
              >
                {speedText}
              </div>

              {/* ETA */}
              <div
                className={`font-mono text-[12px] truncate ${
                  isError ? 'text-[#F87171]' : 'text-[#8B8B94]'
                }`}
              >
                {etaText}
              </div>

              {/* Status */}
              <div className="flex items-center">
                <StatusBadge status={item.status} />
              </div>

              {/* Actions */}
              <div
                className="flex items-center justify-end gap-2"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (isCompleted) {
                      onOpenFolder(item.destinationPath);
                    } else if (isError && onRefreshLink) {
                      onRefreshLink(item);
                    } else {
                      onPauseToggle(item.id);
                    }
                  }}
                  title={
                    isCompleted
                      ? 'Open Folder'
                      : isError
                      ? 'Refresh Link'
                      : isDownloading
                      ? 'Pause'
                      : 'Resume'
                  }
                  className="w-[26px] h-[26px] rounded-[6px] flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#27272D] transition-colors"
                >
                  {isCompleted ? (
                    <FolderOpen size={13} strokeWidth={1.7} />
                  ) : isError ? (
                    <RefreshCw size={13} strokeWidth={1.7} className="text-[#60A5FA]" />
                  ) : isDownloading ? (
                    <Pause size={13} strokeWidth={1.7} />
                  ) : (
                    <Play size={13} strokeWidth={1.7} />
                  )}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    setContextMenu({
                      item,
                      position: { x: rect.right - 220, y: rect.bottom + 6 },
                    });
                  }}
                  title="More actions"
                  aria-label="More actions"
                  className="w-[26px] h-[26px] rounded-[6px] flex items-center justify-center text-[#8B8B94] hover:text-[#F4F4F5] hover:bg-[#27272D] transition-colors"
                >
                  <MoreHorizontal size={14} strokeWidth={1.7} />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {contextMenu && (
        <DownloadContextMenu
          item={contextMenu.item}
          position={contextMenu.position}
          onClose={() => setContextMenu(null)}
          onOpenFile={(p) => onOpenFile?.(p)}
          onOpenFolder={onOpenFolder}
          onCopyUrl={(url) => onCopyUrl?.(url)}
          onPauseToggle={onPauseToggle}
          onRedownload={(id) => onRedownload?.(id)}
          onCancel={(id) => onCancel?.(id)}
          onDelete={onDelete}
          onViewDetails={onViewDetails}
          onRefreshLink={onRefreshLink}
          onLimitSpeed={onLimitSpeed}
          queues={queues}
          onMoveToQueue={onMoveToQueue}
        />
      )}
    </div>
  );
};
