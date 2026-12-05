import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  DownloadCloud,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import type { UpdateState, UpdaterSettings } from '../types/updater';
import { formatBytes } from '../utils/format';
import { plainReleaseNotes } from '../utils/releaseNotes';
import { Switch } from './ui/Switch';

interface UpdatesTabProps {
  state: UpdateState | null;
  onCheck: () => void;
  onDownload: () => void;
  onInstall: () => void;
  onSaveSettings: (settings: UpdaterSettings) => Promise<void>;
  onViewCurrentNotes?: () => void;
}

function formatCheckedAt(value?: string | null): string {
  if (!value) return 'Not checked yet';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString([], {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const phaseLabel = (state: UpdateState): string => {
  switch (state.phase) {
    case 'checking':
      return 'Checking for updates…';
    case 'available':
      return `Version ${state.info?.version ?? ''} is available`;
    case 'downloading':
      return `Downloading ${state.info?.version ?? 'update'}…`;
    case 'ready':
      return `Version ${state.info?.version ?? ''} is ready to install`;
    case 'needsPause':
      return 'Pause active downloads to continue';
    case 'installing':
      return 'Installing… Rheow will restart';
    case 'error':
      return 'Update failed';
    default:
      return '';
  }
};

export const UpdatesTab: React.FC<UpdatesTabProps> = ({
  state,
  onCheck,
  onDownload,
  onInstall,
  onSaveSettings,
  onViewCurrentNotes,
}) => {
  const [savingToggle, setSavingToggle] = useState(false);

  if (!state) {
    return (
      <div className="flex items-center gap-2 p-3.5 text-xs text-[#A1A1AA]">
        <Loader2 className="w-4 h-4 animate-spin text-[#60A5FA]" />
        <span>Loading update status…</span>
      </div>
    );
  }

  const busy =
    state.phase === 'checking' ||
    state.phase === 'downloading' ||
    state.phase === 'installing';
  const canCheck = !busy && state.phase !== 'ready' && state.phase !== 'needsPause';
  const hasInfo = Boolean(state.info);
  const isReady = state.phase === 'ready' || state.phase === 'needsPause';
  const phaseText = phaseLabel(state);

  const handleToggle = async (checked: boolean) => {
    setSavingToggle(true);
    try {
      await onSaveSettings({ ...state.settings, autoCheck: checked });
    } finally {
      setSavingToggle(false);
    }
  };

  return (
    <div className="divide-y divide-[#27272A]">
      {/* Version & Action Row */}
      <div className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <p className="text-xs sm:text-[13px] font-semibold text-[#F4F4F5]">
              Rheow v{state.currentVersion}
            </p>
            {phaseText && <span className="text-[11px] text-[#A1A1AA]">• {phaseText}</span>}
          </div>
          <p className="text-[11px] text-[#71717A] mt-0.5">
            Last checked: {formatCheckedAt(state.settings.lastCheckAt)}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onViewCurrentNotes && (
            <button
              type="button"
              onClick={onViewCurrentNotes}
              className="h-8 px-3 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#27272A] text-xs font-medium text-[#F4F4F5] active:scale-95 transition-all cursor-pointer"
            >
              View Release Notes
            </button>
          )}

          {state.phase === 'available' && (
            <button
              type="button"
              onClick={onDownload}
              className="h-8 px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
            >
              <DownloadCloud className="w-3.5 h-3.5 stroke-[2.2]" />
              <span>Download</span>
            </button>
          )}

          {isReady && (
            <button
              type="button"
              onClick={onInstall}
              className="h-8 px-3 rounded-lg bg-[#10B981] hover:bg-[#059669] text-[#09090B] text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
            >
              <DownloadCloud className="w-3.5 h-3.5 stroke-[2.2]" />
              <span>Install now</span>
            </button>
          )}

          {state.phase === 'error' && hasInfo && (
            <button
              type="button"
              onClick={onDownload}
              className="h-8 px-3 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#27272A] text-[#F4F4F5] text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
            >
              <DownloadCloud className="w-3.5 h-3.5 stroke-[2.2]" />
              <span>Download again</span>
            </button>
          )}

          <button
            type="button"
            onClick={onCheck}
            disabled={!canCheck}
            className="h-8 px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed active:scale-95 transition-all cursor-pointer"
          >
            {state.phase === 'checking' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5 stroke-[2.2]" />
            )}
            <span>{state.phase === 'checking' ? 'Checking…' : 'Check for Updates'}</span>
          </button>
        </div>
      </div>

      {/* Inline Up-to-date banner */}
      {state.phase === 'upToDate' && (
        <div className="px-4 py-2.5 bg-[#10B981]/10 flex items-center justify-between gap-2 text-xs text-[#34D399]">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="truncate">
              Rheow v{state.currentVersion} is the latest version.
            </span>
          </div>
          {onViewCurrentNotes && (
            <button
              type="button"
              onClick={onViewCurrentNotes}
              className="text-xs font-semibold text-[#34D399] hover:underline shrink-0 cursor-pointer"
            >
              What&apos;s new
            </button>
          )}
        </div>
      )}

      {/* Progress Bar while downloading */}
      {state.phase === 'downloading' && state.progress && (
        <div className="px-4 py-3 space-y-2">
          <div className="h-1.5 w-full bg-[#686873] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#2563EB] rounded-full transition-[width] duration-200"
              style={{ width: `${Math.min(100, Math.max(0, state.progress.percent))}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#A1A1AA]">
            <span>
              {formatBytes(state.progress.downloaded)}
              {state.progress.total ? ` / ${formatBytes(state.progress.total)}` : ''}
            </span>
            <span className="font-semibold text-[#60A5FA]">
              {Math.round(state.progress.percent)}%
            </span>
          </div>
        </div>
      )}

      {/* Available Release Notes Preview */}
      {hasInfo && state.info && (
        <div className="px-4 py-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#F4F4F5]">
              What&apos;s new in {state.info.version}
            </p>
            {state.info.publishedAt && (
              <span className="text-[11px] text-[#71717A]">
                {new Date(state.info.publishedAt).toLocaleDateString()}
              </span>
            )}
          </div>
          <p className="text-xs text-[#A1A1AA] leading-relaxed whitespace-pre-wrap max-h-36 overflow-y-auto rheow-scrollbar">
            {plainReleaseNotes(state.info.notes) ||
              'No release notes were provided for this version.'}
          </p>
        </div>
      )}

      {/* Error */}
      {state.phase === 'error' && state.error && (
        <div className="px-4 py-3 flex items-start gap-2 bg-[#EF4444]/10 text-[#F87171] text-xs">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span className="leading-relaxed">{state.error}</span>
        </div>
      )}

      {/* Auto Check Toggle */}
      <div className="px-4 py-3 flex items-center justify-between gap-3">
        <div>
          <p className="text-xs sm:text-[13px] font-medium text-[#F4F4F5]">
            Check for updates automatically
          </p>
          <p className="text-[11px] text-[#71717A]">At startup and every 24 hours</p>
        </div>
        <Switch
          checked={state.settings.autoCheck}
          disabled={savingToggle}
          onChange={(checked) => void handleToggle(checked)}
          ariaLabel="Check for updates automatically"
        />
      </div>
    </div>
  );
};
