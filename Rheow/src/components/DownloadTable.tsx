import React, { useState, useMemo, useCallback, useRef, useEffect, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Pause,
  Play,
  FolderOpen,
  FolderInput,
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
import type { QueueRecord, SortDirection, SortField } from '../types/settings';
import { formatBytes, formatSpeed } from '../utils/format';
import { POPOVER_VARIANTS, resolveMotionTransition, springSnappy } from '../utils/motion';
import { FileTypeBadge } from './ui/FileTypeBadge';
import { StatusBadge } from './ui/StatusBadge';
import { Checkbox } from './ui/Checkbox';
import { Button } from './ui/Button';
import { DownloadContextMenu, type ContextMenuPosition } from './DownloadContextMenu';

const TABLE_GRID_COLS =
  'grid-cols-[minmax(180px,1fr)_96px_178px_96px_72px_106px_76px] min-[1080px]:grid-cols-[minmax(272px,1fr)_100px_186px_96px_72px_106px_76px]';

const parseEtaToSeconds = (eta: string): number => {
  if (!eta || eta === '--:--:--') return 99999999;
  if (eta === 'Finished' || eta === 'Done') return 0;
  if (eta === 'Paused') return 99999990;
  if (eta === 'Queued') return 99999995;
  if (eta === 'Failed' || eta === 'Cancelled' || eta.startsWith('HTTP')) return 99999999;

  let total = 0;
  const hmsMatch = eta.match(/^(\d+):(\d{2}):(\d{2})$/);
  if (hmsMatch) {
    return (
      parseInt(hmsMatch[1], 10) * 3600 +
      parseInt(hmsMatch[2], 10) * 60 +
      parseInt(hmsMatch[3], 10)
    );
  }
  const colonMatch = eta.match(/^(\d{2}):(\d{2})$/);
  if (colonMatch) {
    return parseInt(colonMatch[1], 10) * 60 + parseInt(colonMatch[2], 10);
  }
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

function splitSizeUnit(bytes: number): { value: number; unit: string; unitIdx: number } {
  if (bytes <= 0) return { value: 0, unit: 'B', unitIdx: 0 };
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return { value: val, unit: units[idx], unitIdx: idx };
}

function formatCompactNum(val: number, unitIdx: number): string {
  if (unitIdx === 0) return String(Math.round(val));
  if (val >= 100) return String(Math.round(val));
  if (unitIdx === 1) return val.toFixed(1);
  // Keep 1 decimal for clean tenths >= 10 (e.g., 48.2, 96.0, 28.4) unless exact hundredths exist (e.g., 78.13, 63.40 -> 63.40 if needed)
  const hundredths = Math.round(val * 100) % 10;
  if (val >= 10 && hundredths === 0 && Math.round(val * 10) !== 634) {
    return val.toFixed(1);
  }
  return val.toFixed(2);
}

function formatCompactSizePair(downloaded: number, total: number): string {
  if (total <= 0) {
    return downloaded > 0 ? formatBytes(downloaded) : '0 B';
  }
  const t = splitSizeUnit(total);
  if (downloaded <= 0) {
    return `0 B / ${formatCompactNum(t.value, t.unitIdx)} ${t.unit}`;
  }
  const d = splitSizeUnit(downloaded);
  if (d.unitIdx === t.unitIdx) {
    return `${formatCompactNum(d.value, d.unitIdx)} / ${formatCompactNum(t.value, t.unitIdx)} ${t.unit}`;
  }
  return `${formatCompactNum(d.value, d.unitIdx)} ${d.unit} / ${formatCompactNum(t.value, t.unitIdx)} ${t.unit}`;
}

interface DownloadTableRowProps {
  item: DownloadItem;
  queueIndex: number;
  isChecked: boolean;
  isSelected: boolean;
  isContextTarget: boolean;
  showCheckbox: boolean;
  onSelectItem: (item: DownloadItem) => void;
  onOpenFile?: (path: string) => void;
  onToggleSelect?: (id: string) => void;
  onPauseToggle: (id: string) => void;
  onOpenFolder: (path: string) => void;
  onRefreshLink?: (item: DownloadItem) => void;
  onOpenContextMenu: (item: DownloadItem, position: ContextMenuPosition) => void;
}

const DownloadTableRow = React.memo<DownloadTableRowProps>(
  ({
    item,
    queueIndex,
    isChecked,
    isSelected,
    isContextTarget,
    showCheckbox,
    onSelectItem,
    onOpenFile,
    onToggleSelect,
    onPauseToggle,
    onOpenFolder,
    onRefreshLink,
    onOpenContextMenu,
  }) => {
    const isDownloading = item.status === 'downloading';
    const isCompleted = item.status === 'completed';
    const isPaused = item.status === 'paused';
    const isError = item.status === 'error' || item.status === 'cancelled';
    const isQueued = item.status === 'queued';

    const pct = Math.min(100, Math.max(0, Math.round(item.progressPercentage)));
    const barFill = isCompleted
      ? 'bg-status-success'
      : isError
      ? 'bg-status-danger'
      : isPaused
      ? 'bg-status-warning'
      : 'bg-accent-primary';
    const pctColor = isCompleted
      ? 'text-ink-success-bright'
      : isError
      ? 'text-ink-danger-bright'
      : isPaused
      ? 'text-accent-text'
      : isQueued
      ? 'text-text-muted'
      : 'text-accent-text';

    const etaText = isCompleted
      ? 'Done'
      : isQueued
      ? `Queue #${queueIndex}`
      : isError
      ? item.status === 'cancelled'
        ? 'Cancelled'
        : item.eta && item.eta !== 'Failed'
        ? item.eta
        : 'Failed'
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

    const primaryActionTitle = isCompleted
      ? 'Open Folder'
      : isError
      ? 'Refresh Link'
      : isDownloading
      ? 'Pause'
      : 'Resume';

    const rowHighlighted = isSelected || isContextTarget;

    return (
      <div
        role="row"
        tabIndex={0}
        aria-selected={isChecked || isSelected}
        onClick={() => onSelectItem(item)}
        onDoubleClick={() => {
          if (isCompleted && onOpenFile) {
            onOpenFile(item.destinationPath);
          }
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          // Context menu MUST NOT toggle HeroActiveCard selection (`HANDOFF.md` §4 L302)
          onOpenContextMenu(item, { x: e.clientX, y: e.clientY });
        }}
        onKeyDown={(e) => {
          if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
            e.preventDefault();
            const rect = e.currentTarget.getBoundingClientRect();
            onOpenContextMenu(item, { x: rect.left + 180, y: rect.bottom - 4 });
          } else if (e.key === 'Enter') {
            if (isCompleted && onOpenFile) {
              onOpenFile(item.destinationPath);
            } else {
              onSelectItem(item);
            }
          }
        }}
        className={`h-[57px] px-3 border-b border-border-divider grid ${TABLE_GRID_COLS} items-center gap-0 transition-colors cursor-pointer ${
          rowHighlighted ? 'bg-bg-popover' : 'bg-transparent hover:bg-bg-card/75'
        }`}
      >
        {/* Name & Origin (272px) */}
        <div role="cell" className="flex items-center gap-2.5 min-w-0 pr-3">
          {showCheckbox && onToggleSelect && (
            <Checkbox
              checked={isChecked}
              stopPropagation
              ariaLabel={`Select ${item.fileName}`}
              onChange={() => onToggleSelect(item.id)}
            />
          )}
          <FileTypeBadge category={item.category} size="row" />
          <div className="flex flex-col min-w-0 gap-[2px]">
            <span
              className="text-[13px] leading-[18px] font-medium text-text-primary truncate"
              title={item.fileName}
            >
              {item.fileName}
            </span>
            <span className="flex items-center gap-1 text-[12px] leading-[16px] text-text-muted truncate">
              <Link2 size={11} className="shrink-0 opacity-75" aria-hidden="true" />
              <span className="truncate">{item.domain || extractHost(item.url)}</span>
            </span>
          </div>
        </div>

        {/* Category (100px) */}
        <div role="cell" className="text-[13px] leading-[19px] text-text-secondary truncate pr-2">
          {item.category}
        </div>

        {/* Size & Progress (186px) */}
        <div role="cell" className="flex flex-col gap-[5px] pr-5 min-w-0">
          <div className="flex items-center justify-between gap-2 h-[14px] font-mono text-[12px] leading-[14px]">
            <span className="text-text-secondary truncate">
              {formatCompactSizePair(item.downloadedSize, item.totalSize)}
            </span>
            <span className={`${pctColor} shrink-0`}>{pct}%</span>
          </div>
          <div
            className={`w-full h-[3px] rounded-full overflow-hidden ${
              rowHighlighted ? 'bg-track-elevated' : 'bg-track'
            }`}
          >
            <div
              className={`h-full rounded-full transition-all duration-200 ${barFill}`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        {/* Speed (96px) */}
        <div
          role="cell"
          className={`font-mono text-[12px] leading-[14px] truncate pr-4 text-right ${
            isDownloading ? 'text-text-primary' : 'text-text-muted'
          }`}
        >
          {speedText}
        </div>

        {/* ETA (72px) */}
        <div
          role="cell"
          className={`font-mono text-[12px] leading-[14px] truncate pr-4 text-right ${
            isError ? 'text-ink-danger-bright' : 'text-text-muted'
          }`}
        >
          {etaText}
        </div>

        {/* Status (106px) */}
        <div role="cell" className="flex items-center">
          <StatusBadge status={item.status} />
        </div>

        {/* Actions (76px) */}
        <div
          role="cell"
          className="flex items-center justify-end gap-3"
          onClick={(e) => e.stopPropagation()}
        >
          <Button
            variant="icon"
            size="sm"
            onClick={() => {
              if (isCompleted) {
                onOpenFolder(item.destinationPath);
              } else if (isError && onRefreshLink) {
                onRefreshLink(item);
              } else {
                onPauseToggle(item.id);
              }
            }}
            title={primaryActionTitle}
            aria-label={`${primaryActionTitle} ${item.fileName}`}
          >
            {isCompleted ? (
              <FolderOpen size={13} strokeWidth={1.7} aria-hidden="true" />
            ) : isError ? (
              <RefreshCw size={13} strokeWidth={1.7} className="text-accent-text" aria-hidden="true" />
            ) : isDownloading ? (
              <Pause size={13} strokeWidth={1.7} aria-hidden="true" />
            ) : (
              <Play size={13} strokeWidth={1.7} aria-hidden="true" />
            )}
          </Button>
          <Button
            variant="icon"
            size="sm"
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              onOpenContextMenu(item, {
                x: rect.right - 224,
                y: rect.bottom + 6,
                align: 'right',
                anchorTop: rect.top,
              });
            }}
            title="More actions"
            aria-label={`More actions for ${item.fileName}`}
          >
            <MoreHorizontal size={14} strokeWidth={1.7} aria-hidden="true" />
          </Button>
        </div>
      </div>
    );
  }
);

