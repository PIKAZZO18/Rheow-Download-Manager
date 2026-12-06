import React from 'react';
import {
  AlertCircle,
  DownloadCloud,
  FileText,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import type { UpdateState, UpdaterSettings } from '../types/updater';
import { formatBytes } from '../utils/format';
import { plainReleaseNotes } from '../utils/releaseNotes';
import { Switch } from './ui/Switch';
import { StatusBadge } from './ui/StatusBadge';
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
 * `App Updates` section card matching FigCraft `05B` (`40528`) & `05C` (`40762`):
 * - 28×28 r=8px Brand Logo squircle
 * - Direct divider row for `What's new in X` (no nested card)
 * - 26×26 r=7px recessed icon tile on `Check for updates automatically`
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
      {/* Main Version / Update Status Row */}
      <div className="px-4 py-[11px] flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-7 h-7 rounded-[8px] bg-[#1F1F24] border border-[#34343D] overflow-hidden flex items-center justify-center shrink-0">
              <RheowLogo variant="tile-dark" className="w-7 h-7" />
            </span>
            <div className="min-w-0">
              <div className="text-[13px] font-medium text-[#F4F4F5] truncate leading-snug">
                {info && (isAvailable || isDownloading || isReady)
                  ? `Rheow ${currentVersion} → ${info.version}`
                  : `Rheow ${currentVersion}`}
              </div>
              <div className="text-[12px] text-[#8B8B94] truncate leading-snug">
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

          <div className="flex items-center gap-3 shrink-0">
            {onViewCurrentNotes && !isDownloading && !isReady && (
              <button
                type="button"
                onClick={onViewCurrentNotes}
                className="rheow-btn-ghost h-8 pl-[11px] pr-[13px] text-[12px] font-medium flex items-center gap-1.5"
              >
                <FileText size={13} />
                <span>View Release Notes</span>
              </button>
            )}

            {isDownloading ? (
              <StatusBadge status="downloading" label={`Downloading ${pct}%`} showDot />
            ) : isReady ? (
              <button
                type="button"
                onClick={onInstall}
                className="rheow-btn-primary h-8 pl-[11px] pr-[13px] text-[12px] font-medium flex items-center gap-1.5"
              >
                <Sparkles size={13} />
                <span>Install Now</span>
              </button>
            ) : isAvailable ? (
              <button
                type="button"
                onClick={onDownload}
                className="rheow-btn-primary h-8 pl-[11px] pr-[13px] text-[12px] font-medium flex items-center gap-1.5"
              >
                <DownloadCloud size={13} />
                <span>Download Update</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={isChecking}
                onClick={onCheck}
                className="rheow-btn-primary h-8 pl-[11px] pr-[13px] text-[12px] font-medium flex items-center gap-1.5 disabled:opacity-60"
              >
                <RefreshCw size={13} className={isChecking ? 'animate-spin' : ''} />
                <span>{isChecking ? 'Checking…' : 'Check for Updates'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Download Progress Bar (`05B` node 40528) */}
        {isDownloading && (
          <div className="flex flex-col gap-2">
            <div className="w-full h-[5px] rounded-full bg-[#686873] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#3B82F6] transition-all duration-200"
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="flex items-center justify-between font-mono text-[12px]">
              <span className="text-[#A1A1AA]">
                {formatBytes(downloaded)}
                {total > 0 ? ` / ${formatBytes(total)}` : ''}
              </span>
              <span className="text-[#8B8B94]">{pct}%</span>
            </div>
          </div>
        )}

        {phase === 'error' && state?.error && (
          <div className="flex items-center gap-2 text-[12px] text-[#F87171]">
            <AlertCircle size={13} className="shrink-0" />
            <span className="truncate">{state.error}</span>
          </div>
        )}
      </div>

      {/* Direct Divider Row: What's New (`05B` node 40528) */}
      {info && noteLines.length > 0 && (isAvailable || isDownloading || isReady) && (
        <div className="px-4 py-[10px] flex flex-col gap-[5px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-[#F4F4F5]">
              What&rsquo;s new in {info.version}
            </span>
            {info.publishedAt && (
              <span className="text-[11px] font-medium text-[#8B8B94]">
                Released {info.publishedAt.slice(0, 10)}
              </span>
            )}
          </div>
          {noteLines.map((line, i) => (
            <p key={i} className="text-[12px] font-normal text-[#A1A1AA] leading-snug">
              {line.startsWith('•') || line.startsWith('-') ? line : `• ${line}`}
            </p>
          ))}
        </div>
      )}

      {/* Auto-check toggle row (`40528` / `40762`) */}
      <div className="px-4 py-[10px] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="w-[26px] h-[26px] rounded-[7px] bg-[#141416] border border-[#242429] flex items-center justify-center shrink-0">
            <DownloadCloud size={13} strokeWidth={1.8} className="text-[#60A5FA]" />
          </span>
          <span className="text-[13px] font-normal text-[#F4F4F5]">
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
