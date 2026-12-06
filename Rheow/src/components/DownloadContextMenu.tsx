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
  Trash2,
  Info,
  RefreshCw,
  Gauge,
  FolderInput,
} from 'lucide-react';
import type { DownloadItem } from '../types/download';
import type { QueueRecord } from '../types/settings';
import { springSnappy, POPOVER_VARIANTS } from '../utils/motion';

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
  onCancel?: (id: string) => void;
  onDelete: (id: string, deleteFile?: boolean) => void;
  onViewDetails?: (item: DownloadItem) => void;
  onRefreshLink?: (item: DownloadItem) => void;
  onLimitSpeed?: (item: DownloadItem) => void;
  queues?: QueueRecord[];
  onMoveToQueue?: (ids: string[], queueId: string) => void;
}

/**
 * Floating Row Context Menu matching FigCraft `figcraft://node/26251` (`01B`):
 * - `w-[224px] bg-[#1F1F24]/[0.94] backdrop-blur-xl border-[#52525B] rounded-[12px] p-[6px]`
 * - Items: `h-[30px] px-2.5 rounded-[6px] text-[12px] font-normal` with `13px` `#F4F4F5` icons
 * - 2 hairline `#1E1E22` dividers separating Transfer / File & Info / Danger groups
 */
export const DownloadContextMenu: React.FC<DownloadContextMenuProps> = ({
  item,
  position,
  onClose,
  onOpenFile,
  onOpenFolder,
  onCopyUrl,
  onPauseToggle,
  onRedownload,
  onDelete,
  onViewDetails,
  onRefreshLink,
  onLimitSpeed,
  queues = [],
  onMoveToQueue,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  const [showQueuePicker, setShowQueuePicker] = useState(false);

  const isCompleted = item.status === 'completed';
  const isDownloading = item.status === 'downloading';
  const isPaused = item.status === 'paused';
  const isError = item.status === 'error';
  const isCancelled = item.status === 'cancelled';
  const isQueued = item.status === 'queued';

  const menuWidth = 224;
  const estHeight = 260;
  const clampedX = Math.max(8, Math.min(position.x, window.innerWidth - menuWidth - 8));
  const clampedY = Math.max(8, Math.min(position.y, window.innerHeight - estHeight - 8));

  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const itemCls =
    'w-full h-[30px] px-2.5 rounded-[6px] text-[12px] font-normal text-[#F4F4F5] hover:bg-[#27272D] flex items-center gap-2 transition-colors text-left';

  return (
    <motion.div
      ref={menuRef}
      role="menu"
      variants={POPOVER_VARIANTS}
      initial="initial"
      animate="animate"
      exit="exit"
      transition={springSnappy}
      style={{
        position: 'fixed',
        left: clampedX,
        top: clampedY,
        width: menuWidth,
        transformOrigin: 'top left',
      }}
      className="rheow-popover-glass z-50 rounded-[12px] p-[6px] select-none flex flex-col gap-[2px]"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Group 1: Transfer Actions */}
      {onRefreshLink && !isCompleted && (
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onRefreshLink(item);
            onClose();
          }}
          className="w-full h-[30px] px-2.5 rounded-[6px] text-[12px] font-normal text-[#60A5FA] hover:bg-[#27272D] flex items-center gap-2 transition-colors text-left"
        >
          <RefreshCw size={13} strokeWidth={1.75} className="text-[#60A5FA] shrink-0" />
          <span>Refresh Download Link…</span>
        </button>
      )}

      {isDownloading && (
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onPauseToggle(item.id);
            onClose();
          }}
          className={itemCls}
        >
          <Pause size={13} strokeWidth={1.75} className="text-[#F4F4F5] shrink-0" />
          <span>Pause Download</span>
        </button>
      )}

      {(isPaused || isQueued || isError) && (
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onPauseToggle(item.id);
            onClose();
          }}
          className={itemCls}
        >
          <Play size={13} strokeWidth={1.75} className="text-[#F4F4F5] shrink-0" />
          <span>Resume Download</span>
        </button>
      )}

      {(isCompleted || isCancelled) && (
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onRedownload(item.id);
            onClose();
          }}
          className={itemCls}
        >
          <RotateCcw size={13} strokeWidth={1.75} className="text-[#F4F4F5] shrink-0" />
          <span>Download Again</span>
        </button>
      )}

      {onLimitSpeed && !isCompleted && (
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onLimitSpeed(item);
            onClose();
          }}
          className={itemCls}
        >
          <Gauge size={13} strokeWidth={1.75} className="text-[#F4F4F5] shrink-0" />
          <span>Limit Speed…</span>
        </button>
      )}

      {/* Divider 1 */}
      <div className="h-px bg-[#1E1E22] my-[3px]" />

      {/* Group 2: File, URL & Properties */}
      {isCompleted && (
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onOpenFile(item.destinationPath);
            onClose();
          }}
          className={itemCls}
        >
          <FileText size={13} strokeWidth={1.75} className="text-[#F4F4F5] shrink-0" />
          <span>Open File</span>
        </button>
      )}

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onOpenFolder(item.destinationPath);
          onClose();
        }}
        className={itemCls}
      >
        <FolderOpen size={13} strokeWidth={1.75} className="text-[#F4F4F5] shrink-0" />
        <span>Open Containing Folder</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onCopyUrl(item.url);
          setCopied(true);
          window.setTimeout(() => onClose(), 180);
        }}
        className={itemCls}
      >
        {copied ? (
          <Check size={13} strokeWidth={1.9} className="text-[#10B981] shrink-0" />
        ) : (
          <Copy size={13} strokeWidth={1.75} className="text-[#F4F4F5] shrink-0" />
        )}
        <span>{copied ? 'Copied URL' : 'Copy Source URL'}</span>
      </button>

      {onViewDetails && (
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onViewDetails(item);
            onClose();
          }}
          className={itemCls}
        >
          <Info size={13} strokeWidth={1.75} className="text-[#F4F4F5] shrink-0" />
          <span>Properties &amp; Segments</span>
        </button>
      )}

      {onMoveToQueue && queues.length > 1 && (
        <div className="relative">
          <button
            type="button"
            role="menuitem"
            onClick={() => setShowQueuePicker((v) => !v)}
            className={`${itemCls} justify-between`}
          >
            <span className="flex items-center gap-2">
              <FolderInput size={13} strokeWidth={1.75} className="text-[#F4F4F5] shrink-0" />
              <span>Move to Queue</span>
            </span>
            <span className="text-[11px] text-[#8B8B94]">▸</span>
          </button>
          {showQueuePicker && (
            <div className="mt-1 ml-2 pl-2 border-l border-[#34343D] flex flex-col gap-0.5">
              {queues.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => {
                    onMoveToQueue([item.id], q.id);
                    onClose();
                  }}
                  className={`h-7 px-2 rounded-[5px] text-[12px] flex items-center justify-between hover:bg-[#27272D] ${
                    (item.queueId || 'main') === q.id
                      ? 'text-[#60A5FA] font-medium'
                      : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                  }`}
                >
                  <span className="truncate">{q.name}</span>
                  {(item.queueId || 'main') === q.id && <Check size={11} />}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Divider 2 */}
      <div className="h-px bg-[#1E1E22] my-[3px]" />

      {/* Group 3: Destructive */}
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onDelete(item.id, false);
          onClose();
        }}
        className="w-full h-[30px] px-2.5 rounded-[6px] text-[12px] font-normal text-[#F87171] hover:bg-[#3F1518] flex items-center gap-2 transition-colors text-left"
      >
        <Trash2 size={13} strokeWidth={1.75} className="text-[#F87171] shrink-0" />
        <span>Delete Download…</span>
      </button>
    </motion.div>
  );
};
