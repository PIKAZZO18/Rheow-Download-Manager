import React from 'react';
import { DownloadCloud, X, Sparkles } from 'lucide-react';
import type { UpdateState } from '../types/updater';
import { formatBytes } from '../utils/format';
import { Button } from './ui/Button';

export interface UpdateBannerProps {
  state: UpdateState;
  onInstall: () => void;
  onDismiss: () => void;
}

/**
 * Update Banner matching FigCraft `25961` (`01B` Ready, 932×58) & `35083` (`01F` Downloading, 932×50):
 * - `bg-surface-info-subtle border-border-info-subtle rounded-lg px-[14px] py-[10px]`
 * - `28×28 bg-surface-info-deep border-accent-primary rounded-chip` icon tile
 */
export const UpdateBanner: React.FC<UpdateBannerProps> = ({ state, onInstall, onDismiss }) => {
  const { phase, info, progress } = state;
  if (!info) return null;

  const isDownloading = phase === 'downloading';
  const isReady = phase === 'ready' || phase === 'needsPause';
  if (!isDownloading && !isReady) return null;

  const total = progress?.total ?? 0;
  const downloaded = progress?.downloaded ?? 0;
  const pct =
    progress?.percent !== undefined && progress.percent > 0
      ? Math.min(100, Math.round(progress.percent))
      : total > 0
      ? Math.min(100, Math.round((downloaded / total) * 100))
      : 0;

  return (
    <div
      role="status"
      aria-live="polite"
      className="shrink-0 rounded-lg bg-surface-info-subtle border border-border-info-subtle px-[14px] py-[10px] flex items-center justify-between gap-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] select-none"
    >
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <div
          aria-hidden="true"
          className="w-7 h-7 rounded-chip bg-surface-info-deep border border-accent-primary flex items-center justify-center text-accent-text shrink-0"
        >
          <DownloadCloud size={14} strokeWidth={1.8} />
        </div>

        <div className="flex-1 min-w-0">
          {isReady ? (
            <div className="flex flex-col gap-0.5">
              <p className="text-[13px] font-medium text-text-primary truncate leading-snug">
                Rheow {info.version} is ready to install
              </p>
              <p className="text-[12px] text-text-secondary truncate leading-snug">
                Signed installer verified · Restart takes ~4s
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-[5px]">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13px] font-medium text-text-primary truncate leading-snug">
                  Downloading Rheow {info.version}…
                </p>
                <span className="font-mono text-[12px] text-accent-text shrink-0">
                  {total > 0
                    ? `${formatBytes(downloaded)} / ${formatBytes(total)} · ${pct}%`
                    : formatBytes(downloaded)}
                </span>
              </div>
              <div className="w-full h-1 rounded-full bg-track-info overflow-hidden">
                <div
                  className="h-full rounded-full bg-accent-text transition-all duration-200"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {isReady && (
          <Button
            variant="primary"
            size="sm"
            onClick={onInstall}
            leftIcon={<Sparkles size={13} strokeWidth={1.8} aria-hidden="true" />}
            className="pl-[11px] pr-[13px]"
          >
            Install Now
          </Button>
        )}

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss update banner"
          className="w-7 h-7 rounded-sm flex items-center justify-center text-text-secondary hover:text-white hover:bg-surface-info-deep/70 transition-colors shrink-0"
        >
          <X size={13} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