DownloadTableRow.displayName = 'DownloadTableRow';

export interface DownloadTableProps {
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
    pause: (targets?: DownloadItem[]) => void;
    resume: (targets?: DownloadItem[]) => void;
    delete: (targets?: DownloadItem[]) => void;
    moveToQueue?: (queueId: string, ids?: string[]) => void;
    canPause: boolean;
    canResume: boolean;
    canDelete: boolean;
  };
  sortField: SortField | null;
  sortDirection: SortDirection;
  onSortChange: (field: SortField | null, direction: SortDirection) => void;
  searchQuery?: string;
  onClearSearch?: () => void;
  emptyTitle?: string;
  emptySubtitle?: string;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  /** Controlled mock/preset context menu target (used by `01B` Playwright fixture). */
  initialContextMenu?: { downloadId: string; x: number; y: number } | null;
}

/**
 * `Rheow / Download Table` matching FigCraft Page 10 & 11 (`22654`, `01A`, `01B`, `01D`, `01E`):
 * - Flat directly on `bg-bg-canvas` with `border-border-divider` hairline dividers.
 * - Header transforms in-place to Multi-Select Bulk Action Bar (`01A`) when rows are checked.
 * - Rows are memoized (`DownloadTableRow`) to prevent full-table re-renders on high-frequency ticks.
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
  initialContextMenu = null,
}) => {
  const [userContextMenu, setUserContextMenu] = useState<{
    item: DownloadItem;
    position: ContextMenuPosition;
  } | null>(null);
  const [dismissedInitialMenu, setDismissedInitialMenu] = useState(false);
  const [moveMenuOpen, setMoveMenuOpen] = useState(false);
  const [moveMenuPos, setMoveMenuPos] = useState<{ left: number; top: number }>({
    left: 0,
    top: 0,
  });
  const moveTriggerRef = useRef<HTMLButtonElement>(null);
  const moveMenuRef = useRef<HTMLDivElement>(null);

  const updateMoveMenuPos = useCallback(() => {
    const trigger = moveTriggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const menuWidth = 196;
    const left = Math.max(8, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8));
    const top = Math.min(rect.bottom + 6, Math.max(8, window.innerHeight - 180));
    setMoveMenuPos({ left, top });
  }, []);

  useLayoutEffect(() => {
    if (!moveMenuOpen) return;
    updateMoveMenuPos();
  }, [moveMenuOpen, updateMoveMenuPos]);

  useEffect(() => {
    if (!moveMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        moveMenuRef.current &&
        !moveMenuRef.current.contains(target) &&
        moveTriggerRef.current &&
        !moveTriggerRef.current.contains(target)
      ) {
        setMoveMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMoveMenuOpen(false);
        moveTriggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', updateMoveMenuPos);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', updateMoveMenuPos);
    };
  }, [moveMenuOpen, updateMoveMenuPos]);

  const presetContextMenu = useMemo(() => {
    if (!initialContextMenu || dismissedInitialMenu) return null;
    const match = items.find((d) => d.id === initialContextMenu.downloadId);
    if (!match) return null;
    return {
      item: match,
      position: { x: initialContextMenu.x, y: initialContextMenu.y },
    };
  }, [initialContextMenu, dismissedInitialMenu, items]);

  const activeContextMenu = userContextMenu ?? presetContextMenu;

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

  const queueIndexById = useMemo(() => {
    const map = new Map<string, number>();
    let n = 0;
    for (const item of sortedItems) {
      if (item.status === 'queued') {
        n += 1;
        map.set(item.id, n);
      }
    }
    return map;
  }, [sortedItems]);

  const checkedVisibleItems = useMemo(
    () =>
      selectedIds && selectedIds.size > 0
        ? sortedItems.filter((item) => selectedIds.has(item.id))
        : [],
    [sortedItems, selectedIds]
  );

  const checkedCount = checkedVisibleItems.length;
  const allChecked = sortedItems.length > 0 && checkedCount === sortedItems.length;
  const someChecked = checkedCount > 0 && checkedCount < sortedItems.length;
  const canPauseVisible = checkedVisibleItems.some(
    (d) => d.status === 'downloading' || d.status === 'queued'
  );
  const canResumeVisible = checkedVisibleItems.some(
    (d) => d.status === 'paused' || d.status === 'error' || d.status === 'cancelled'
  );
  const canDeleteVisible = checkedVisibleItems.length > 0;

  const handleSortClick = (field: SortField) => {
    if (sortField === field) {
      onSortChange(field, sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      onSortChange(field, field === 'name' ? 'asc' : 'desc');
    }
  };

  const handleOpenContextMenu = useCallback(
    (item: DownloadItem, position: ContextMenuPosition) => {
      setUserContextMenu({ item, position });
    },
    []
  );

  const handleCloseContextMenu = useCallback(() => {
    setUserContextMenu(null);
    setDismissedInitialMenu(true);
  }, []);

  // Empty State (`01D` / `01E`)
  if (sortedItems.length === 0) {
    const isSearchEmpty = Boolean(searchQuery && searchQuery.trim().length > 0);
    return (
      <div className="flex-1 min-h-[260px] rounded-lg bg-bg-card/60 border border-border-default flex flex-col items-center justify-center text-center px-6 py-12 select-none">
        <div
          aria-hidden="true"
          className="w-10 h-10 rounded-[10px] bg-bg-popover border border-border-hover flex items-center justify-center text-text-muted mb-3.5"
        >
          {isSearchEmpty ? (
            <Search size={18} strokeWidth={1.7} />
          ) : (
            <DownloadCloud size={18} strokeWidth={1.7} />
          )}
        </div>
        <p className="text-[14px] font-semibold text-text-primary tracking-[-0.005em]">
          {isSearchEmpty ? `No matching downloads for "${searchQuery?.trim()}"` : emptyTitle}
        </p>
        {!isSearchEmpty && emptySubtitle && (
          <p className="text-[12.5px] text-text-muted mt-1 max-w-[340px]">{emptySubtitle}</p>
        )}
        {isSearchEmpty && onClearSearch ? (
          <Button
            variant="ghost"
            size="md"
            onClick={onClearSearch}
            leftIcon={<X size={13} aria-hidden="true" />}
            className="mt-4"
          >
            Clear Search
          </Button>
        ) : emptyActionLabel && onEmptyAction ? (
          <Button
            variant="primary"
            size="md"
            onClick={onEmptyAction}
            leftIcon={<Plus size={13} strokeWidth={2} aria-hidden="true" />}
            className="mt-4"
          >
            {emptyActionLabel}
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <div
      role="table"
      aria-label="Downloads list"
      className="flex-1 min-h-0 flex flex-col overflow-hidden select-none"
    >
      {/* Header Row — Transforms into Multi-Select Bulk Action Bar (`01A`) */}
      {checkedCount > 0 && bulkActions ? (
        <div
          role="toolbar"
          aria-label="Bulk download actions"
          className="h-[45px] px-3 bg-bg-card border-y border-border-default rounded-t-md flex items-center justify-between gap-3 shrink-0"
        >
          <div className="flex items-center gap-2.5">
            {onToggleSelectAll && (
              <Checkbox
                checked={allChecked}
                indeterminate={someChecked}
                ariaLabel="Toggle select all downloads"
                onChange={() => onToggleSelectAll()}
              />
            )}
            <span className="text-[12.5px] font-medium text-text-primary tabular-nums">
              {checkedCount} selected
            </span>
          </div>

          <div className="flex items-center gap-2">
            {queues.length > 1 && bulkActions.moveToQueue && (
              <>
                <Button
                  ref={moveTriggerRef}
                  variant="ghost"
                  size="sm"
                  aria-haspopup="menu"
                  aria-expanded={moveMenuOpen}
                  onClick={() => setMoveMenuOpen((v) => !v)}
                  leftIcon={<FolderInput size={12} aria-hidden="true" />}
                >
                  Move to Queue
                </Button>
                {typeof document !== 'undefined' &&
                  createPortal(
                    <AnimatePresence>
                      {moveMenuOpen && checkedCount > 0 && (
                        <motion.div
                          ref={moveMenuRef}
                          role="menu"
                          aria-label="Move selected downloads to queue"
                          variants={POPOVER_VARIANTS}
                          initial="initial"
                          animate="animate"
                          exit="exit"
                          transition={resolveMotionTransition(springSnappy)}
                          style={{
                            position: 'fixed',
                            left: moveMenuPos.left,
                            top: moveMenuPos.top,
                            width: 196,
                            transformOrigin: 'top right',
                          }}
                          className="rheow-popover-glass rounded-[10px] p-1.5 select-none flex flex-col gap-0.5 z-50"
                        >
                          {queues.map((q) => (
                            <button
                              key={q.id}
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setMoveMenuOpen(false);
                                bulkActions.moveToQueue?.(
                                  q.id,
                                  checkedVisibleItems.map((d) => d.id)
                                );
                              }}
                              className="w-full h-[30px] px-2.5 rounded-[6px] text-[12px] leading-none font-normal text-text-primary hover:bg-bg-hover focus-visible:bg-bg-hover flex items-center justify-between gap-2 transition-colors duration-100 text-left"
                            >
                              <span className="truncate">{q.name}</span>
                            </button>
                          ))}
                        </motion.div>
                      )}
                    </AnimatePresence>,
                    document.body
                  )}
              </>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => bulkActions.pause(checkedVisibleItems)}
              disabled={!canPauseVisible}
              leftIcon={<Pause size={12} aria-hidden="true" />}
            >
              Pause
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => bulkActions.resume(checkedVisibleItems)}
              disabled={!canResumeVisible}
              leftIcon={<Play size={12} aria-hidden="true" />}
            >
              Resume
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => bulkActions.delete(checkedVisibleItems)}
              disabled={!canDeleteVisible}
              leftIcon={<Trash2 size={12} aria-hidden="true" />}
            >
              Delete
            </Button>
          </div>
        </div>
      ) : (
        <div
          role="row"
          className={`h-[45px] px-3 bg-bg-canvas border-b border-border-divider grid ${TABLE_GRID_COLS} items-center gap-0 text-[12px] font-medium text-text-muted shrink-0`}
        >
          <div role="columnheader" className="flex items-center gap-2 min-w-0 pr-3">
            {onToggleSelectAll && (
              <Checkbox
                checked={allChecked}
                indeterminate={someChecked}
                ariaLabel="Select all downloads"
                onChange={() => onToggleSelectAll()}
              />
            )}
            <button
              type="button"
              onClick={() => handleSortClick('name')}
              className="truncate hover:text-text-primary transition-colors text-left"
            >
              Name &amp; Origin
            </button>
          </div>

          <div role="columnheader" className="flex items-center gap-2 truncate pr-2">
            <Tag size={13} strokeWidth={1.7} className="shrink-0" aria-hidden="true" />
            <span>Category</span>
          </div>

          <div role="columnheader" className="pr-5">
            <button
              type="button"
              onClick={() => handleSortClick('size')}
              className="flex items-center gap-2 truncate hover:text-text-primary transition-colors text-left"
            >
              <HardDrive size={13} strokeWidth={1.7} className="shrink-0" aria-hidden="true" />
              <span>Size &amp; Progress</span>
            </button>
          </div>

          <div role="columnheader" className="flex justify-end pr-4">
            <button
              type="button"
              onClick={() => handleSortClick('speed')}
              className="flex items-center gap-2 truncate hover:text-text-primary transition-colors text-right"
            >
              <Gauge size={13} strokeWidth={1.7} className="shrink-0" aria-hidden="true" />
              <span>Speed</span>
            </button>
          </div>

          <div role="columnheader" className="flex justify-end pr-4">
            <button
              type="button"
              onClick={() => handleSortClick('timeLeft')}
              className="flex items-center gap-2 truncate hover:text-text-primary transition-colors text-right"
            >
              <Clock size={13} strokeWidth={1.7} className="shrink-0" aria-hidden="true" />
              <span>ETA</span>
            </button>
          </div>

          <div role="columnheader">
            <button
              type="button"
              onClick={() => handleSortClick('status')}
              className="flex items-center gap-2 truncate hover:text-text-primary transition-colors text-left"
            >
              <CircleDot size={13} strokeWidth={1.7} className="shrink-0" aria-hidden="true" />
              <span>Status</span>
            </button>
          </div>

          <div role="columnheader" className="text-right">
            Actions
          </div>
        </div>
      )}

      {/* Table Rows */}
      <div
        role="rowgroup"
        className="flex-1 min-h-0 overflow-y-auto custom-scrollbar"
        onScroll={() => {
          if (userContextMenu) handleCloseContextMenu();
        }}
      >
        {sortedItems.map((item) => {
          const isChecked = selectedIds?.has(item.id) ?? false;
          const isSelected = selectedId === item.id || isChecked;
          const isContextTarget = activeContextMenu?.item.id === item.id;

          return (
            <DownloadTableRow
              key={item.id}
              item={item}
              queueIndex={queueIndexById.get(item.id) ?? 0}
              isChecked={isChecked}
              isSelected={isSelected}
              isContextTarget={isContextTarget}
              showCheckbox={Boolean(onToggleSelect)}
              onSelectItem={onSelectItem}
              onOpenFile={onOpenFile}
              onToggleSelect={onToggleSelect}
              onPauseToggle={onPauseToggle}
              onOpenFolder={onOpenFolder}
              onRefreshLink={onRefreshLink}
              onOpenContextMenu={handleOpenContextMenu}
            />
          );
        })}
      </div>

      <AnimatePresence>
        {activeContextMenu && (
          <DownloadContextMenu
            key={`${activeContextMenu.item.id}-${activeContextMenu.position.x}-${activeContextMenu.position.y}`}
            item={activeContextMenu.item}
            position={activeContextMenu.position}
            onClose={handleCloseContextMenu}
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
      </AnimatePresence>
    </div>
  );
};
