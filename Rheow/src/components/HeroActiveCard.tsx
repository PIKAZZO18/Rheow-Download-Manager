import React, { useState, useEffect, useRef } from 'react';
import {
  Disc,
  Pause,
  Play,
  Gauge,
  Check,
  FolderOpen,
  AlertCircle,
  X,
  RotateCcw,
  RefreshCw,
} from 'lucide-react';
import type { DownloadItem } from '../types/download';
import { truncateFileName, truncateUrl, formatBytes } from '../utils/format';

interface HeroActiveCardProps {
  item?: DownloadItem;
  maxConnections?: number;
  speedLimiterMode?: 'per_download' | 'global';
  globalSpeedLimitKb?: number | null;
  onPauseToggle: (id: string) => void;
  onOpenFolder?: (path: string) => void;
  onLimitSpeedClick?: () => void;
  onOpenFolderToggle?: (id: string, checked: boolean) => void;
  onClose?: () => void;
  onRefreshLink?: (item: DownloadItem) => void;
  onCheckResumeSupport?: (id: string) => Promise<void> | void;
}

function useFluidSpeed(targetSpeed: number, isDownloading: boolean): string {
  const [animatedSpeed, setAnimatedSpeed] = useState<number>(() => (isDownloading ? targetSpeed : 0));
  const currentSpeedRef = useRef<number>(isDownloading ? targetSpeed : 0);
  const targetSpeedRef = useRef<number>(isDownloading ? targetSpeed : 0);
  const isDownloadingRef = useRef<boolean>(isDownloading);
  const rafIdRef = useRef<number | null>(null);

  targetSpeedRef.current = isDownloading ? targetSpeed : 0;
  isDownloadingRef.current = isDownloading;

  useEffect(() => {
    let lastTime = performance.now();

    const updateFrame = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      const target = targetSpeedRef.current;
      const current = currentSpeedRef.current;
      const diff = target - current;

      if (Math.abs(diff) > 50) {
        const lerpFactor = 1 - Math.exp(-9 * dt);
        currentSpeedRef.current = current + diff * lerpFactor;
      } else {
        currentSpeedRef.current = target;
      }

      setAnimatedSpeed(Math.max(0, currentSpeedRef.current));
      rafIdRef.current = requestAnimationFrame(updateFrame);
    };

    rafIdRef.current = requestAnimationFrame(updateFrame);
    return () => {
      if (rafIdRef.current !== null) cancelAnimationFrame(rafIdRef.current);
    };
  }, []);

  return formatFluidSpeed(animatedSpeed);
}

