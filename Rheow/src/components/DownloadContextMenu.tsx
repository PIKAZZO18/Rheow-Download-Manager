import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  FileText,
  FolderOpen,
  Copy,
  Check,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  XCircle,
  Trash2,
  FileX,
  Info,
  RefreshCw,
  Gauge,
  FolderInput,
} from 'lucide-react';
import type { DownloadItem } from '../types/download';
import type { QueueRecord } from '../types/settings';
import { truncateFileName, formatBytes } from '../utils/format';
import { APPLE_SNAPPY, POPOVER_VARIANTS } from '../utils/motion';

export interface ContextMenuPosition {
  x: number;
  y: number;
}

interface DownloadContextMenuProps {
  item: DownloadItem;
  position: ContextMenuPosition;
  onClose: () => void;
  onOpenFile: (path: string) => void;
  onOpenFolder: (path: string) => void;
  onCopyUrl: (url: string) => void;
  onPauseToggle: (id: string) => void;
  onRedownload: (id: string) => void;
  onCancel: (id: string) => void;
  onDelete: (id: string, deleteFile?: boolean) => void;
  onViewDetails?: (item: DownloadItem) => void;
  onRefreshLink?: (item: DownloadItem) => void;
  onLimitSpeed?: (item: DownloadItem) => void;
  queues?: QueueRecord[];
  onMoveToQueue?: (ids: string[], queueId: string) => void;
}

