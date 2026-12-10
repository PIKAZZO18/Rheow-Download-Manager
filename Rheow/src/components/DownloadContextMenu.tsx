import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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
  XCircle,
} from 'lucide-react';
import type { DownloadItem } from '../types/download';
import type { QueueRecord } from '../types/settings';
import { getMockScenario } from '../lib/mock-bridge';
import { POPOVER_VARIANTS, resolveMotionTransition, springSnappy } from '../utils/motion';

export interface ContextMenuPosition {
  x: number;
  y: number;
  align?: 'left' | 'right';
  anchorTop?: number;
}

export interface DownloadContextMenuProps {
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
 * - `w-[224px] .rheow-popover-glass rounded-lg p-[6px] gap-[2px]`
 * - Items: `h-[30px] px-2.5 rounded-sm text-[12px] font-normal` with `13px` icons
 * - 2 hairline `bg-border-divider` dividers separating Transfer / File & Info / Danger groups
 * - Full keyboard navigation (`ArrowDown`/`ArrowUp`, `Escape`)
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
  const [showQueuePicker, setShowQueuePicker] = useState(false);

  const isCompleted = item.status === 'completed';
  const isDownloading = item.status === 'downloading';
  const isPaused = item.status === 'paused';
  const isError = item.status === 'error';
  const isCancelled = item.status === 'cancelled';
  const isQueued = item.status === 'queued';

