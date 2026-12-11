import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  Pause,
  Play,
  FileText,
  FolderOpen,
  RefreshCw,
  MoreHorizontal,
  Gauge,
  X,
  CheckCircle2,
  Info,
} from 'lucide-react';
import type { DownloadItem } from '../types/download';
import { getMockScenario } from '../lib/mock-bridge';
import { formatBytes, formatSpeed } from '../utils/format';
import { computeConnectionLanes } from '../utils/segments';
import { FileTypeBadge } from './ui/FileTypeBadge';
import { StatusBadge } from './ui/StatusBadge';
import { Button } from './ui/Button';
import {
  POPOVER_VARIANTS,
  prefersReducedMotion,
  resolveMotionTransition,
  springDefault,
  springSnappy,
} from '../utils/motion';

function useFluidSpeed(targetBytesPerSec: number, isActive: boolean): string {
  const skipSmoothing = prefersReducedMotion() || getMockScenario() !== null;
  const [displaySpeed, setDisplaySpeed] = useState(targetBytesPerSec);
  const currentRef = useRef(targetBytesPerSec);
  const targetRef = useRef(targetBytesPerSec);

  useEffect(() => {
    const nextTarget = isActive ? targetBytesPerSec : 0;
    targetRef.current = nextTarget;
    if (skipSmoothing) {
      currentRef.current = nextTarget;
      return;
    }

    let rafId = 0;
    const tick = () => {
      const diff = targetRef.current - currentRef.current;
      if (Math.abs(diff) > 100) {
        currentRef.current += diff * 0.14;
      } else {
        currentRef.current = targetRef.current;
      }
      setDisplaySpeed(currentRef.current);
      if (Math.abs(targetRef.current - currentRef.current) > 100) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [targetBytesPerSec, isActive, skipSmoothing]);

  return formatSpeed(skipSmoothing ? (isActive ? targetBytesPerSec : 0) : displaySpeed);
}

function extractHost(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

function formatHeroSizeText(downloaded: number, total: number, compactPair: boolean): string {
  if (total <= 0) {
    return `${formatBytes(downloaded)} of Unknown`;
  }
  if (!compactPair) {
    return `${formatBytes(downloaded)} of ${formatBytes(total)}`;
  }
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let dIdx = 0;
  let dVal = Math.max(0, downloaded);
  while (dVal >= 1024 && dIdx < units.length - 1) {
    dVal /= 1024;
    dIdx += 1;
  }
  let tIdx = 0;
  let tVal = total;
  while (tVal >= 1024 && tIdx < units.length - 1) {
    tVal /= 1024;
    tIdx += 1;
  }
  const fmt = (v: number, i: number) => (i === 0 ? String(Math.round(v)) : v >= 100 ? String(Math.round(v)) : v.toFixed(2));
  if (dIdx === tIdx && downloaded > 0) {
    return `${fmt(dVal, dIdx)} / ${fmt(tVal, tIdx)} ${units[tIdx]}`;
  }
  return `${formatBytes(downloaded)} / ${formatBytes(total)}`;
}

export interface HeroActiveCardProps {
  item: DownloadItem | null;
  maxConnections?: number;
  speedLimiterMode?: 'global' | 'per_download';
  globalSpeedLimitKb?: number | null;
  enableSpeedLimiterOnStartup?: boolean;
  isGlobalCapLive?: boolean;
  onPauseToggle: (id: string) => void;
  onOpenFile?: (path: string) => void;
  onOpenFolder: (path: string) => void;
  onLimitSpeedClick: (item: DownloadItem) => void;
  onClose?: () => void;
  onRefreshLink?: (item: DownloadItem) => void;
  onCheckResumeSupport?: (id: string) => Promise<void>;
  onViewDetails?: (item: DownloadItem) => void;
}

/**
 * `Rheow / Hero Active Card` matching FigCraft Page 10 & 11 (`22654`, `01B`, `01G`):
 * - `bg-bg-card border-border-hover rounded-lg px-[18px] py-4`
 * - `38x38` FileTypeBadge + title/subtitle/8-lane multi-segment bar/meta left
 * - `1px x 56px` `bg-border-divider` vertical divider
 * - Speed (`16px SemiBold`) + `StatusBadge` + `[Primary]` (`28x28`) + `[...]` (`28x28`) right
 */
export const HeroActiveCard: React.FC<HeroActiveCardProps> = ({
  item,
  maxConnections = 8,
  speedLimiterMode = 'per_download',
  globalSpeedLimitKb,
  enableSpeedLimiterOnStartup = false,
  isGlobalCapLive = false,
  onPauseToggle,
  onOpenFile,
  onOpenFolder,
  onLimitSpeedClick,
  onClose,
  onRefreshLink,
  onCheckResumeSupport,
  onViewDetails,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [isCheckingResume, setIsCheckingResume] = useState(false);
  const [menuPos, setMenuPos] = useState<{ left: number; top: number; placement: 'bottom' | 'top' }>({
    left: 0,
    top: 0,
    placement: 'bottom',
  });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const fluidSpeedText = useFluidSpeed(
    item?.speedBytesPerSecond ?? 0,
    item?.status === 'downloading'
  );

  const updateMenuPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const menuWidth = 224;
    const measuredHeight = menuRef.current?.getBoundingClientRect().height || 168;
    const left = Math.max(8, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8));
    const fitsBelow = rect.bottom + 6 + measuredHeight <= window.innerHeight - 8;
    const placement: 'bottom' | 'top' = fitsBelow ? 'bottom' : 'top';
    const top = fitsBelow
      ? rect.bottom + 6
      : Math.max(8, rect.top - measuredHeight - 6);
    setMenuPos({ left, top, placement });
  }, []);

  useLayoutEffect(() => {
    if (!menuOpen) return;
    updateMenuPosition();
  }, [menuOpen, updateMenuPosition]);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        triggerRef.current &&
        !triggerRef.current.contains(target)
      ) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMenuOpen(false);
        triggerRef.current?.focus();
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
    const onViewportChange = () => updateMenuPosition();
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onViewportChange);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onViewportChange);
    };
  }, [menuOpen, updateMenuPosition]);

  if (!item) return null;

  const isDownloading = item.status === 'downloading';
  const isCompleted = item.status === 'completed';
  const isPaused = item.status === 'paused';
  const isError = item.status === 'error' || item.status === 'cancelled';
  const progressPercent = Math.round(item.progressPercentage);
  const host = item.domain || extractHost(item.url);

  const segments = computeConnectionLanes(item, maxConnections);
  const laneCount = segments.length;

  const laneGapClass =
    laneCount <= 8 ? 'gap-1.5' : laneCount <= 16 ? 'gap-1' : 'gap-[2px]';

  const speedTextColor = isCompleted
    ? 'text-ink-success-bright'
    : isError
    ? 'text-ink-danger-bright'
    : isPaused
    ? 'text-text-secondary'
    : 'text-accent-text';

  const speedDisplay = isError
    ? '—'
    : isPaused
    ? '0 KB/s'
    : isCompleted
    ? formatSpeed(item.speedBytesPerSecond || 0)
    : fluidSpeedText;

  const activeSpeedCapKb =
    item.speedLimitKb && item.speedLimitKb > 0
      ? item.speedLimitKb
      : speedLimiterMode === 'global' &&
          globalSpeedLimitKb &&
          globalSpeedLimitKb > 0 &&
          (enableSpeedLimiterOnStartup || isGlobalCapLive) &&
          getMockScenario() === null
      ? globalSpeedLimitKb
      : null;

  const handlePrimaryAction = () => {
    if (isCompleted) {
      onOpenFolder(item.destinationPath);
    } else if (isError && onRefreshLink) {
      onRefreshLink(item);
    } else {
      onPauseToggle(item.id);
    }
  };

  const primaryActionLabel = isCompleted
    ? 'Open Containing Folder'
    : isError
    ? 'Refresh Download Link'
    : isDownloading
    ? 'Pause Download'
    : 'Resume Download';

  const hasTransferGroup = !isCompleted;
  const itemCls =
    'w-full h-[30px] px-2.5 rounded-[6px] text-[12px] leading-none font-normal text-text-primary hover:bg-bg-hover focus-visible:bg-bg-hover flex items-center gap-2.5 transition-colors duration-100 text-left';
  const dividerCls = 'h-px bg-border-hover/70 mx-1.5 my-1 shrink-0';

  return (
    <motion.section
      aria-label="Active download details"
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={resolveMotionTransition(springDefault)}
      className="rheow-card-elevated px-[18px] py-4 flex items-center justify-between gap-0 shrink-0 select-none"
    >
      {/* Left: File Type Badge + Info + Multi-Segment Progress + Meta */}
      <div className="flex items-center gap-[14px] flex-1 min-w-0">
        <FileTypeBadge category={item.category} size="hero" />

        <div className="flex flex-col gap-[6px] flex-1 min-w-0">
          <div className="flex items-center gap-2 min-w-0 h-[19px]">
            <h2
              className="text-[14px] leading-[19px] font-semibold tracking-[-0.005em] text-text-primary truncate"
              title={item.fileName}
            >
              {item.fileName}
            </h2>
            {activeSpeedCapKb ? (
              <span className="font-mono text-[11px] px-1.5 py-0.5 rounded-[5px] bg-surface-warning-badge border border-status-warning/50 text-ink-warning-bright shrink-0">
                Cap{' '}
                {activeSpeedCapKb >= 1024
                  ? `${(activeSpeedCapKb / 1024).toFixed(1)} MB/s`
                  : `${activeSpeedCapKb} KB/s`}
              </span>
            ) : null}
          </div>

          <div className="text-[12px] leading-[17px] h-[17px] text-text-secondary truncate">
            <span>{host}</span>
            <span aria-hidden="true" className="mx-1.5 text-border-control">·</span>
            <span className="font-mono">
              {formatHeroSizeText(item.downloadedSize, item.totalSize, isError)} ({progressPercent}%)
            </span>
          </div>

          {/* Multi-Segment Progress Strip (1 to 32 responsive full-width pills) */}
          <div
            role="progressbar"
            aria-label={`Download progress for ${item.fileName}`}
            aria-valuenow={progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            className={`flex items-center ${laneGapClass} w-full min-w-0 h-2`}
          >
            {segments.map((seg) => {
              const fillColor = isError
                ? 'bg-status-danger'
                : isPaused
                ? 'bg-status-warning'
                : isCompleted || seg.percent >= 100
                ? 'bg-status-success'
                : 'bg-accent-primary';
              return (
                <div
                  key={seg.index}
                  title={`Connection #${seg.index + 1}: ${seg.percent}%`}
                  className="flex-1 min-w-[3px] h-2 rounded-full bg-track overflow-hidden"
                >
                  <div
                    className={`h-full rounded-full transition-[width] duration-150 ease-out motion-reduce:transition-none ${fillColor}`}
                    style={{ width: `${seg.percent}%` }}
                  />
                </div>
              );
            })}
          </div>

          {/* Contextual Meta Row */}
          <div className="flex items-center gap-2 text-[12px] leading-[16px] h-4 min-w-0 truncate">
            {isError ? (
              <>
                <span className="font-mono text-ink-danger-bright truncate">
                  {item.status === 'cancelled'
                    ? 'Transfer Cancelled'
                    : item.errorMessage || 'Download Failed'}
                </span>
                {onRefreshLink && (
                  <>
                    <span aria-hidden="true" className="text-border-control">·</span>
                    <button
                      type="button"
                      onClick={() => onRefreshLink(item)}
                      className="text-ink-warning-bright hover:underline font-medium shrink-0"
                    >
                      Refresh Link Available
                    </button>
                  </>
                )}
              </>
            ) : isCompleted ? (
              <>
                <span className="font-mono text-text-muted">Completed</span>
                <span aria-hidden="true" className="text-border-control">·</span>
                <span className="text-text-muted truncate">Saved to {item.destinationPath}</span>
              </>
            ) : (
              <>
                <span className="font-mono text-text-muted">
                  {isPaused ? `Paused at ${progressPercent}%` : `ETA: ${item.eta || '--:--'}`}
                </span>
                <span aria-hidden="true" className="text-border-control">·</span>
                <span
                  className={
                    item.supportsRange === false
                      ? 'text-ink-warning-bright'
                      : 'text-ink-success-bright'
                  }
                >
                  {item.supportsRange === false ? 'Single Stream' : 'Resume Supported'}
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Vertical Hairline Divider */}
      <div className="w-px h-14 bg-border-divider mx-[18px] shrink-0" />

      {/* Right: Speed + Status Badge + Streamlined 28x28 Action Buttons */}
      <div className="flex items-center gap-[18px] shrink-0">
        <div
          className={`flex flex-col items-center gap-1.5 ${
            isDownloading ? 'min-w-[88px]' : ''
          }`}
        >
          <span
            className={`font-mono tabular-nums text-[16px] font-semibold leading-tight ${speedTextColor}`}
          >
            {speedDisplay}
          </span>
          <StatusBadge status={item.status} />
        </div>

        <div className="flex items-center gap-3 relative">
          <Button
            variant="icon"
            size="md"
            onClick={handlePrimaryAction}
            title={primaryActionLabel}
            aria-label={primaryActionLabel}
          >
            {isCompleted ? (
              <FolderOpen size={13} strokeWidth={1.75} aria-hidden="true" />
            ) : isError ? (
              <RefreshCw size={13} strokeWidth={1.75} aria-hidden="true" />
            ) : isDownloading ? (
              <Pause size={13} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Play size={13} strokeWidth={1.75} aria-hidden="true" />
            )}
          </Button>

          <Button
            ref={triggerRef}
            variant="icon"
            size="md"
            aria-label="More download actions"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <MoreHorizontal size={13} strokeWidth={1.75} aria-hidden="true" />
          </Button>

          {typeof document !== 'undefined' &&
            createPortal(
              <AnimatePresence>
                {menuOpen && (
                  <motion.div
                    ref={menuRef}
                    role="menu"
                    aria-label="Active download actions"
                    variants={POPOVER_VARIANTS}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                    transition={resolveMotionTransition(springSnappy)}
                    style={{
                      position: 'fixed',
                      left: menuPos.left,
                      top: menuPos.top,
                      width: 224,
                      transformOrigin: menuPos.placement === 'top' ? 'bottom right' : 'top right',
                    }}
                    className="rheow-popover-glass rounded-[10px] p-1.5 select-none flex flex-col gap-0.5 z-50"
                  >
                    {onRefreshLink && !isCompleted && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          onRefreshLink(item);
                        }}
                        className="w-full h-[30px] px-2.5 rounded-[6px] text-[12px] leading-none font-normal text-accent-text hover:bg-bg-hover focus-visible:bg-bg-hover flex items-center gap-2.5 transition-colors duration-100 text-left"
                      >
                        <RefreshCw size={13} strokeWidth={1.75} className="text-accent-text shrink-0" aria-hidden="true" />
                        <span>Refresh Download Link…</span>
                      </button>
                    )}

                    {!isCompleted && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          onLimitSpeedClick(item);
                        }}
                        className={itemCls}
                      >
                        <Gauge size={13} strokeWidth={1.75} className="text-text-primary shrink-0" aria-hidden="true" />
                        <span>Limit Speed…</span>
                      </button>
                    )}

                    {hasTransferGroup && <div role="separator" className={dividerCls} />}

                    {isCompleted && onOpenFile && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          onOpenFile(item.destinationPath);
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
                        setMenuOpen(false);
                        onOpenFolder(item.destinationPath);
                      }}
                      className={itemCls}
                    >
                      <FolderOpen size={13} strokeWidth={1.75} className="text-text-primary shrink-0" aria-hidden="true" />
                      <span>Open Containing Folder</span>
                    </button>

                    {onCheckResumeSupport && !isCompleted && (
                      <button
                        type="button"
                        role="menuitem"
                        disabled={isCheckingResume}
                        onClick={async () => {
                          setIsCheckingResume(true);
                          try {
                            await onCheckResumeSupport(item.id);
                          } finally {
                            setIsCheckingResume(false);
                            setMenuOpen(false);
                          }
                        }}
                        className={`${itemCls} disabled:opacity-50`}
                      >
                        <CheckCircle2 size={13} strokeWidth={1.75} className="text-text-primary shrink-0" aria-hidden="true" />
                        <span>{isCheckingResume ? 'Checking Resume…' : 'Check Resume Support'}</span>
                      </button>
                    )}

                    {onViewDetails && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          onViewDetails(item);
                        }}
                        className={itemCls}
                      >
                        <Info size={13} strokeWidth={1.75} className="text-text-primary shrink-0" aria-hidden="true" />
                        <span>Properties &amp; Segments</span>
                      </button>
                    )}

                    {onClose && (
                      <>
                        <div role="separator" className={dividerCls} />
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuOpen(false);
                            onClose();
                          }}
                          className={itemCls}
                        >
                          <X size={13} strokeWidth={1.75} className="text-text-secondary shrink-0" aria-hidden="true" />
                          <span>Hide Inspector</span>
                        </button>
                      </>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>,
              document.body
            )}
        </div>
      </div>
    </motion.section>
  );
};
