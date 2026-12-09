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
import { RheowLogo } from './brand/RheowLogo';
import { Button } from './ui/Button';
import { StatusBadge } from './ui/StatusBadge';
import { Switch } from './ui/Switch';

export interface UpdatesTabProps {
  state: UpdateState | null;
  onCheck: () => void;
  onDownload: () => void;
  onInstall: () => void;
  onSaveSettings: (settings: UpdaterSettings) => Promise<void>;
  onViewCurrentNotes?: () => void;
  /** Optional speed/ETA hint shown on right side of downloading progress row (`05B`). */
  downloadSpeedHint?: string;
}

const KB = 1024;
const MB = 1024 * 1024;

function formatUpdateProgressPair(downloaded: number, total: number): string {
  if (total <= 0) return formatBytes(downloaded);
  if (total >= MB && downloaded >= MB) {
    return `${(downloaded / MB).toFixed(1)} / ${(total / MB).toFixed(1)} MB`;
  }
  if (total >= KB && total < MB && downloaded >= KB) {
    return `${(downloaded / KB).toFixed(1)} / ${(total / KB).toFixed(1)} KB`;
  }
  return `${formatBytes(downloaded)} / ${formatBytes(total)}`;
}

/**
 * `App Updates` section card matching FigCraft `05B` (`40421`) & `05C` (`40655`):
 * - 28×28 r=8px Brand Logo squircle
 * - Blue downloading status copy + `Downloading N%` badge (no dot) + 5px progress track
 * - Direct divider row for `What's new in X` (formatted via `plainReleaseNotes`)
 * - 26×26 r=7px recessed icon tile on `Check for updates automatically`
 * - Zero auto-save footer text (`AGENTS.md §6`)
 */
export const UpdatesTab: React.FC<UpdatesTabProps> = ({
  state,
  onCheck,
  onDownload,
  onInstall,
  onSaveSettings,
  onViewCurrentNotes,
  downloadSpeedHint,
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
  const pct =
    progress?.percent !== undefined && progress.percent > 0
      ? Math.min(100, Math.round(progress.percent))
      : total > 0
        ? Math.min(100, Math.round((downloaded / total) * 100))
        : 0;

  const noteLines = info?.notes
    ? plainReleaseNotes(info.notes)
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .slice(0, 4)
    : [];

  return (
    <div className="rheow-card divide-y divide-border-divider overflow-hidden">
      {/* Main Version / Update Status Row */}
      <div
        className={`${isDownloading ? 'min-h-[100px]' : 'min-h-[59px]'} px-4 py-[11px] flex flex-col justify-center gap-2.5`}
      >
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-7 h-7 rounded-md bg-bg-popover border border-border-hover overflow-hidden flex items-center justify-center shrink-0">
              <RheowLogo variant="tile-dark" className="w-7 h-7" />
            </span>
            <div className="min-w-0">
              <div className="text-[13px] font-medium text-text-primary truncate leading-snug">
                {info && (isAvailable || isDownloading || isReady)
                  ? `Rheow ${currentVersion} → ${info.version}`
                  : `Rheow ${currentVersion}`}
              </div>
              <div
                className={`text-[12px] truncate leading-snug ${
                  isDownloading ? 'text-accent-text' : 'text-text-muted'
                }`}
              >
                {isDownloading
                  ? `Downloading signed installer (${pct}%)`
                  : isReady
                    ? 'Signed installer verified · Ready to install'
                    : isAvailable
                      ? 'New update available'
                      : phase === 'upToDate' && state?.manual
                        ? 'Signed Windows x64 · Up to date'
                        : 'Signed Windows x64 · Current channel'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {onViewCurrentNotes && !isDownloading && !isReady && (
              <Button
                variant="ghost"
                size="md"
                onClick={onViewCurrentNotes}
                leftIcon={<FileText size={13} aria-hidden="true" />}
              >
                View Release Notes
              </Button>
            )}

            {isDownloading ? (
              <StatusBadge status="downloading" label={`Downloading ${pct}%`} />
            ) : isReady ? (
              <Button
                variant="primary"
                size="md"
                onClick={onInstall}
                leftIcon={<Sparkles size={13} aria-hidden="true" />}
              >
                Install Now
              </Button>
            ) : isAvailable ? (
              <Button
                variant="primary"
                size="md"
                onClick={onDownload}
                leftIcon={<DownloadCloud size={13} aria-hidden="true" />}
              >
                Download Update
              </Button>
            ) : (
              <Button
                variant="primary"
                size="md"
                disabled={isChecking}
                onClick={onCheck}
                leftIcon={
                  <RefreshCw
                    size={13}
                    className={isChecking ? 'animate-spin' : ''}
                    aria-hidden="true"
                  />
                }
              >
                {isChecking ? 'Checking…' : 'Check for Updates'}
              </Button>
            )}
          </div>
        </div>

        {/* Download Progress Bar (`05B`) */}
        {isDownloading && (
          <div className="flex flex-col gap-2">
            <div className="w-full h-[5px] rounded-full bg-track overflow-hidden">
              <div
                className="h-full rounded-full bg-accent-primary transition-all duration-200"
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="flex items-center justify-between font-mono text-[12px]">
              <span className="text-text-secondary">
                {formatUpdateProgressPair(downloaded, total)}
              </span>
              <span className="text-text-muted">{downloadSpeedHint ?? `${pct}%`}</span>
            </div>
          </div>
        )}

        {phase === 'error' && state?.error && (
          <div className="flex items-center gap-2 text-[12px] text-ink-danger-bright" role="alert">
            <AlertCircle size={13} className="shrink-0" aria-hidden="true" />
            <span className="truncate">{state.error}</span>
          </div>
        )}
      </div>

      {/* Direct Divider Row: What's New (`05B`) */}
      {info && noteLines.length > 0 && (isAvailable || isDownloading || isReady) && (
        <div className="min-h-[103px] px-4 py-[10px] flex flex-col justify-center gap-[5px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-text-primary">
              What&rsquo;s new in {info.version}
            </span>
            {info.publishedAt && (
              <span className="text-[11px] font-medium text-text-muted">
                Released {info.publishedAt.slice(0, 10)}
              </span>
            )}
          </div>
          {noteLines.map((line, idx) => (
            <p key={idx} className="text-[12px] font-normal text-text-secondary leading-snug">
              {line.startsWith('•') || line.startsWith('-') ? line : `• ${line}`}
            </p>
          ))}
        </div>
      )}

      {/* Auto-check toggle row (`05B` / `05C`) */}
      <div className="min-h-[46px] px-4 py-[10px] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="w-[26px] h-[26px] rounded-chip bg-bg-canvas border border-border-default flex items-center justify-center shrink-0">
            <DownloadCloud size={13} strokeWidth={1.8} className="text-accent-text" aria-hidden="true" />
          </span>
          <span className="text-[13px] font-normal text-text-primary">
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
