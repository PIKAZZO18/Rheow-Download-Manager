import React from 'react';
import { DownloadCloud, X, CheckCircle2 } from 'lucide-react';
import type { UpdateState } from '../types/updater';
import { formatBytes } from '../utils/format';

interface UpdateBannerProps {
  state: UpdateState;
  onInstall: () => void;
  onDismiss: () => void;
}

export const UpdateBanner: React.FC<UpdateBannerProps> = ({ state, onInstall, onDismiss }) => {
  const { phase, info, progress } = state;
  if (!info) return null;

  const isDownloading = phase === 'downloading';
  const isReady = phase === 'ready' || phase === 'needsPause';

  if (!isDownloading && !isReady) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="shrink-0 flex items-start sm:items-center gap-3 px-3.5 py-2.5 bg-[#172554]/45 border border-[#2563EB]/40 rounded-xl"
    >
      <div className="w-8 h-8 rounded-lg bg-[#2563EB]/20 border border-[#2563EB]/35 flex items-center justify-center text-[#60A5FA] shrink-0">
        {isReady ? (
          <CheckCircle2 className="w-4 h-4 stroke-[2.2]" />
        ) : (
          <DownloadCloud className="w-4 h-4 stroke-[2.2]" />
        )}
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <p className="text-xs font-semibold text-[#F4F4F5] truncate">
            {isReady ? `Rheow ${info.version} is ready to install` : `Downloading Rheow ${info.version}`}
          </p>
          {isDownloading && (
            <span className="text-[11px] font-mono tabular-nums text-[#60A5FA] shrink-0">
              {Math.round(progress?.percent ?? 0)}%
            </span>
          )}
        </div>

        {isDownloading ? (
          <div className="mt-1.5 space-y-1">
            <div className="h-1.5 w-full bg-[#686873] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#2563EB] rounded-full transition-[width] duration-200"
                style={{ width: `${Math.min(100, Math.max(0, progress?.percent ?? 0))}%` }}
              />
            </div>
            <p className="text-[10px] text-[#A1A1AA] font-mono tabular-nums">
              {formatBytes(progress?.downloaded ?? 0)}
              {progress?.total ? ` / ${formatBytes(progress.total)}` : ''}
            </p>
          </div>
        ) : (
          <p className="text-[11px] text-[#A1A1AA] truncate">
            Rheow will restart after the installer finishes.
          </p>
        )}
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {isReady && (
          <button
            type="button"
            onClick={onInstall}
            className="h-7 px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
          >
            Install now
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          className="w-7 h-7 rounded-lg flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F24] cursor-pointer"
          aria-label="Dismiss update banner"
          title="Dismiss"
        >
          <X className="w-3.5 h-3.5 stroke-[2.2]" />
        </button>
      </div>
    </div>
  );
};
