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
 * Update Banner matching FigCraft `01B` (`WC_01B_Hero_Synced.png`) & `01F` (`M01_Downloads_Extra.png`).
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
      className="shrink-0 rounded-[12px] bg-[#172554]/65 border border-[#3B82F6]/60 px-4 py-3 flex items-center gap-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
    >
      <div className="w-8 h-8 rounded-[8px] bg-[#1E3A8A]/80 border border-[#3B82F6]/50 flex items-center justify-center text-[#60A5FA] shrink-0">
        <DownloadCloud size={15} strokeWidth={1.8} />
      </div>

      <div className="flex-1 min-w-0">
        {isReady ? (
          <div className="flex flex-col gap-0.5">
            <p className="text-[13px] font-semibold text-[#F4F4F5] truncate">
              Rheow {info.version} is ready to install
            </p>
            <p className="text-[12px] text-[#93C5FD]/85 truncate">
              Signed installer verified · Restart takes ~4s
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] font-medium text-[#F4F4F5] truncate">
                Downloading Rheow {info.version}...
              </p>
              <span className="font-mono text-[11.5px] text-[#93C5FD] shrink-0">
                {total > 0 ? `${formatBytes(downloaded)} / ${formatBytes(total)} · ${pct}%` : `${formatBytes(downloaded)}`}
              </span>
            </div>
            <div className="w-full h-1 rounded-full bg-[#1E3A8A] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#3B82F6] transition-all duration-200"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {isReady && (
        <button
          type="button"
          onClick={onInstall}
          className="rheow-btn-primary h-8 px-3.5 text-[12px] font-medium flex items-center gap-1.5 shrink-0"
        >
          <Sparkles size={13} />
          <span>Install Now</span>
        </button>
      )}

      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss update banner"
        className="w-7 h-7 rounded-[6px] flex items-center justify-center text-[#93C5FD]/80 hover:text-white hover:bg-[#1E3A8A]/70 transition-colors shrink-0"
      >
        <X size={14} />
      </button>
    </div>
  );
};
