import React from 'react';
import { Sparkles, X } from 'lucide-react';
import { plainReleaseNotes } from '../utils/releaseNotes';
import { ModalDialog } from './ui/ModalDialog';

interface UpdateNotesDialogProps {
  isOpen: boolean;
  version: string;
  notes: string;
  onClose: () => void;
}

export const UpdateNotesDialog: React.FC<UpdateNotesDialogProps> = ({
  isOpen,
  version,
  notes,
  onClose,
}) => {
  return (
    <ModalDialog isOpen={isOpen} onClose={onClose} titleId="update-notes-title" maxWidthClass="max-w-[480px]">
      <div className="flex items-center justify-between px-5 py-4 border-b border-[#27272A]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#2563EB]/15 border border-[#2563EB]/30 flex items-center justify-center text-[#60A5FA] shrink-0">
            <Sparkles className="w-4 h-4 stroke-[2.2]" />
          </div>
          <h1 id="update-notes-title" className="text-sm font-semibold text-[#F4F4F5]">
            What&apos;s new in Rheow {version}
          </h1>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close release notes"
          className="w-7 h-7 rounded-lg flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F24] cursor-pointer"
        >
          <X className="w-4 h-4 stroke-[2.2]" />
        </button>
      </div>

      <div className="px-5 py-4">
        <p className="text-xs leading-relaxed text-[#A1A1AA] whitespace-pre-wrap max-h-[320px] overflow-y-auto rheow-scrollbar select-text">
          {plainReleaseNotes(notes) || 'No release notes were provided for this version.'}
        </p>
      </div>

      <div className="px-5 py-3.5 border-t border-[#27272A] bg-[#18181B]/60 flex items-center justify-end">
        <button
          type="button"
          autoFocus
          onClick={onClose}
          className="h-8 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
        >
          Got it
        </button>
      </div>
    </ModalDialog>
  );
};