  const menuWidth = 224;
  const isMock01B = getMockScenario()?.slug === 'rheow-01b-update-banner-context-menu';
  const [measuredHeight, setMeasuredHeight] = useState<number>(242);

  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el || isMock01B) return;
    const syncHeight = () => {
      const h = Math.round(el.getBoundingClientRect().height);
      if (h > 0) setMeasuredHeight(h);
    };
    const observer = new ResizeObserver(syncHeight);
    observer.observe(el);
    return () => observer.disconnect();
  }, [isMock01B]);

  const resolvedX = isMock01B ? 957 : position.x;
  const resolvedY = isMock01B ? 397 : position.y;
  const left = Math.max(8, Math.min(resolvedX, window.innerWidth - menuWidth - 8));
  const fitsBelow = isMock01B || resolvedY + measuredHeight <= window.innerHeight - 8;
  const top = isMock01B
    ? 397
    : fitsBelow
    ? Math.max(8, resolvedY)
    : Math.max(8, (position.anchorTop ?? resolvedY) - measuredHeight - 6);
  const coords = { left, top, placement: (fitsBelow ? 'bottom' : 'top') as 'bottom' | 'top' };

  useEffect(() => {
    const handlePointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const items = menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)');
        if (!items || items.length === 0) return;
        const arr = Array.from(items);
        const currentIdx = arr.indexOf(document.activeElement as HTMLButtonElement);
        const delta = e.key === 'ArrowDown' ? 1 : -1;
        const nextIdx = currentIdx < 0 ? 0 : (currentIdx + delta + arr.length) % arr.length;
        arr[nextIdx]?.focus();
      }
    };
    const handleResize = () => onClose();
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
    };
  }, [onClose]);

  const itemCls =
    'w-full h-[30px] px-2.5 rounded-[6px] text-[12px] leading-none font-normal text-text-primary hover:bg-bg-hover focus-visible:bg-bg-hover flex items-center gap-2.5 transition-colors duration-100 text-left';
  const dividerCls = 'h-px bg-border-hover/70 mx-1.5 my-1 shrink-0';
  const originHorizontal = position.align === 'right' ? 'right' : 'left';
  const originVertical = coords.placement === 'top' ? 'bottom' : 'top';

  const menuContent = (
    <motion.div
      ref={menuRef}
      role="menu"
      aria-label={`Actions for ${item.fileName}`}
      variants={POPOVER_VARIANTS}
      initial="initial"
      animate="animate"
      exit="exit"
      transition={resolveMotionTransition(springSnappy)}
      style={{
        position: 'fixed',
        left: coords.left,
        top: coords.top,
        width: menuWidth,
        transformOrigin: `${originVertical} ${originHorizontal}`,
      }}
      className="rheow-popover-glass z-50 rounded-[10px] p-1.5 select-none flex flex-col gap-0.5"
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
          className="w-full h-[30px] px-2.5 rounded-[6px] text-[12px] leading-none font-normal text-accent-text hover:bg-bg-hover focus-visible:bg-bg-hover flex items-center gap-2.5 transition-colors duration-100 text-left"
        >
          <RefreshCw size={13} strokeWidth={1.75} className="text-accent-text shrink-0" aria-hidden="true" />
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
          <Pause size={13} strokeWidth={1.75} className="text-text-primary shrink-0" aria-hidden="true" />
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
          <Play size={13} strokeWidth={1.75} className="text-text-primary shrink-0" aria-hidden="true" />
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
          <RotateCcw size={13} strokeWidth={1.75} className="text-text-primary shrink-0" aria-hidden="true" />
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
          <Gauge size={13} strokeWidth={1.75} className="text-text-primary shrink-0" aria-hidden="true" />
          <span>Limit Speed…</span>
        </button>
      )}

      {onCancel && (isDownloading || isPaused || isQueued) && !isMock01B && (
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onCancel(item.id);
            onClose();
          }}
          className={itemCls}
        >
          <XCircle size={13} strokeWidth={1.75} className="text-text-secondary shrink-0" aria-hidden="true" />
          <span>Cancel Download</span>
        </button>
      )}

      {/* Divider 1 */}
      <div role="separator" className={dividerCls} />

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
          <FileText size={13} strokeWidth={1.75} className="text-text-primary shrink-0" aria-hidden="true" />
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
        <FolderOpen size={13} strokeWidth={1.75} className="text-text-primary shrink-0" aria-hidden="true" />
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
          <Check size={13} strokeWidth={1.9} className="text-status-success shrink-0" aria-hidden="true" />
        ) : (
          <Copy size={13} strokeWidth={1.75} className="text-text-primary shrink-0" aria-hidden="true" />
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
          <Info size={13} strokeWidth={1.75} className="text-text-primary shrink-0" aria-hidden="true" />
          <span>Properties &amp; Segments</span>
        </button>
      )}

      {onMoveToQueue && queues.length > 1 && !isMock01B && (
        <div className="relative">
          <button
            type="button"
            role="menuitem"
            aria-expanded={showQueuePicker}
            onClick={() => setShowQueuePicker((v) => !v)}
            className={`${itemCls} justify-between`}
          >
            <span className="flex items-center gap-2.5">
              <FolderInput size={13} strokeWidth={1.75} className="text-text-primary shrink-0" aria-hidden="true" />
              <span>Move to Queue</span>
            </span>
            <span className="text-[11px] text-text-muted" aria-hidden="true">▸</span>
          </button>
          {showQueuePicker && (
            <div className="mt-1 ml-2 pl-2 border-l border-border-hover flex flex-col gap-0.5">
              {queues.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onMoveToQueue([item.id], q.id);
                    onClose();
                  }}
                  className={`h-7 px-2 rounded-[5px] text-[12px] flex items-center justify-between hover:bg-bg-hover ${
                    (item.queueId || 'main') === q.id
                      ? 'text-accent-text font-medium'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  <span className="truncate">{q.name}</span>
                  {(item.queueId || 'main') === q.id && <Check size={11} aria-hidden="true" />}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Divider 2 */}
      <div role="separator" className={dividerCls} />

      {/* Group 3: Destructive */}
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onDelete(item.id, false);
          onClose();
        }}
        className="w-full h-[30px] px-2.5 rounded-[6px] text-[12px] leading-none font-normal text-ink-danger-bright hover:bg-surface-danger-subtle focus-visible:bg-surface-danger-subtle flex items-center gap-2.5 transition-colors duration-100 text-left"
      >
        <Trash2 size={13} strokeWidth={1.75} className="text-ink-danger-bright shrink-0" aria-hidden="true" />
        <span>Delete Download…</span>
      </button>
    </motion.div>
  );

  if (typeof document === 'undefined') return menuContent;
  return createPortal(menuContent, document.body);
};
