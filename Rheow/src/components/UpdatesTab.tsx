import React from 'react';
import {
  AlertCircle,
  DownloadCloud,
  FileText,
  Loader2,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import type { UpdateState, UpdaterSettings } from '../types/updater';
import { formatBytes } from '../utils/format';
import { plainReleaseNotes } from '../utils/releaseNotes';
import { Switch } from './ui/Switch';
import { RheowLogo } from './brand/RheowLogo';

interface UpdatesTabProps {
  state: UpdateState | null;
  onCheck: () => void;
  onDownload: () => void;
  onInstall: () => void;
  onSaveSettings: (settings: UpdaterSettings) => Promise<void>;
  onViewCurrentNotes?: () => void;
}

/**
 * `App Updates` section card matching FigCraft `05B` & `05C` (`Comments_05_Settings.png`).
 */
export const UpdatesTab: React.FC<UpdatesTabProps> = ({
  state,
  onCheck,
  onDownload,
  onInstall,
  onSaveSettings,
  onViewCurrentNotes,
}) => {
  const currentVersion = state?.currentVersion || '1.1.1';
  const phase = state?.phase ?? 'idle';
  const info = state?.info ?? null;
  const progress = state?.progress;
  const autoCheck = state?.settings?.autoCheck ?? true;

  const isChecking = phase === 'checking';
  const isDownloading = phase === 'downloading';
  const isReady = phase === 'ready' || phase === 'needsPause';
  const isAvailable = phase === 'available';

  const total = progress?.total ?? 0;
  const downloaded = progress?.downloaded ?? 0;
  const pct = total > 0 ? Math.min(100, Math.round((downloaded / total) * 100)) : 0;

  const noteLines = info?.notes
    ? plainReleaseNotes(info.notes)
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .slice(0, 4)
    : [];

  return (
    <div className="rheow-card divide-y divide-[#1E1E22] overflow-hidden">
      {/* Main Version / Update Status Block */}
      <div className="px-4 py-3.5 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-7 h-7 rounded-[7px] bg-[#1F1F24] border border-[#34343D] overflow-hidden flex items-center justify-center shrink-0">
              <RheowLogo variant="tile-dark" className="w-[26px] h-[26px]" />
            </span>
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-[#F4F4F5] truncate">
                {info && (isAvailable || isDownloading || isReady)
                  ? `Rheow ${currentVersion} → ${info.version}`
                  : `Rheow ${currentVersion}`}
              </div>
              <div className="text-[11.5px] text-[#8B8B94] truncate">
                {isDownloading
                  ? `Downloading signed installer (${pct}%)`
                  : isReady
                  ? 'Signed installer verified · Ready to install'
                  : isAvailable
                  ? 'New update available'
                  : phase === 'upToDate'
                  ? 'Signed Windows x64 · Up to date'
                  : 'Signed Windows x64 · Current channel'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onViewCurrentNotes && !isDownloading && !isReady && (
              <button
                type="button"
                onClick={onViewCurrentNotes}
                className="rheow-btn-ghost h-8 px-3 text-[12px] font-medium flex items-center gap-1.5"
              >
                <FileText size={12} />
                <span>View Release Notes</span>
              </button>
            )}

            {isDownloading ? (
              <span className="h-8 px-3 rounded-[8px] bg-[#172554] border border-[#3B82F6] text-[#93C5FD] font-mono text-[12px] font-medium inline-flex items-center gap-1.5">
                <Loader2 size={12} className="animate-spin" />
                <span>Downloading {pct}%</span>
              </span>
            ) : isReady ? (
              <button
                type="button"
                onClick={onInstall}
                className="rheow-btn-primary h-8 px-3.5 text-[12px] font-medium flex items-center gap-1.5"
              >
                <Sparkles size={12} />
                <span>Install Now</span>
              </button>
            ) : isAvailable ? (
              <button
                type="button"
                onClick={onDownload}
                className="rheow-btn-primary h-8 px-3.5 text-[12px] font-medium flex items-center gap-1.5"
              >
                <DownloadCloud size={12} />
                <span>Download Update</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={isChecking}
                onClick={onCheck}
                className="rheow-btn-primary h-8 px-3.5 text-[12px] font-medium flex items-center gap-1.5 disabled:opacity-60"
              >
                <RefreshCw size={12} className={isChecking ? 'animate-spin' : ''} />
                <span>{isChecking ? 'Checking...' : 'Check for Updates'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Download Progress Bar (`05B`) */}
        {isDownloading && (
          <div className="flex flex-col gap-1.5">
            <div className="w-full h-1 rounded-full bg-[#242429] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#3B82F6] transition-all duration-200"
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="flex items-center justify-between font-mono text-[11px] text-[#8B8B94]">
              <span>
                {formatBytes(downloaded)}
                {total > 0 ? ` / ${formatBytes(total)}` : ''}
              </span>
              <span>{pct}%</span>
            </div>
          </div>
        )}

        {/* Inline What's New preview when update info exists (`05B`) */}
        {info && noteLines.length > 0 && (isAvailable || isDownloading || isReady) && (
          <div className="rounded-[8px] bg-[#141416] border border-[#242429] px-3 py-2.5 flex flex-col gap-1">
            <div className="flex items-center justify-between text-[11.5px] font-medium text-[#F4F4F5] mb-0.5">
              <span>What&apos;s new in {info.version}</span>
              {info.publishedAt && (
                <span className="font-mono text-[11px] text-[#8B8B94]">
                  {info.publishedAt.slice(0, 10)}
                </span>
              )}
            </div>
            {noteLines.map((line, i) => (
              <p key={i} className="text-[12px] text-[#A1A1AA] leading-snug">
                {line.startsWith('•') || line.startsWith('-') ? line : `• ${line}`}
              </p>
            ))}
          </div>
        )}

        {phase === 'error' && state?.error && (
          <div className="flex items-center gap-2 text-[12px] text-[#F87171]">
            <AlertCircle size={13} className="shrink-0" />
            <span className="truncate">{state.error}</span>
          </div>
        )}
      </div>

      {/* Auto-check toggle row */}
      <div className="px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <DownloadCloud size={14} className="text-[#8B8B94] shrink-0" />
          <span className="text-[13px] font-medium text-[#F4F4F5]">
            Check for updates automatically
          </span>
        </div>
        <Switch
          checked={autoCheck}
          onChange={(checked) => {
            if (!state) return;
            void onSaveSettings({ ...state.settings, autoCheck: checked });
          }}
          ariaLabel="Check for updates automatically"
        />
      </div>
    </div>
  );
};