function formatFluidSpeed(bytesPerSec: number): string {
  if (bytesPerSec <= 0) return '0.00 KB/s';
  const mb = bytesPerSec / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(2)} MB/s`;
  const kb = bytesPerSec / 1024;
  if (kb >= 1) return `${kb.toFixed(2)} KB/s`;
  return `${Math.round(bytesPerSec)} B/s`;
}

function extractSegmentProgress(seg: any): number {
  if (!seg) return 0;
  if (typeof seg.progress_percentage === 'number') return seg.progress_percentage;
  if (typeof seg.progressPercentage === 'number') return seg.progressPercentage;
  if (typeof seg.percent === 'number') return seg.percent;
  return 0;
}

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
  const [isCheckingResume, setIsCheckingResume] = useState(false);
  const fluidSpeedText = useFluidSpeed(
    item?.speedBytesPerSecond ?? 0,
    item?.status === 'downloading'
  );

  if (!item) return null;

  const isDownloading = item.status === 'downloading';
  const isCompleted = item.status === 'completed';
  const isPaused = item.status === 'paused';
  const isCancelled = item.status === 'cancelled';
  const isError = item.status === 'error';
  const progressPercent = Math.round(item.progressPercentage);

  const chunkFillColor = isCompleted
    ? 'bg-[#10B981]'
    : isError || isCancelled
    ? 'bg-[#EF4444]'
    : isPaused
    ? 'bg-[#F59E0B]'
    : 'bg-[#2563EB]';

  const rawSegments = item.segments ?? [];
  const hasRealSegments = rawSegments.length > 0;
  const visualBars = Math.max(1, maxConnections);
  const connectionCount = hasRealSegments
    ? Math.min(rawSegments.length, visualBars)
    : visualBars;

  const segments: { index: number; percent: number }[] = hasRealSegments
    ? Array.from({ length: connectionCount }).map((_, lane: number) => {
        const members = rawSegments.filter((_, idx) => idx % connectionCount === lane);
        const average =
          members.reduce((sum, seg) => sum + extractSegmentProgress(seg), 0) /
          Math.max(1, members.length);

        return {
          index: lane,
          percent:
            isCompleted || progressPercent >= 100
              ? 100
              : Math.min(100, Math.max(0, Math.round(average))),
        };
      })
    : Array.from({ length: connectionCount }).map((_, idx: number) => {
        if (isCompleted || progressPercent >= 100) return { index: idx, percent: 100 };
        if (progressPercent <= 0) return { index: idx, percent: 0 };

        const threadPhase = Math.sin((idx + 1) * 2.399) * 0.7 + Math.cos((idx + 1) * 1.618) * 0.3;
        const damping = Math.sin((progressPercent / 100) * Math.PI);
        const threadDelta = threadPhase * 4.5 * damping;
        return {
          index: idx,
          percent: Math.min(100, Math.max(0, Math.round(progressPercent + threadDelta))),
        };
      });

  const limitActiveLabel =
    speedLimiterMode === 'global'
      ? `Global: ${
          globalSpeedLimitKb && globalSpeedLimitKb >= 1024 && globalSpeedLimitKb % 1024 === 0
            ? `${globalSpeedLimitKb / 1024} MB/s`
            : globalSpeedLimitKb
            ? `${globalSpeedLimitKb} KB/s`
            : 'Active'
        }`
      : item.speedLimitKb && item.speedLimitKb > 0
      ? `Limit: ${
          item.speedLimitKb >= 1024 && item.speedLimitKb % 1024 === 0
            ? `${item.speedLimitKb / 1024} MB/s`
            : `${item.speedLimitKb} KB/s`
        }`
      : 'Limit Speed';

  return (
    <div className="bg-[#141416] border border-[#27272A] rounded-[14px] p-3.5 shadow-[0_8px_24px_rgba(0,0,0,0.35)] flex flex-col justify-between gap-2.5 select-none">
      {/* Header Row */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="w-8 h-8 rounded-lg bg-[#2563EB]/15 border border-[#2563EB]/30 flex items-center justify-center text-[#60A5FA] shrink-0">
            <Disc className="w-4 h-4 stroke-[2]" />
          </div>

          <div className="flex flex-col gap-0.5 min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="text-xs sm:text-sm font-semibold text-[#F4F4F5] truncate"
                title={item.fileName}
              >
                {truncateFileName(item.fileName, 48)}
              </span>

              {isCompleted ? (
                <span className="bg-[#10B981]/15 border border-[#10B981]/30 rounded-full px-2 py-0.5 flex items-center gap-1 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#34D399]" />
                  <span className="text-[10px] font-medium text-[#34D399] whitespace-nowrap tabular-nums">
                    Completed 100%
                  </span>
                </span>
              ) : isPaused ? (
                <span className="bg-[#F59E0B]/15 border border-[#F59E0B]/30 rounded-full px-2 py-0.5 flex items-center gap-1 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#FBBF24]" />
                  <span className="text-[10px] font-medium text-[#FBBF24] whitespace-nowrap tabular-nums">
                    Paused {progressPercent}%
                  </span>
                </span>
              ) : isCancelled ? (
                <span className="bg-[#EF4444]/15 border border-[#EF4444]/30 rounded-full px-2 py-0.5 flex items-center gap-1 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#F87171]" />
                  <span className="text-[10px] font-medium text-[#F87171] whitespace-nowrap tabular-nums">
                    Cancelled {progressPercent}%
                  </span>
                </span>
              ) : isError ? (
                <span className="bg-[#EF4444]/15 border border-[#EF4444]/30 rounded-full px-2 py-0.5 flex items-center gap-1 shrink-0">
                  <AlertCircle className="w-2.5 h-2.5 text-[#F87171] stroke-[2.5]" />
                  <span className="text-[10px] font-medium text-[#F87171] whitespace-nowrap tabular-nums">
                    Failed {progressPercent}%
                  </span>
                </span>
              ) : isDownloading ? (
                <span className="bg-[#2563EB]/15 border border-[#2563EB]/30 rounded-full px-2 py-0.5 flex items-center gap-1 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#60A5FA] animate-pulse" />
                  <span className="text-[10px] font-medium text-[#60A5FA] whitespace-nowrap tabular-nums">
                    Downloading {progressPercent}%
                  </span>
                </span>
              ) : (
                <span className="bg-[#8B5CF6]/15 border border-[#8B5CF6]/30 rounded-full px-2 py-0.5 flex items-center gap-1 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#A78BFA]" />
                  <span className="text-[10px] font-medium text-[#A78BFA] whitespace-nowrap">
                    Queued
                  </span>
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 text-[11px] text-[#71717A] min-w-0">
              <span className="truncate max-w-[200px] sm:max-w-[300px]" title={item.domain}>
                {truncateUrl(item.domain, 32)}
              </span>
              <span className="text-[#3F3F46]">•</span>
              <span className="font-mono tabular-nums text-[#A1A1AA] shrink-0">
                {formatBytes(item.downloadedSize)} of {formatBytes(item.totalSize)}
              </span>
              {isDownloading && item.eta && (
                <>
                  <span className="text-[#3F3F46]">•</span>
                  <span className="font-mono tabular-nums text-[#A1A1AA] shrink-0">
                    ETA {item.eta}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <div
            className={`h-8 px-3 rounded-lg border flex items-center gap-1.5 text-xs font-medium select-none ${
              isDownloading
                ? 'bg-[#1F1F24] border-[#3F3F46] text-[#F4F4F5]'
                : 'bg-[#18181B] border-[#27272A] text-[#71717A]'
            }`}
          >
            <span className="font-mono tabular-nums">{fluidSpeedText}</span>
          </div>

          {isCompleted ? (
            <button
              type="button"
              onClick={() => onOpenFolder?.(item.destinationPath)}
              className="h-8 px-3 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#27272A] hover:border-[#3F3F46] text-xs font-medium text-[#F4F4F5] flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer whitespace-nowrap"
            >
              <FolderOpen className="w-3.5 h-3.5 stroke-[2]" />
              <span>Show in Folder</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onPauseToggle(item.id)}
                className="h-8 px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer whitespace-nowrap"
              >
                {isDownloading ? (
                  <>
                    <Pause className="w-3.5 h-3.5 stroke-[2.2]" />
                    <span>Pause</span>
                  </>
                ) : isError ? (
                  <>
                    <RotateCcw className="w-3.5 h-3.5 stroke-[2.2]" />
                    <span>Retry</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Resume</span>
                  </>
                )}
              </button>

              {isError && onRefreshLink && (
                <button
                  type="button"
                  onClick={() => onRefreshLink(item)}
                  className="h-8 px-3 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#2563EB]/40 text-[#60A5FA] text-xs font-medium flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5 stroke-[2]" />
                  <span>Refresh Address</span>
                </button>
              )}
            </>
          )}

          {!isCompleted && (
            <button
              type="button"
              onClick={onLimitSpeedClick}
              className={`h-8 px-2.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer whitespace-nowrap ${
                speedLimiterMode === 'global'
                  ? 'bg-[#2563EB]/15 border-[#2563EB]/40 text-[#60A5FA] hover:bg-[#2563EB]/25'
                  : item.speedLimitKb && item.speedLimitKb > 0
                  ? 'bg-[#F59E0B]/15 border-[#F59E0B]/40 text-[#FBBF24] hover:bg-[#F59E0B]/25'
                  : 'bg-[#1F1F24] border-[#27272A] text-[#A1A1AA] hover:text-[#F4F4F5] hover:border-[#3F3F46]'
              }`}
            >
              <Gauge className="w-3.5 h-3.5 stroke-[2]" />
              <span>{limitActiveLabel}</span>
            </button>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Close card details (Esc)"
              aria-label="Close card details"
              className="w-7 h-7 flex items-center justify-center rounded-lg text-[#71717A] hover:text-[#F4F4F5] hover:bg-[#1F1F24] active:scale-95 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5 stroke-[2.2]" />
            </button>
          )}
        </div>
      </div>

      {/* Parallel Segment Bars */}
      <div className="flex items-center gap-1 w-full h-2.5">
        {segments.map((seg, idx) => (
          <div
            key={idx}
            className="flex-1 h-full min-w-[4px] bg-[#686873] rounded-[3px] overflow-hidden"
            title={`Part ${idx + 1} of ${segments.length}: ${seg.percent}%`}
          >
            <div
              className={`h-full ${chunkFillColor} rounded-[2px] transition-all duration-300`}
              style={{ width: `${seg.percent}%` }}
            />
          </div>
        ))}
      </div>

      {/* Footer Specs */}
      <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2 text-[#71717A] min-w-0 flex-1">
          {isCheckingResume ? (
            <span className="bg-[#2563EB]/15 text-[#60A5FA] border border-[#2563EB]/30 rounded-full px-2 py-0.5 text-[10px] font-medium flex items-center gap-1.5 shrink-0">
              <RefreshCw className="w-2.5 h-2.5 animate-spin" />
              Checking resume support...
            </span>
          ) : item.supportsRange === false ? (
            <button
              type="button"
              onClick={async () => {
                if (!item.id || isCheckingResume || !onCheckResumeSupport) return;
                setIsCheckingResume(true);
                try {
                  await onCheckResumeSupport(item.id);
                } finally {
                  setTimeout(() => setIsCheckingResume(false), 350);
                }
              }}
              className="bg-[#EF4444]/15 text-[#F87171] border border-[#EF4444]/30 rounded-full px-2 py-0.5 text-[10px] font-medium flex items-center gap-1.5 shrink-0 cursor-pointer hover:bg-[#EF4444]/25 transition-colors"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#F87171]" />
              Resume: Not Supported
            </button>
          ) : (
            <button
              type="button"
              onClick={async () => {
                if (!item.id || isCheckingResume || !onCheckResumeSupport) return;
                setIsCheckingResume(true);
                try {
                  await onCheckResumeSupport(item.id);
                } finally {
                  setTimeout(() => setIsCheckingResume(false), 350);
                }
              }}
              className="bg-[#10B981]/15 text-[#34D399] border border-[#10B981]/30 rounded-full px-2 py-0.5 text-[10px] font-medium flex items-center gap-1.5 shrink-0 cursor-pointer hover:bg-[#10B981]/25 transition-colors"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#34D399]" />
              Resume: Supported
            </button>
          )}
          <span className="text-[#3F3F46]">•</span>
          <span
            className="font-mono truncate text-[#A1A1AA]"
            title={item.destinationPath}
          >
            {item.destinationPath}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onOpenFolderToggle?.(item.id, !item.openFolderOnFinish)}
          className="flex items-center gap-1.5 cursor-pointer shrink-0 text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors"
        >
          <span
            className={`w-3.5 h-3.5 rounded-[4px] flex items-center justify-center transition-colors ${
              item.openFolderOnFinish
                ? 'bg-[#2563EB] text-white'
                : 'bg-[#18181B] border border-[#3F3F46]'
            }`}
          >
            {item.openFolderOnFinish && <Check className="w-2.5 h-2.5 stroke-[2.5]" />}
          </span>
          <span className="text-[11px] select-none whitespace-nowrap">
            Open folder on finish
          </span>
        </button>
      </div>
    </div>
  );
};
