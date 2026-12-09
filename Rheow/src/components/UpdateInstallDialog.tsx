import React from 'react';
import { DownloadCloud, Pause, Sparkles } from 'lucide-react';
import type { UpdateState } from '../types/updater';
import { plainReleaseNotes } from '../utils/releaseNotes';
import { Button } from './ui/Button';
import { ModalDialog, ModalFooter, ModalHeader } from './ui/ModalDialog';

export interface UpdateInstallDialogProps {
  isOpen: boolean;
  state: UpdateState | null;
  onClose: () => void;
  onConfirm: () => void;
}

/**
 * `UpdateInstallDialog` matching FigCraft `06J` (`34461`).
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
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 4);

  return (
    <ModalDialog
      isOpen={isOpen}
      onClose={onClose}
      titleId="update-install-title"
      maxWidthClass="w-[460px]"
    >
      <ModalHeader
        title={`Install Rheow ${state.info.version}`}
        titleId="update-install-title"
        icon={<Sparkles size={14} strokeWidth={1.8} />}
        iconTone="blue"
        onClose={onClose}
        className="min-h-[57px] py-[14px]"
      />

      <div className="p-5 flex flex-col gap-[14px]">
        {active > 0 && (
          <div className="rounded-popover bg-surface-warning-subtle border border-border-warning-subtle p-3 flex items-center gap-2.5 text-[12px] font-normal leading-[1.45] text-ink-warning-light">
            <Pause
              size={15}
              strokeWidth={1.8}
              className="text-ink-warning-bright shrink-0"
              aria-hidden="true"
            />
            <span>
              {active} active download{active === 1 ? '' : 's'} will pause and resume automatically
              after restart.
            </span>
          </div>
        )}

        <div className="rounded-lg bg-bg-card border border-border-default p-[14px] flex flex-col gap-1.5">
          <div className="text-[12px] font-medium leading-[1.35] text-text-primary">
            What&rsquo;s new in {state.info.version}
          </div>
          {noteLines.length > 0 ? (
            noteLines.map((line, idx) => (
              <p key={idx} className="text-[12px] font-normal leading-[1.45] text-text-secondary">
                {line.startsWith('•') || line.startsWith('-') ? line : `• ${line}`}
              </p>
            ))
          ) : (
            <p className="text-[12px] font-normal leading-[1.45] text-text-secondary">
              Signed installer verified and ready to apply.
            </p>
          )}
        </div>
      </div>

      <ModalFooter className="min-h-[57px] gap-3">
        <Button variant="ghost" size="md" className="px-3" onClick={onClose}>
          Later
        </Button>
        <Button
          variant="primary"
          size="md"
          leftIcon={<DownloadCloud size={13} strokeWidth={1.8} aria-hidden="true" />}
          onClick={onConfirm}
        >
          {active > 0 ? 'Pause All & Install' : 'Install & Restart'}
        </Button>
      </ModalFooter>
    </ModalDialog>
  );
};
