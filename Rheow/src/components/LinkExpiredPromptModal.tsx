import React from 'react';
import { AlertTriangle, RefreshCw, RotateCcw, X, ShieldCheck } from 'lucide-react';
import type { DownloadItem } from '../types/download';
import { formatBytes, truncateFileName } from '../utils/format';
import { ModalDialog } from './ui/ModalDialog';

export interface LinkExpiredPromptModalProps {
  isOpen: boolean;
  item: DownloadItem | null;
  errorMessage?: string;
  onRefreshClick: (item: DownloadItem) => void;
  onRetry: (id: string) => void;
  onDismiss: () => void;
}

export const LinkExpiredPromptModal: React.FC<LinkExpiredPromptModalProps> = ({
  isOpen,
  item,
  errorMessage,
  onRefreshClick,
  onRetry,
  onDismiss,
}) => {
  if (!isOpen || !item) return null;

  const progressPercent = Math.round(item.progressPercentage || 0);

  return (
    <ModalDialog isOpen={isOpen} onClose={onDismiss} titleId="link-expired-title" maxWidthClass="max-w-[460px]">
      <div className="flex items-center justify-between px-5 py-4 border-b border-[#27272A]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/30 flex items-center justify-center text-[#FBBF24] shrink-0">
            <AlertTriangle className="w-4 h-4 stroke-[2.2]" />
          </div>
          <h1 id="link-expired-title" className="text-sm font-semibold text-[#F4F4F5]">
            Link Expired or Server Rejected
          </h1>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Close expired link dialog"
          className="w-7 h-7 rounded-lg flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F24] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-5 space-y-3.5">
        <div className="bg-[#18181B] border border-[#27272A] rounded-xl p-3 space-y-2">
          <div className="text-[13px] font-semibold text-[#F4F4F5] truncate" title={item.fileName}>
            {truncateFileName(item.fileName, 40)}
          </div>
          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#A1A1AA]">
            <span>
              {formatBytes(item.downloadedSize)} / {formatBytes(item.totalSize)}
            </span>
            <span className="font-semibold text-[#60A5FA]">{progressPercent}% saved</span>
          </div>
          <div className="w-full h-1.5 bg-[#686873] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#F59E0B] rounded-full"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {errorMessage && (
          <div className="bg-[#EF4444]/10 border border-[#EF4444]/30 rounded-lg p-2.5 text-[11px] text-[#F87171] font-mono">
            {errorMessage}
          </div>
        )}

        <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#2563EB]/10 border border-[#2563EB]/30 text-[#93C5FD] text-xs">
          <ShieldCheck className="w-4 h-4 text-[#60A5FA] shrink-0" />
          <span>Refresh the download address while keeping {progressPercent}% progress.</span>
        </div>
      </div>

      <div className="px-5 py-3.5 border-t border-[#27272A] bg-[#18181B]/60 flex items-center justify-between">
        <button
          type="button"
          onClick={onDismiss}
          className="h-8 px-3.5 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#27272A] text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer"
        >
          Close
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onRetry(item.id);
              onDismiss();
            }}
            className="h-8 px-3 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#27272A] text-[#F4F4F5] text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>

          <button
            type="button"
            autoFocus
            onClick={() => {
              onRefreshClick(item);
              onDismiss();
            }}
            className="h-8 px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh Address…</span>
          </button>
        </div>
      </div>
    </ModalDialog>
  );
};
