import React from 'react';
import { AlertTriangle, DownloadCloud, Pause, X } from 'lucide-react';
import type { UpdateState } from '../types/updater';
import { ModalDialog } from './ui/ModalDialog';

interface UpdateInstallDialogProps {
  isOpen: boolean;
  state: UpdateState | null;
  onClose: () => void;
  onConfirm: () => void;
}

export const UpdateInstallDialog: React.FC<UpdateInstallDialogProps> = ({
  isOpen,
  state,
  onClose,
  onConfirm,
}) => {
  if (!isOpen || !state?.info) return null;

  const active = state.activeDownloads;
  const countLabel = `${active} active download${active === 1 ? '' : 's'}`;

  return (
    <ModalDialog isOpen={isOpen} onClose={onClose} titleId="update-install-title" maxWidthClass="max-w-[440px]">
      <div className="flex items-center justify-between px-5 py-4 border-b border-[#27272A]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/30 flex items-center justify-center text-[#FBBF24] shrink-0">
            <AlertTriangle className="w-4 h-4 stroke-[2.2]" />
          </div>
          <div>
            <h1 id="update-install-title" className="text-sm font-semibold text-[#F4F4F5]">
              Downloads are still active
            </h1>
            <p className="text-[11px] text-[#71717A]">
              Rheow {state.info.version} is ready to install
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close update dialog"
          className="w-7 h-7 rounded-lg flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F24] cursor-pointer"
        >
          <X className="w-4 h-4 stroke-[2.2]" />
        </button>
      </div>

      <div className="px-5 py-4 space-y-3">
        <p className="text-xs text-[#A1A1AA] leading-relaxed">
          {countLabel} will be paused so Windows can replace Rheow&apos;s files.
        </p>
        <div className="flex items-start gap-2.5 rounded-xl border border-[#27272A] bg-[#18181B] px-3.5 py-3">
          <Pause className="w-4 h-4 text-[#60A5FA] stroke-[2.2] shrink-0 mt-0.5" />
          <p className="text-[11px] text-[#A1A1AA] leading-relaxed">
            A database backup is created first, and paused downloads can be resumed after Rheow restarts.
          </p>
        </div>
      </div>

      <div className="px-5 py-3.5 border-t border-[#27272A] bg-[#18181B]/60 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="h-8 px-3.5 rounded-lg border border-[#27272A] bg-[#1F1F24] hover:bg-[#27272D] text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer"
        >
          Later
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="h-8 px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <DownloadCloud className="w-3.5 h-3.5 stroke-[2.2]" />
          <span>Pause All &amp; Install</span>
        </button>
      </div>
    </ModalDialog>
  );
};
