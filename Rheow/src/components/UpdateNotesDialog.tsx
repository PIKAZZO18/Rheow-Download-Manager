import React from 'react';
import { Sparkles, X, Check } from 'lucide-react';
import { plainReleaseNotes } from '../utils/releaseNotes';
import { ModalDialog } from './ui/ModalDialog';
import { StatusBadge } from './ui/StatusBadge';

interface UpdateNotesDialogProps {
  isOpen: boolean;
  version: string;
  notes: string;
  onClose: () => void;
}

function parseNoteEntries(raw: string): Array<{ tag?: 'Added' | 'Fixed' | 'Changed'; text: string }> {
  const clean = plainReleaseNotes(raw);
  const lines = clean
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const entries: Array<{ tag?: 'Added' | 'Fixed' | 'Changed'; text: string }> = [];
  let currentTag: 'Added' | 'Fixed' | 'Changed' | undefined;

  for (const line of lines) {
    if (/^(added|new):?$/i.test(line)) {
      currentTag = 'Added';
      continue;
    }
    if (/^(fixed|fixes):?$/i.test(line)) {
      currentTag = 'Fixed';
      continue;
    }
    if (/^(changed|improved):?$/i.test(line)) {
      currentTag = 'Changed';
      continue;
    }
    const stripped = line.replace(/^[-•*]\s*/, '');
    if (stripped) {
      entries.push({ tag: currentTag, text: stripped });
    }
  }
  return entries;
}

/**
 * `UpdateNotesDialog` matching FigCraft `06Q` (`M04_Modals_Extra2.png`).
 */
export const UpdateNotesDialog: React.FC<UpdateNotesDialogProps> = ({
  isOpen,
  version,
  notes,
  onClose,
}) => {
  const entries = parseNoteEntries(notes);

  return (
    <ModalDialog isOpen={isOpen} onClose={onClose} titleId="update-notes-title" maxWidthClass="w-[480px]">
      <div className="min-h-[57px] px-[18px] py-[14px] bg-[#18181B] border-b border-[#1E1E22] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="w-7 h-7 rounded-[7px] bg-[#172554] border border-[#242429] flex items-center justify-center text-[#60A5FA]">
            <Sparkles size={14} strokeWidth={1.8} />
          </span>
          <h1 id="update-notes-title" className="text-[14px] font-semibold text-[#F4F4F5]">
            What&apos;s new in Rheow {version}
          </h1>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="w-[26px] h-[26px] rounded-[6px] flex items-center justify-center text-[#8B8B94] hover:text-[#F4F4F5] hover:bg-[#27272D]"
        >
          <X size={13} />
        </button>
      </div>

      <div className="p-5">
        <div className="rounded-[12px] bg-[#18181B] border border-[#242429] p-4 max-h-[280px] overflow-y-auto custom-scrollbar flex flex-col gap-2.5">
          {entries.length > 0 ? (
            entries.map((entry, idx) => (
              <div key={idx} className="flex items-start gap-2.5">
                {entry.tag && (
                  <StatusBadge
                    status={
                      entry.tag === 'Added'
                        ? 'downloading'
                        : entry.tag === 'Fixed'
                        ? 'completed'
                        : 'queued'
                    }
                    label={entry.tag}
                    className="h-[20px] px-1.5 text-[10.5px] mt-0.5 shrink-0"
                  />
                )}
                <p className="text-[12.5px] text-[#A1A1AA] leading-relaxed">{entry.text}</p>
              </div>
            ))
          ) : (
            <p className="text-[12.5px] text-[#8B8B94]">
              No release notes were provided for this version.
            </p>
          )}
        </div>
      </div>

      <div className="px-[18px] py-3 bg-[#18181B] border-t border-[#1E1E22] flex items-center justify-end">
        <button
          type="button"
          onClick={onClose}
          className="rheow-btn-primary h-8 px-4 text-[12px] font-medium flex items-center gap-1.5"
        >
          <Check size={13} />
          <span>Got it</span>
        </button>
      </div>
    </ModalDialog>
  );
};