export const DownloadContextMenu: React.FC<DownloadContextMenuProps> = ({
  item,
  position,
  onClose,
  onOpenFile,
  onOpenFolder,
  onCopyUrl,
  onPauseToggle,
  onRedownload,
  onCancel,
  onDelete,
  onViewDetails,
  onRefreshLink,
  onLimitSpeed,
  queues = [],
  onMoveToQueue,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);

  const MENU_WIDTH = 236;
  const MENU_HEIGHT = 390;
  const padding = 8;
  const coords = {
    x:
      typeof window !== 'undefined'
        ? Math.max(padding, Math.min(position.x, window.innerWidth - MENU_WIDTH - padding))
        : position.x,
    y:
      typeof window !== 'undefined'
        ? Math.max(padding, Math.min(position.y, window.innerHeight - MENU_HEIGHT - padding))
        : position.y,
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onClose();
      }
    };

    const handleDismissScroll = () => {
      onClose();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }

      if (menuRef.current && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
        event.preventDefault();
        const focusableButtons = Array.from(
          menuRef.current.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')
        );
        if (focusableButtons.length === 0) return;

        const currentIndex = focusableButtons.indexOf(document.activeElement as HTMLButtonElement);
        let nextIndex = 0;

        if (event.key === 'ArrowDown') {
          nextIndex =
            currentIndex >= 0 && currentIndex < focusableButtons.length - 1 ? currentIndex + 1 : 0;
        } else {
          nextIndex = currentIndex > 0 ? currentIndex - 1 : focusableButtons.length - 1;
        }

        focusableButtons[nextIndex]?.focus();
      }
    };

    window.addEventListener('pointerdown', handleClickOutside);
    window.addEventListener('scroll', handleDismissScroll, true);
    window.addEventListener('resize', handleDismissScroll);
    window.addEventListener('keydown', handleKeyDown);

    const firstBtn = menuRef.current?.querySelector<HTMLButtonElement>('button:not(:disabled)');
    firstBtn?.focus();

    return () => {
      window.removeEventListener('pointerdown', handleClickOutside);
      window.removeEventListener('scroll', handleDismissScroll, true);
      window.removeEventListener('resize', handleDismissScroll);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const handleCopyLink = () => {
    onCopyUrl(item.url);
    setCopied(true);
    setTimeout(() => {
      setCopied(false);
      onClose();
    }, 450);
  };

  const isCompleted = item.status === 'completed';
  const isDownloading = item.status === 'downloading';
  const isQueued = item.status === 'queued';
  const isPaused = item.status === 'paused';
  const isError = item.status === 'error';
  const canCancel = isDownloading || isQueued || isPaused;

  const otherQueues = queues.filter((q) => q.id !== (item.queueId || 'main'));

  return (
    <motion.div
      ref={menuRef}
      role="menu"
      aria-label={`Actions for ${item.fileName}`}
      tabIndex={-1}
      variants={POPOVER_VARIANTS}
      initial="initial"
      animate="animate"
      transition={APPLE_SNAPPY}
      style={{ left: `${coords.x}px`, top: `${coords.y}px` }}
      className="fixed z-50 w-[236px] bg-[#18181B] border border-[#3F3F46] rounded-xl shadow-[0_18px_40px_rgba(0,0,0,0.65)] p-1 text-xs select-none focus:outline-none"
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="px-2.5 py-1.5 border-b border-[#27272A] mb-1">
        <div className="text-[12px] font-semibold text-[#F4F4F5] truncate" title={item.fileName}>
          {truncateFileName(item.fileName, 26)}
        </div>
        <div className="text-[10px] text-[#71717A] flex items-center gap-1.5 font-mono tabular-nums mt-0.5">
          <span>
            {formatBytes(item.downloadedSize)} / {formatBytes(item.totalSize)}
          </span>
          <span>•</span>
          <span className="capitalize">{item.status}</span>
        </div>
      </div>

      {onViewDetails && (
        <MenuItem
          icon={<Info className="w-3.5 h-3.5 stroke-[2] text-[#60A5FA]" />}
          label="Show Details Panel"
          onClick={() => {
            onViewDetails(item);
            onClose();
          }}
        />
      )}

      <MenuItem
        icon={<FileText className="w-3.5 h-3.5 stroke-[2]" />}
        label="Open File"
        disabled={!isCompleted}
        onClick={() => {
          onOpenFile(item.destinationPath);
          onClose();
        }}
      />

      <MenuItem
        icon={<FolderOpen className="w-3.5 h-3.5 stroke-[2]" />}
        label="Show in Folder"
        onClick={() => {
          onOpenFolder(item.destinationPath);
          onClose();
        }}
      />

      <MenuItem
        icon={
          copied ? (
            <Check className="w-3.5 h-3.5 stroke-[2.2] text-[#34D399]" />
          ) : (
            <Copy className="w-3.5 h-3.5 stroke-[2]" />
          )
        }
        label={copied ? 'Copied!' : 'Copy Download Link'}
        onClick={handleCopyLink}
      />

      <div className="h-[1px] bg-[#27272A] my-1" role="separator" />

      {isDownloading ? (
        <MenuItem
          icon={<Pause className="w-3.5 h-3.5 stroke-[2.2]" />}
          label="Pause Download"
          onClick={() => {
            onPauseToggle(item.id);
            onClose();
          }}
        />
      ) : isError ? (
        <MenuItem
          icon={<RotateCcw className="w-3.5 h-3.5 stroke-[2.2] text-[#FBBF24]" />}
          label="Retry Download"
          onClick={() => {
            onPauseToggle(item.id);
            onClose();
          }}
        />
      ) : isCompleted ? (
        <MenuItem
          icon={<Play className="w-3.5 h-3.5 stroke-[2.2]" />}
          label="Resume Download"
          disabled={true}
          onClick={() => {}}
        />
      ) : (
        <MenuItem
          icon={<Play className="w-3.5 h-3.5 stroke-[2.2] text-[#60A5FA]" />}
          label="Resume Download"
          onClick={() => {
            onPauseToggle(item.id);
            onClose();
          }}
        />
      )}

      <MenuItem
        icon={<RotateCw className="w-3.5 h-3.5 stroke-[2]" />}
        label="Redownload from Beginning"
        onClick={() => {
          onRedownload(item.id);
          onClose();
        }}
      />

      {!isCompleted && onLimitSpeed && (
        <MenuItem
          icon={<Gauge className="w-3.5 h-3.5 stroke-[2] text-[#FBBF24]" />}
          label={
            item.speedLimitKb && item.speedLimitKb > 0
              ? `Speed Limit (${item.speedLimitKb} KB/s)...`
              : 'Set Speed Limit...'
          }
          onClick={() => {
            onLimitSpeed(item);
            onClose();
          }}
        />
      )}

      {onRefreshLink && !isCompleted && (
        <MenuItem
          icon={<RefreshCw className="w-3.5 h-3.5 stroke-[2] text-[#60A5FA]" />}
          label="Refresh Download Address..."
          onClick={() => {
            onRefreshLink(item);
            onClose();
          }}
        />
      )}

      {onMoveToQueue && otherQueues.length > 0 && !isCompleted && (
        <>
          <div className="h-[1px] bg-[#27272A] my-1" role="separator" />
          {otherQueues.slice(0, 3).map((q) => (
            <MenuItem
              key={q.id}
              icon={<FolderInput className="w-3.5 h-3.5 stroke-[2] text-[#A78BFA]" />}
              label={`Move to ${q.name}`}
              onClick={() => {
                onMoveToQueue([item.id], q.id);
                onClose();
              }}
            />
          ))}
        </>
      )}

      {canCancel && (
        <MenuItem
          icon={<XCircle className="w-3.5 h-3.5 stroke-[2] text-[#FBBF24]" />}
          label="Cancel Download"
          onClick={() => {
            onCancel(item.id);
            onClose();
          }}
        />
      )}

      <div className="h-[1px] bg-[#27272A] my-1" role="separator" />

      <MenuItem
        icon={<Trash2 className="w-3.5 h-3.5 stroke-[2]" />}
        label="Remove from List"
        tone="danger"
        onClick={() => {
          onDelete(item.id, false);
          onClose();
        }}
      />

      <MenuItem
        icon={<FileX className="w-3.5 h-3.5 stroke-[2]" />}
        label="Delete File from Disk"
        tone="danger"
        onClick={() => {
          onDelete(item.id, true);
          onClose();
        }}
      />
    </motion.div>
  );
};

interface MenuItemProps {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  tone?: 'normal' | 'danger';
}

const MenuItem: React.FC<MenuItemProps> = ({
  icon,
  label,
  onClick,
  disabled = false,
  tone = 'normal',
}) => {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onClick}
      className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-[7px] text-left text-[12px] font-medium transition-colors cursor-pointer select-none focus:outline-none ${
        disabled
          ? 'text-[#71717A] cursor-not-allowed opacity-45'
          : tone === 'danger'
          ? 'text-[#A1A1AA] hover:text-[#F87171] hover:bg-[#EF4444]/15 focus:bg-[#EF4444]/15 focus:text-[#F87171]'
          : 'text-[#F4F4F5] hover:bg-[#27272D] focus:bg-[#27272D]'
      }`}
    >
      <span className="w-4 h-4 flex items-center justify-center shrink-0 text-[#A1A1AA]">
        {icon}
      </span>
      <span className="truncate">{label}</span>
    </button>
  );
};
