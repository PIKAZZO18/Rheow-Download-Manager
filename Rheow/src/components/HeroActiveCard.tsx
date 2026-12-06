import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Pause,
  Play,
  FolderOpen,
  RefreshCw,
  MoreHorizontal,
  Gauge,
  X,
  CheckCircle2,
} from 'lucide-react';
import type { DownloadItem } from '../types/download';
import { formatBytes, formatSpeed } from '../utils/format';
import { FileTypeBadge } from './ui/FileTypeBadge';
import { StatusBadge } from './ui/StatusBadge';
import { springDefault, springSnappy, POPOVER_VARIANTS } from '../utils/motion';

function useFluidSpeed(targetBytesPerSec: number, isActive: boolean): string {
  const [displaySpeed, setDisplaySpeed] = useState(targetBytesPerSec);
  const currentRef = useRef(targetBytesPerSec);
  const targetRef = useRef(targetBytesPerSec);

  useEffect(() => {
    targetRef.current = isActive ? targetBytesPerSec : 0;
  }, [targetBytesPerSec, isActive]);

  useEffect(() => {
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
  }, [targetBytesPerSec, isActive]);

  return formatSpeed(displaySpeed);
}

function extractHost(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

interface HeroActiveCardProps {
  item: DownloadItem | null;
  maxConnections?: number;
  speedLimiterMode?: 'global' | 'per_download';
  globalSpeedLimitKb?: number | null;
  onPauseToggle: (id: string) => void;
  onOpenFolder: (path: string) => void;
  onLimitSpeedClick: (item: DownloadItem) => void;
  onOpenFolderToggle?: (id: string, value: boolean) => void;
  onClose?: () => void;
  onRefreshLink?: (item: DownloadItem) => void;
  onCheckResumeSupport?: (id: string) => Promise<void>;
}

/**
 * `Rheow / Hero Active Card` matching FigCraft Page 11 (`11_Sec3_Header_Hero_Table.png`)
 * and `WC_01B_Hero_Synced.png`:
 * - `#18181B` surface, `#34343D` hairline border, `r=12px`, `px-[18px] py-4`
 * - 38x38 FileTypeBadge + title/subtitle/multi-segment bar/meta left
 * - `1px x 56px` `#1E1E22` vertical divider
 * - Speed (`16px SemiBold`) + `StatusBadge` + streamlined `[Primary Action]` + `[...]` buttons right
 */
export const HeroActiveCard: React.FC<HeroActiveCardProps> = ({
  item,
  maxConnections = 8,
  speedLimiterMode = 'per_download',
  globalSpeedLimitKb,
  onPauseToggle,
  onOpenFolder,
  onLimitSpeedClick,
  onOpenFolderToggle,
  onClose,
  onRefreshLink,
  onCheckResumeSupport,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [isCheckingResume, setIsCheckingResume] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const fluidSpeedText = useFluidSpeed(
    item?.speedBytesPerSecond ?? 0,
    item?.status === 'downloading'
  );

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [menuOpen]);

  if (!item) return null;

  const isDownloading = item.status === 'downloading';
  const isCompleted = item.status === 'completed';
  const isPaused = item.status === 'paused';
  const isError = item.status === 'error' || item.status === 'cancelled';
  const progressPercent = Math.round(item.progressPercentage);
  const host = extractHost(item.url);

  const segmentColor = isCompleted
    ? 'bg-[#10B981]'
    : isError
    ? 'bg-[#EF4444]'
    : isPaused
    ? 'bg-[#F59E0B]'
    : 'bg-[#3B82F6]';

  const rawSegments = item.segments ?? [];
  const hasRealSegments = rawSegments.length > 0;
  const visualBars = Math.min(8, Math.max(1, maxConnections));
  const laneCount = hasRealSegments ? Math.min(rawSegments.length, visualBars) : visualBars;

  const segments = hasRealSegments
    ? Array.from({ length: laneCount }).map((_, lane) => {
        const startIdx = Math.floor((lane * rawSegments.length) / laneCount);
        const endIdx = Math.max(
          startIdx + 1,
          Math.floor(((lane + 1) * rawSegments.length) / laneCount)
        );
        let done = 0;
        let total = 0;
        for (let i = startIdx; i < endIdx; i++) {
          const s = rawSegments[i];
          done += Math.max(0, s.currentOffset - s.startOffset);
          total += Math.max(1, s.endOffset - s.startOffset + 1);
        }
        return {
          index: lane,
          percent: isCompleted ? 100 : Math.min(100, Math.round((done / Math.max(1, total)) * 100)),
        };
      })
    : Array.from({ length: laneCount }).map((_, idx) => ({
        index: idx,
        percent: isCompleted ? 100 : progressPercent,
      }));

  const speedTextColor = isCompleted
    ? 'text-[#34D399]'
    : isError
    ? 'text-[#F87171]'
    : isPaused
    ? 'text-[#A1A1AA]'
    : 'text-[#60A5FA]';

  const speedDisplay = isError
    ? '—'
    : isPaused
    ? '0 KB/s'
    : isCompleted
    ? formatSpeed(item.speedBytesPerSecond || 0)
    : fluidSpeedText;

  const activeSpeedCapKb =
    speedLimiterMode === 'global' && globalSpeedLimitKb
      ? globalSpeedLimitKb
      : item.speedLimitKb || null;

  const handlePrimaryAction = () => {
    if (isCompleted) {
      onOpenFolder(item.destinationPath);
    } else if (isError && onRefreshLink) {
      onRefreshLink(item);
    } else {
      onPauseToggle(item.id);
    }
  };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={springDefault}
      className="rheow-card-elevated px-[18px] py-4 flex items-center justify-between gap-0 shrink-0"
    >
      {/* Left: File Type Badge + Info + Multi-Segment Progress + Meta */}
      <div className="flex items-center gap-[14px] flex-1 min-w-0">
        <FileTypeBadge category={item.category} size="hero" />

        <div className="flex flex-col gap-[5px] flex-1 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <h2
              className="text-[14px] font-semibold tracking-[-0.005em] text-[#F4F4F5] truncate"
              title={item.fileName}
            >
              {item.fileName}
            </h2>
            {activeSpeedCapKb ? (
              <span className="font-mono text-[11px] px-1.5 py-0.5 rounded-[5px] bg-[#2E1A00] border border-[#D97706]/50 text-[#FBBF24] shrink-0">
                Cap {activeSpeedCapKb >= 1024 ? `${(activeSpeedCapKb / 1024).toFixed(1)} MB/s` : `${activeSpeedCapKb} KB/s`}
              </span>
            ) : null}
          </div>

          <div className="text-[12px] text-[#A1A1AA] truncate">
            <span>{host}</span>
            <span className="mx-1.5 text-[#52525B]">·</span>
            <span className="font-mono">
              {formatBytes(item.downloadedSize)} of{' '}
              {item.totalSize > 0 ? formatBytes(item.totalSize) : 'Unknown'} ({progressPercent}%)
            </span>
          </div>

          {/* Segmented Progress Strip */}
          <div className="flex items-center gap-1 w-full max-w-[480px] h-1 mt-0.5">
            {segments.map((seg) => (
              <div
                key={seg.index}
                className="flex-1 h-1 rounded-full bg-[#686873] overflow-hidden"
              >
                <div
                  className={`h-full rounded-full transition-all duration-200 ${segmentColor}`}
                  style={{ width: `${seg.percent}%` }}
                />
              </div>
            ))}
          </div>

          {/* Contextual Meta Row */}
          <div className="flex items-center gap-2 text-[12px] leading-tight min-w-0 truncate">
            {isError ? (
              <>
                <span className="font-mono text-[#F87171] truncate">
                  {item.status === 'cancelled' ? 'Transfer Cancelled' : 'HTTP Link Expired or Failed'}
                </span>
                {onRefreshLink && (
                  <>
                    <span className="text-[#52525B]">·</span>
                    <button
                      type="button"
                      onClick={() => onRefreshLink(item)}
                      className="text-[#FBBF24] hover:underline font-medium shrink-0"
                    >
                      Refresh Link Available
                    </button>
                  </>
                )}
              </>
            ) : isCompleted ? (
              <>
                <span className="font-mono text-[#8B8B94]">Completed</span>
                <span className="text-[#52525B]">·</span>
                <span className="text-[#8B8B94] truncate">Saved to {item.destinationPath}</span>
              </>
            ) : (
              <>
                <span className="font-mono text-[#8B8B94]">
                  {isPaused ? `Paused at ${progressPercent}%` : `ETA: ${item.eta || '--:--'}`}
                </span>
                <span className="text-[#52525B]">·</span>
                <span
                  className={
                    item.supportsRange === false ? 'text-[#FBBF24]' : 'text-[#34D399]'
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
      <div className="w-px h-14 bg-[#1E1E22] mx-[18px] shrink-0" />

      {/* Right: Speed + Status Badge + Streamlined Action Buttons */}
      <div className="flex items-center gap-4 shrink-0">
        <div className="flex flex-col items-end gap-1.5 min-w-[92px]">
          <span className={`font-mono text-[16px] font-semibold leading-tight ${speedTextColor}`}>
            {speedDisplay}
          </span>
          <StatusBadge status={item.status} />
        </div>

        <div className="flex items-center gap-3 relative" ref={menuRef}>
          <button
            type="button"
            onClick={handlePrimaryAction}
            title={
              isCompleted
                ? 'Open Folder'
                : isError
                ? 'Refresh Download Link'
                : isDownloading
                ? 'Pause'
                : 'Resume'
            }
            aria-label={
              isCompleted
                ? 'Open Folder'
                : isError
                ? 'Refresh Download Link'
                : isDownloading
                ? 'Pause'
                : 'Resume'
            }
            className="w-7 h-7 rounded-[6px] bg-[#141416] border border-[#52525B] hover:border-[#71717A] hover:bg-[#1F1F24] text-[#F4F4F5] flex items-center justify-center transition-colors"
          >
            {isCompleted ? (
              <FolderOpen size={13} strokeWidth={1.8} />
            ) : isError ? (
              <RefreshCw size={13} strokeWidth={1.8} />
            ) : isDownloading ? (
              <Pause size={13} strokeWidth={1.8} />
            ) : (
              <Play size={13} strokeWidth={1.8} />
            )}
          </button>

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            title="More options"
            aria-label="More options"
            className="w-7 h-7 rounded-[6px] bg-[#141416] border border-[#52525B] hover:border-[#71717A] hover:bg-[#1F1F24] text-[#A1A1AA] hover:text-[#F4F4F5] flex items-center justify-center transition-colors"
          >
            <MoreHorizontal size={14} strokeWidth={1.8} />
          </button>

          <AnimatePresence>
            {menuOpen && (
              <motion.div
                variants={POPOVER_VARIANTS}
                initial="initial"
                animate="animate"
                exit="exit"
                transition={springSnappy}
                style={{ transformOrigin: 'top right' }}
                className="rheow-popover-glass absolute right-0 top-9 w-[224px] rounded-[12px] p-[6px] flex flex-col gap-[2px] z-40"
              >
                {onRefreshLink && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onRefreshLink(item);
                    }}
                    className="w-full h-[30px] px-2.5 rounded-[6px] text-[12px] font-normal text-[#60A5FA] hover:bg-[#27272D] flex items-center gap-2 text-left transition-colors"
                  >
                    <RefreshCw size={13} strokeWidth={1.75} className="text-[#60A5FA] shrink-0" />
                    <span>Refresh Download Link…</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onLimitSpeedClick(item);
                  }}
                  className="w-full h-[30px] px-2.5 rounded-[6px] text-[12px] font-normal text-[#F4F4F5] hover:bg-[#27272D] flex items-center gap-2 text-left transition-colors"
                >
                  <Gauge size={13} strokeWidth={1.75} className="text-[#F4F4F5] shrink-0" />
                  <span>Limit Speed…</span>
                </button>
                <div className="h-px bg-[#1E1E22] my-[3px]" />
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenFolder(item.destinationPath);
                  }}
                  className="w-full h-[30px] px-2.5 rounded-[6px] text-[12px] font-normal text-[#F4F4F5] hover:bg-[#27272D] flex items-center gap-2 text-left transition-colors"
                >
                  <FolderOpen size={13} strokeWidth={1.75} className="text-[#F4F4F5] shrink-0" />
                  <span>Open Containing Folder</span>
                </button>
                {onOpenFolderToggle && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenFolderToggle(item.id, !item.openFolderOnFinish);
                    }}
                    className="w-full h-[30px] px-2.5 rounded-[6px] text-[12px] font-normal text-[#F4F4F5] hover:bg-[#27272D] flex items-center justify-between text-left transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <CheckCircle2
                        size={13}
                        strokeWidth={1.75}
                        className={item.openFolderOnFinish ? 'text-[#10B981]' : 'text-[#F4F4F5]'}
                      />
                      <span>Open folder on finish</span>
                    </span>
                  </button>
                )}
                {onCheckResumeSupport && (
                  <button
                    type="button"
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
                    className="w-full h-[30px] px-2.5 rounded-[6px] text-[12px] font-normal text-[#F4F4F5] hover:bg-[#27272D] flex items-center gap-2 text-left transition-colors disabled:opacity-50"
                  >
                    <RefreshCw size={13} strokeWidth={1.75} className={`text-[#F4F4F5] shrink-0 ${isCheckingResume ? 'animate-spin' : ''}`} />
                    <span>{isCheckingResume ? 'Checking…' : 'Check Resume Capability'}</span>
                  </button>
                )}
                {onClose && (
                  <>
                    <div className="h-px bg-[#1E1E22] my-[3px]" />
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onClose();
                      }}
                      className="w-full h-[30px] px-2.5 rounded-[6px] text-[12px] font-normal text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#27272D] flex items-center gap-2 text-left transition-colors"
                    >
                      <X size={13} strokeWidth={1.75} className="shrink-0" />
                      <span>Hide Inspector</span>
                    </button>
                  </>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </motion.div>
  );
};
