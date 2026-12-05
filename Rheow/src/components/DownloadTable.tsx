import React, { useState, useMemo } from 'react';
import {
  FolderArchive,
  Archive,
  Terminal,
  Film,
  FileText,
  Music,
  Pause,
  Play,
  FolderOpen,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  Timer,
  AlertCircle,
  XCircle,
  RotateCcw,
  MoreHorizontal,
  Plus,
} from 'lucide-react';
import type { DownloadItem, DownloadCategory } from '../types/download';
import type { QueueRecord } from '../types/settings';
import { truncateFileName, truncateUrl, formatBytes } from '../utils/format';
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
  sortField: ToolbarSortField | null;
  sortDirection: ToolbarSortDirection;
  onSortChange: (field: ToolbarSortField | null, direction: ToolbarSortDirection) => void;
  emptyTitle?: string;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
}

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
  sortField,
  sortDirection,
  onSortChange,
  emptyTitle = 'No downloads yet',
  emptyActionLabel,
  onEmptyAction,
}) => {
  const [contextMenu, setContextMenu] = useState<{
    item: DownloadItem;
    position: { x: number; y: number };
  } | null>(null);

  const handleSort = (field: ToolbarSortField) => {
    if (sortField !== field) {
      onSortChange(field, field === 'size' || field === 'speed' ? 'desc' : 'asc');
    } else {
      const defaultDir: ToolbarSortDirection =
        field === 'size' || field === 'speed' ? 'desc' : 'asc';
      if (sortDirection === defaultDir) {
        onSortChange(field, defaultDir === 'asc' ? 'desc' : 'asc');
      } else {
        onSortChange(null, 'desc');
      }
    }
  };

  const sortedItems = useMemo(() => {
    if (!sortField || sortField === 'createdAt') return items;

    return [...items].sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case 'name':
          cmp = a.fileName.localeCompare(b.fileName, undefined, {
            sensitivity: 'base',
            numeric: true,
          });
          break;
        case 'size': {
          const sizeA = a.totalSize > 0 ? a.totalSize : 0;
          const sizeB = b.totalSize > 0 ? b.totalSize : 0;
          cmp = sizeA - sizeB || a.downloadedSize - b.downloadedSize;
          break;
        }
        case 'speed':
          cmp = a.speedBytesPerSecond - b.speedBytesPerSecond;
          break;
        case 'timeLeft':
          cmp = parseEtaToSeconds(a.eta) - parseEtaToSeconds(b.eta);
          break;
        case 'status': {
          const orderA = STATUS_ORDER[a.status] ?? 99;
          const orderB = STATUS_ORDER[b.status] ?? 99;
          cmp = orderA - orderB || a.fileName.localeCompare(b.fileName);
          break;
        }
      }
      return sortDirection === 'asc' ? cmp : -cmp;
    });
  }, [items, sortField, sortDirection]);

  if (items.length === 0) {
    return (
      <div className="flex-1 min-h-[220px] flex flex-col items-center justify-center gap-3 border border-[#27272A] rounded-[14px] bg-[#141416] text-center p-6 select-none">
        <div className="w-11 h-11 rounded-2xl bg-[#1F1F24] border border-[#27272A] flex items-center justify-center text-[#71717A]">
          <FolderArchive className="w-5 h-5 stroke-[1.8]" />
        </div>
        <p className="text-sm font-semibold text-[#F4F4F5]">{emptyTitle}</p>
        {emptyActionLabel && onEmptyAction && (
          <button
            type="button"
            onClick={onEmptyAction}
            className="h-8 px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>{emptyActionLabel}</span>
          </button>
        )}
      </div>
    );
  }

  const allVisibleSelected = sortedItems.every((item) => selectedIds?.has(item.id));
  const someVisibleSelected = sortedItems.some((item) => selectedIds?.has(item.id));

  const renderSortHeader = (
    field: ToolbarSortField,
    label: string,
    extraColClass: string = 'px-3',
    align: 'left' | 'right' = 'left'
  ) => {
    const isActive = sortField === field;
    return (
      <th
        key={field}
        onClick={() => handleSort(field)}
        className={`${extraColClass} py-0 font-semibold ${
          align === 'right' ? 'text-right' : 'text-left'
        } whitespace-nowrap cursor-pointer group hover:text-[#F4F4F5] transition-colors select-none ${
          isActive ? 'text-[#F4F4F5]' : 'text-[#71717A]'
        }`}
      >
        <div
          className={`flex items-center gap-1 min-w-0 ${
            align === 'right' ? 'justify-end' : 'justify-start'
          }`}
        >
          <span className="truncate">{label}</span>
          {isActive ? (
            sortDirection === 'asc' ? (
              <ArrowUp className="w-3 h-3 text-[#60A5FA] stroke-[2.5] shrink-0" />
            ) : (
              <ArrowDown className="w-3 h-3 text-[#60A5FA] stroke-[2.5] shrink-0" />
            )
          ) : (
            <ArrowUpDown className="w-2.5 h-2.5 text-[#71717A] opacity-0 group-hover:opacity-70 transition-opacity shrink-0" />
          )}
        </div>
      </th>
    );
  };

  return (
    <div className="bg-[#141416] border border-[#27272A] rounded-[14px] overflow-hidden select-none flex-1 min-h-[220px] flex flex-col">
      {/* Header */}
      <div className="w-full shrink-0 bg-[#18181B] border-b border-[#27272A]">
        <table className="w-full text-left border-collapse table-fixed">
          <colgroup>
            <col className="min-w-[190px]" />
            <col className="w-[144px]" />
            <col className="w-[88px]" />
            <col className="w-[78px]" />
            <col className="w-[106px]" />
            <col className="w-[84px]" />
          </colgroup>
          <thead>
            <tr className="h-9 text-[11px] font-semibold tracking-[0.04em] uppercase text-[#71717A]">
              <th className="pl-4 pr-3 py-0 text-left">
                <div className="flex items-center gap-3 min-w-0">
                  <SelectionCheckbox
                    checked={allVisibleSelected && sortedItems.length > 0}
                    indeterminate={!allVisibleSelected && someVisibleSelected}
                    onClick={() => onToggleSelectAll?.()}
                    label="Select all visible downloads"
                  />
                  <button
                    type="button"
                    onClick={() => handleSort('name')}
                    className={`flex items-center gap-1 min-w-0 cursor-pointer group hover:text-[#F4F4F5] transition-colors ${
                      sortField === 'name' ? 'text-[#F4F4F5]' : 'text-[#71717A]'
                    }`}
                  >
                    <span className="truncate">FILE NAME</span>
                    {sortField === 'name' &&
                      (sortDirection === 'asc' ? (
                        <ArrowUp className="w-3 h-3 text-[#60A5FA] stroke-[2.5] shrink-0" />
                      ) : (
                        <ArrowDown className="w-3 h-3 text-[#60A5FA] stroke-[2.5] shrink-0" />
                      ))}
                  </button>
                </div>
              </th>
              {renderSortHeader('size', 'PROGRESS')}
              {renderSortHeader('speed', 'SPEED')}
              {renderSortHeader('timeLeft', 'ETA')}
              {renderSortHeader('status', 'STATUS')}
              <th className="pr-4 pl-2 py-0 font-semibold text-right whitespace-nowrap text-[#71717A]">
                ACTIONS
              </th>
            </tr>
          </thead>
        </table>
      </div>

      {/* Scrollable Body */}
      <div className="w-full flex-1 min-h-0 overflow-y-auto overflow-x-hidden rheow-scrollbar">
        <table className="w-full text-left border-collapse table-fixed">
          <colgroup>
            <col className="min-w-[190px]" />
            <col className="w-[144px]" />
            <col className="w-[88px]" />
            <col className="w-[78px]" />
            <col className="w-[106px]" />
            <col className="w-[84px]" />
          </colgroup>
          <tbody className="divide-y divide-[#27272A]/70 text-xs">
            {sortedItems.map((item) => {
              const isSelected = selectedId === item.id;
              const isChecked = selectedIds?.has(item.id) ?? false;
              const isMenuOpen = contextMenu?.item.id === item.id;
              const progress = Math.round(item.progressPercentage);

              return (
                <tr
                  key={item.id}
                  tabIndex={0}
                  onClick={() => onSelectItem(item)}
                  onDoubleClick={() => {
                    if (item.status === 'completed' && onOpenFile) {
                      onOpenFile(item.destinationPath);
                    } else {
                      onPauseToggle(item.id);
                    }
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setContextMenu({
                      item,
                      position: { x: e.clientX, y: e.clientY },
                    });
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
                      e.preventDefault();
                      const rect = e.currentTarget.getBoundingClientRect();
                      setContextMenu({
                        item,
                        position: {
                          x: rect.left + 80,
                          y: Math.min(rect.bottom, window.innerHeight - 360),
                        },
                      });
                    } else if (e.key === 'Enter') {
                      if (item.status === 'completed' && onOpenFile) {
                        onOpenFile(item.destinationPath);
                      } else {
                        onPauseToggle(item.id);
                      }
                    }
                  }}
                  className={`h-[52px] transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-[#2563EB] focus-visible:ring-inset ${
                    isSelected || isChecked || isMenuOpen
                      ? 'bg-[#1F1F24]'
                      : 'bg-[#141416] hover:bg-[#19191D]'
                  }`}
                >
                  {/* File */}
                  <td className="pl-4 pr-3 py-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <SelectionCheckbox
                        checked={isChecked}
                        onClick={() => onToggleSelect?.(item.id)}
                        label={`Select ${item.fileName}`}
                      />

                      <div className="w-7 h-7 rounded-lg bg-[#1F1F24] border border-[#27272A] flex items-center justify-center shrink-0">
                        {getCategoryIcon(item.category)}
                      </div>

                      <div className="flex flex-col gap-0.5 min-w-0 flex-1 overflow-hidden">
                        <span
                          className="text-[13px] font-semibold text-[#F4F4F5] truncate block"
                          title={item.fileName}
                        >
                          {truncateFileName(item.fileName, 36)}
                        </span>
                        <span
                          className="text-[11px] text-[#71717A] truncate block"
                          title={item.domain}
                        >
                          {truncateUrl(item.domain, 28)}
                        </span>
                      </div>
                    </div>
                  </td>

                  {/* Size & Progress */}
                  <td className="px-3 py-2 whitespace-nowrap">
                    <div className="w-full flex flex-col gap-1">
                      <div className="flex items-center justify-between text-[10px] font-mono tabular-nums">
                        <span className="text-[#A1A1AA] truncate">
                          {formatBytes(item.downloadedSize)} / {formatBytes(item.totalSize)}
                        </span>
                        <span
                          className={`font-semibold shrink-0 ml-1 ${
                            progress === 100 ? 'text-[#34D399]' : 'text-[#F4F4F5]'
                          }`}
                        >
                          {progress}%
                        </span>
                      </div>

                      <div className="w-full h-1 bg-[#686873] rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            item.status === 'completed'
                              ? 'bg-[#10B981]'
                              : item.status === 'error' || item.status === 'cancelled'
                              ? 'bg-[#EF4444]'
                              : item.status === 'paused'
                              ? 'bg-[#F59E0B]'
                              : 'bg-[#2563EB]'
                          }`}
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>
                  </td>

                  {/* Speed */}
                  <td className="px-3 py-2 whitespace-nowrap font-mono tabular-nums text-[11px]">
                    {item.status === 'downloading' ? (
                      <span className="text-[#60A5FA]">
                        {formatBytes(item.speedBytesPerSecond)}/s
                      </span>
                    ) : item.status === 'error' || item.status === 'cancelled' ? (
                      <span className="text-[#71717A]">—</span>
                    ) : (
                      <span className="text-[#71717A]">0 KB/s</span>
                    )}
                  </td>

                  {/* ETA */}
                  <td className="px-3 py-2 whitespace-nowrap font-mono tabular-nums text-[11px]">
                    {item.status === 'downloading' ? (
                      <span className="text-[#F4F4F5]">{item.eta}</span>
                    ) : item.status === 'completed' ? (
                      <span className="text-[#71717A]">Done</span>
                    ) : item.status === 'error' ? (
                      <span className="text-[#F87171]">Failed</span>
                    ) : (
                      <span className="text-[#71717A]">{item.eta}</span>
                    )}
                  </td>

                  {/* Status */}
                  <td className="px-3 py-2 whitespace-nowrap">
                    <StatusBadge status={item.status} />
                  </td>

                  {/* Actions */}
                  <td
                    className="pr-4 pl-2 py-2 text-right whitespace-nowrap"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-end gap-1">
                      {item.status === 'completed' ? (
                        <button
                          type="button"
                          onClick={() => onOpenFolder(item.destinationPath)}
                          title="Show in Folder"
                          aria-label={`Show ${item.fileName} in folder`}
                          className="w-7 h-7 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#27272A] text-[#A1A1AA] hover:text-[#F4F4F5] flex items-center justify-center active:scale-95 transition-all cursor-pointer"
                        >
                          <FolderOpen className="w-3.5 h-3.5 stroke-[2]" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onPauseToggle(item.id)}
                          title={
                            item.status === 'downloading'
                              ? 'Pause'
                              : item.status === 'error'
                              ? 'Retry'
                              : 'Resume'
                          }
                          aria-label={
                            item.status === 'downloading'
                              ? `Pause ${item.fileName}`
                              : item.status === 'error'
                              ? `Retry ${item.fileName}`
                              : `Resume ${item.fileName}`
                          }
                          className="w-7 h-7 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#27272A] text-[#A1A1AA] hover:text-[#F4F4F5] flex items-center justify-center active:scale-95 transition-all cursor-pointer"
                        >
                          {item.status === 'downloading' ? (
                            <Pause className="w-3.5 h-3.5 stroke-[2.2]" />
                          ) : item.status === 'error' ? (
                            <RotateCcw className="w-3.5 h-3.5 stroke-[2.2]" />
                          ) : (
                            <Play className="w-3.5 h-3.5 fill-current" />
                          )}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={(e) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          setContextMenu({
                            item,
                            position: { x: rect.right - 220, y: rect.bottom + 4 },
                          });
                        }}
                        title="More actions"
                        aria-label={`Actions for ${item.fileName}`}
                        className="w-7 h-7 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#27272A] text-[#A1A1AA] hover:text-[#F4F4F5] flex items-center justify-center active:scale-95 transition-all cursor-pointer"
                      >
                        <MoreHorizontal className="w-3.5 h-3.5 stroke-[2.2]" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {contextMenu && (
        <DownloadContextMenu
          item={contextMenu.item}
          position={contextMenu.position}
          onClose={() => setContextMenu(null)}
          onOpenFile={(path) => onOpenFile?.(path)}
          onOpenFolder={onOpenFolder}
          onCopyUrl={(url) => onCopyUrl?.(url)}
          onPauseToggle={onPauseToggle}
          onRedownload={(id) => onRedownload?.(id)}
          onCancel={(id) => onCancel?.(id)}
          onDelete={(id, deleteFile) => onDelete(id, deleteFile)}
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

const SelectionCheckbox: React.FC<{
  checked: boolean;
  indeterminate?: boolean;
  onClick?: () => void;
  label: string;
}> = ({ checked, indeterminate = false, onClick, label }) => (
  <button
    type="button"
    role="checkbox"
    aria-checked={indeterminate ? 'mixed' : checked}
    aria-label={label}
    onClick={(e) => {
      e.stopPropagation();
      onClick?.();
    }}
    className={`w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40 ${
      checked || indeterminate
        ? 'bg-[#2563EB] border-[#2563EB] text-white'
        : 'bg-[#18181B] border-[#3F3F46] hover:border-[#71717A]'
    }`}
  >
    {indeterminate ? (
      <span className="w-2 h-0.5 bg-white rounded-full" />
    ) : checked ? (
      <Check className="w-2.5 h-2.5 stroke-[2.8]" />
    ) : null}
  </button>
);

function getCategoryIcon(cat: DownloadCategory) {
  switch (cat) {
    case 'Compressed':
      return <Archive className="w-3.5 h-3.5 text-[#A78BFA] stroke-[2]" />;
    case 'Programs':
      return <Terminal className="w-3.5 h-3.5 text-[#60A5FA] stroke-[2]" />;
    case 'Video':
      return <Film className="w-3.5 h-3.5 text-[#FB923C] stroke-[2]" />;
    case 'Documents':
      return <FileText className="w-3.5 h-3.5 text-[#34D399] stroke-[2]" />;
    case 'Music':
      return <Music className="w-3.5 h-3.5 text-[#22D3EE] stroke-[2]" />;
    default:
      return <FolderArchive className="w-3.5 h-3.5 text-[#A1A1AA] stroke-[2]" />;
  }
}

export const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  switch (status) {
    case 'downloading':
      return (
        <span className="bg-[#2563EB]/15 border border-[#2563EB]/30 rounded-full px-2 py-0.5 inline-flex items-center gap-1 text-[10px] font-medium text-[#60A5FA] select-none">
          <ArrowDown className="w-2.5 h-2.5 stroke-[2.5] animate-arrow-glide" />
          <span>Downloading</span>
        </span>
      );
    case 'completed':
      return (
        <span className="bg-[#10B981]/15 border border-[#10B981]/30 rounded-full px-2 py-0.5 inline-flex items-center gap-1 text-[10px] font-medium text-[#34D399] select-none">
          <Check className="w-2.5 h-2.5 stroke-[2.5]" />
          <span>Completed</span>
        </span>
      );
    case 'paused':
      return (
        <span className="bg-[#F59E0B]/15 border border-[#F59E0B]/30 rounded-full px-2 py-0.5 inline-flex items-center gap-1 text-[10px] font-medium text-[#FBBF24] select-none">
          <Pause className="w-2.5 h-2.5 stroke-[2.5]" />
          <span>Paused</span>
        </span>
      );
    case 'queued':
      return (
        <span className="bg-[#8B5CF6]/15 border border-[#8B5CF6]/30 rounded-full px-2 py-0.5 inline-flex items-center gap-1 text-[10px] font-medium text-[#A78BFA] select-none">
          <Timer className="w-2.5 h-2.5 stroke-[2.5]" />
          <span>Queued</span>
        </span>
      );
    case 'cancelled':
      return (
        <span className="bg-[#27272A]/80 border border-[#3F3F46] rounded-full px-2 py-0.5 inline-flex items-center gap-1 text-[10px] font-medium text-[#A1A1AA] select-none">
          <XCircle className="w-2.5 h-2.5 stroke-[2.5]" />
          <span>Cancelled</span>
        </span>
      );
    case 'error':
      return (
        <span className="bg-[#EF4444]/15 border border-[#EF4444]/30 rounded-full px-2 py-0.5 inline-flex items-center gap-1 text-[10px] font-medium text-[#F87171] select-none">
          <AlertCircle className="w-2.5 h-2.5 stroke-[2.5]" />
          <span>Failed</span>
        </span>
      );
    default:
      return (
        <span className="bg-[#1F1F24] border border-[#27272A] rounded-full px-2 py-0.5 inline-flex items-center gap-1 text-[10px] font-medium text-[#A1A1AA]">
          {status}
        </span>
      );
  }
};
