import React from 'react';
import { AlertTriangle, Sparkles, Pause, X } from 'lucide-react';
import type { UpdateState } from '../types/updater';
import { plainReleaseNotes } from '../utils/releaseNotes';
import { ModalDialog } from './ui/ModalDialog';

interface UpdateInstallDialogProps {
  isOpen: boolean;
  state: UpdateState | null;
  onClose: () => void;
  onConfirm: () => void;
}

/**
 * `UpdateInstallDialog` matching FigCraft `06J` (`R06B_Modals_Alert_Update.png`).
 */
export const UpdateInstallDialog: React.FC<UpdateInstallDialogProps> = ({
  isOpen,
  state,
  onClose,
  onConfirm,
}) => {
  if (!isOpen || !state?.info) return null;

  const active = state.activeDownloads;
  const noteLines = plainReleaseNotes(state.info.notes)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 4);

  return (
    <ModalDialog isOpen={isOpen} onClose={onClose} titleId="update-install-title" maxWidthClass="w-[460px]">
      <div className="h-[52px] px-5 border-b border-[#242429] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="w-6 h-6 rounded-[6px] bg-[#00185F] border border-[#3B82F6]/60 flex items-center justify-center text-[#60A5FA]">
            <Sparkles size={13} strokeWidth={1.8} />
          </span>
          <h1 id="update-install-title" className="text-[13.5px] font-semibold text-[#F4F4F5]">
            Install Rheow {state.info.version}
          </h1>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="w-7 h-7 rounded-[6px] flex items-center justify-center text-[#8B8B94] hover:text-[#F4F4F5] hover:bg-[#27272D]"
        >
          <X size={14} />
        </button>
      </div>

      <div className="p-5 flex flex-col gap-3.5">
        {active > 0 && (
          <div className="rounded-[8px] bg-[#2E1A00]/65 border border-[#D97706]/65 px-3.5 py-2.5 flex items-start gap-2.5 text-[12px] text-[#FBBF24]">
            <AlertTriangle size={14} className="shrink-0 mt-0.5" />
            <span>
              {active} active download{active === 1 ? '' : 's'} will pause and resume automatically
              after restart.
            </span>
          </div>
        )}

        <div className="rounded-[10px] bg-[#141416] border border-[#242429] p-3.5 flex flex-col gap-1.5">
          <div className="text-[12px] font-semibold text-[#F4F4F5] mb-0.5">
            What&apos;s New in {state.info.version}
          </div>
          {noteLines.length > 0 ? (
            noteLines.map((line, idx) => (
              <p key={idx} className="text-[12px] text-[#A1A1AA] leading-snug">
                {line.startsWith('•') || line.startsWith('-') ? line : `• ${line}`}
              </p>
            ))
          ) : (
            <p className="text-[12px] text-[#A1A1AA]">
              Signed installer verified and ready to apply.
            </p>
          )}
        </div>
      </div>

      <div className="px-5 py-3.5 border-t border-[#242429] flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="rheow-btn-ghost h-8 px-3.5 text-[12px] font-medium"
        >
          Later
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="rheow-btn-primary h-8 px-3.5 text-[12px] font-medium flex items-center gap-1.5"
        >
          <Pause size={12} />
          <span>{active > 0 ? 'Pause All & Install' : 'Install & Restart'}</span>
        </button>
      </div>
    </ModalDialog>
  );
};
