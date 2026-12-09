import React from 'react';
import { Check, Sparkles } from 'lucide-react';
import { plainReleaseNotes } from '../utils/releaseNotes';
import { Button } from './ui/Button';
import { ModalDialog, ModalFooter, ModalHeader } from './ui/ModalDialog';
import { StatusBadge } from './ui/StatusBadge';

export interface UpdateNotesDialogProps {
  isOpen: boolean;
  version: string;
  notes: string;
  onClose: () => void;
}

interface ParsedNoteEntry {
  tag?: 'Added' | 'Fixed' | 'Changed';
  text: string;
}

function parseNoteEntries(raw: string): ParsedNoteEntry[] {
  const clean = plainReleaseNotes(raw);
  const lines = clean
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  const entries: ParsedNoteEntry[] = [];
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
 * `UpdateNotesDialog` matching FigCraft `06Q` (`37647`).
 * Preserves `plainReleaseNotes()` normalization from `src/utils/releaseNotes.ts`.
 */
export const UpdateNotesDialog: React.FC<UpdateNotesDialogProps> = ({
  isOpen,
  version,
  notes,
  onClose,
}) => {
  const entries = parseNoteEntries(notes);

  return (
    <ModalDialog
      isOpen={isOpen}
      onClose={onClose}
      titleId="update-notes-title"
      maxWidthClass="w-[480px]"
    >
      <ModalHeader
        title={`What\u2019s new in Rheow ${version}`}
        titleId="update-notes-title"
        icon={<Sparkles size={14} strokeWidth={1.8} />}
        iconTone="blue"
        onClose={onClose}
        className="min-h-[57px] py-[14px]"
      />

      <div className="p-5">
        <div className="rounded-lg bg-bg-card border border-border-default p-4 max-h-[280px] overflow-y-auto custom-scrollbar flex flex-col gap-2">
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
                    className={`shrink-0 ${
                      entry.tag === 'Added'
                        ? 'min-w-[53px]'
                        : entry.tag === 'Fixed'
                          ? 'min-w-[47px]'
                          : 'min-w-[66px]'
                    }`}
                  />
                )}
                <p className="text-[12px] font-normal leading-[1.45] text-text-secondary">
                  {entry.text}
                </p>
              </div>
            ))
          ) : (
            <p className="text-[12px] font-normal leading-[1.45] text-text-muted">
              No release notes were provided for this version.
            </p>
          )}
        </div>
      </div>

      <ModalFooter className="min-h-[57px]">
        <Button
          variant="primary"
          size="md"
          leftIcon={<Check size={13} strokeWidth={2} aria-hidden="true" />}
          onClick={onClose}
        >
          Got It
        </Button>
      </ModalFooter>
    </ModalDialog>
  );
};
