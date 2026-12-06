import React from 'react';
import { DownloadCloud, X, Sparkles } from 'lucide-react';
import type { UpdateState } from '../types/updater';
import { formatBytes } from '../utils/format';

interface UpdateBannerProps {
  state: UpdateState;
  onInstall: () => void;
  onDismiss: () => void;
}

/**
 * Update Banner matching FigCraft `25961` (`UpdateBanner`) & `35083` (`UpdateBannerDownloading`):
 * - `bg-[#172554] border-[#2563EB] rounded-[12px] px-[14px] py-[10px]`
 * - `28×28 bg-[#1E3A8A] border-[#3B82F6] rounded-[7px]` icon tile
 */
export const UpdateBanner: React.FC<UpdateBannerProps> = ({ state, onInstall, onDismiss }) => {
  const { phase, info, progress } = state;
  if (!info) return null;

  const isDownloading = phase === 'downloading';
  const isReady = phase === 'ready' || phase === 'needsPause';
  if (!isDownloading && !isReady) return null;

  const total = progress?.total ?? 0;
  const downloaded = progress?.downloaded ?? 0;
  const pct = total > 0 ? Math.min(100, Math.round((downloaded / total) * 100)) : 0;

  return (
    <div
      role="status"
      aria-live="polite"
      className="shrink-0 rounded-[12px] bg-[#172554] border border-[#2563EB] px-[14px] py-[10px] flex items-center justify-between gap-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
    >
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <div className="w-7 h-7 rounded-[7px] bg-[#1E3A8A] border border-[#3B82F6] flex items-center justify-center text-[#60A5FA] shrink-0">
          <DownloadCloud size={14} strokeWidth={1.8} />
        </div>

        <div className="flex-1 min-w-0">
          {isReady ? (
            <div className="flex flex-col gap-0.5">
              <p className="text-[13px] font-medium text-[#F4F4F5] truncate leading-snug">
                Rheow {info.version} is ready to install
              </p>
              <p className="text-[12px] text-[#A1A1AA] truncate leading-snug">
                Signed installer verified · Restart takes ~4s
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-[5px]">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13px] font-medium text-[#F4F4F5] truncate leading-snug">
                  Downloading Rheow {info.version}…
                </p>
                <span className="font-mono text-[12px] text-[#60A5FA] shrink-0">
                  {total > 0
                    ? `${formatBytes(downloaded)} / ${formatBytes(total)} · ${pct}%`
                    : formatBytes(downloaded)}
                </span>
              </div>
              <div className="w-full h-1 rounded-full bg-[#7B8498] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#60A5FA] transition-all duration-200"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {isReady && (
          <button
            type="button"
            onClick={onInstall}
            className="rheow-btn-primary h-[28px] pl-[11px] pr-[13px] text-[12px] font-medium flex items-center gap-1.5 shrink-0"
          >
            <Sparkles size={13} strokeWidth={1.8} />
            <span>Install Now</span>
          </button>
        )}

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss update banner"
          className="w-7 h-7 rounded-[6px] flex items-center justify-center text-[#A1A1AA] hover:text-white hover:bg-[#1E3A8A]/70 transition-colors shrink-0"
        >
          <X size={13} />
        </button>
      </div>
    </div>
  );
};
