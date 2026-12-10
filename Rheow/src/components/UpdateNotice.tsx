import React from 'react';
import { motion } from 'motion/react';
import { ArrowUpRight, Sparkles, X } from 'lucide-react';
import type { UpdateState } from '../types/updater';
import { plainReleaseNotes } from '../utils/releaseNotes';
import { resolveMotionTransition, springSnappy } from '../utils/motion';

export interface UpdateNoticeProps {
  state: UpdateState;
  onOpen: () => void;
  onDismiss: () => void;
}

function extractNoticeLines(rawNotes?: string | null): string[] {
  const cleaned =
    plainReleaseNotes(rawNotes ?? '') || 'Improvements and fixes are ready to download.';
  const rawLines = cleaned
    .split(/\r?\n/)
    .flatMap((line) => line.split(/\s*•\s+/))
    .map((line) => line.replace(/^\s*[•\-*]\s*/, '').trim())
    .filter((line) => line.length > 0 && !/^(added|changed|fixed|security)$/i.test(line));

  return rawLines.slice(0, 2);
}

/**
 * Floating bottom-right Update Notice matching FigCraft `35313` (`01F`):
 * - `w-[332px] .rheow-popover-glass rounded-[14px] px-4 py-[14px]`
 * - `30×30 bg-surface-info-subtle border-border-info-subtle rounded-md` icon tile
 * - Anchored `bottom-[77px] right-6` (`y=546` on 750px frame) so it clears bottom-center toasts
 */
export const UpdateNotice: React.FC<UpdateNoticeProps> = ({ state, onOpen, onDismiss }) => {
  const { info } = state;
  if (!info) return null;

  const noteLines = extractNoticeLines(info.notes);

  return (
    <motion.div
      role="status"
      aria-live="polite"
      initial={{ opacity: 0, y: 12, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={resolveMotionTransition(springSnappy)}
      className="fixed bottom-[77px] right-6 z-40 w-[332px] max-w-[calc(100vw-2.5rem)] select-none"
    >
      <div className="rheow-popover-glass relative rounded-[14px] overflow-hidden">
        <button
          type="button"
          onClick={onOpen}
          className="group block w-full text-left px-4 py-[14px] hover:bg-bg-hover/55 transition-colors"
          aria-label={`View Rheow ${info.version} release notes`}
        >
          <div className="flex items-start gap-2.5 pr-7">
            <div
              aria-hidden="true"
              className="w-[30px] h-[30px] rounded-md bg-surface-info-subtle border border-border-info-subtle flex items-center justify-center text-accent-text shrink-0"
            >
              <Sparkles size={14} strokeWidth={1.8} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium text-text-primary leading-snug">
                Update available
              </p>
              <p className="font-mono text-[12px] text-text-muted leading-snug">
                Rheow {info.version}
              </p>
            </div>
          </div>

          <ul className="mt-2.5 flex flex-col gap-1">
            {noteLines.map((line, idx) => (
              <li key={idx} className="flex items-center gap-2 min-w-0">
                <span aria-hidden="true" className="w-1 h-1 rounded-full bg-border-input shrink-0" />
                <span className="text-[12px] leading-[1.35] tracking-[0.01em] text-text-secondary truncate">
                  {line}
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-2.5 inline-flex items-center gap-1 text-[12px] font-medium text-accent-text group-hover:underline">
            <span>Release notes</span>
            <ArrowUpRight size={12} aria-hidden="true" />
          </div>
        </button>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss update notification"
          className="absolute top-3.5 right-3.5 w-6 h-6 rounded-sm flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-bg-hover transition-colors"
        >
          <X size={12} aria-hidden="true" />
        </button>
      </div>
    </motion.div>
  );
};
