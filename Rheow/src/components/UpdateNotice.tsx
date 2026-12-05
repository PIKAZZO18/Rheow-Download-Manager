import React from 'react';
import { motion } from 'motion/react';
import { ArrowUpRight, Sparkles, X } from 'lucide-react';
import type { UpdateState } from '../types/updater';
import { plainReleaseNotes } from '../utils/releaseNotes';
import { APPLE_SNAPPY } from '../utils/motion';

interface UpdateNoticeProps {
  state: UpdateState;
  onOpen: () => void;
  onDismiss: () => void;
}

export const UpdateNotice: React.FC<UpdateNoticeProps> = ({ state, onOpen, onDismiss }) => {
  const { info } = state;
  if (!info) return null;

  const notes =
    plainReleaseNotes(info.notes) || 'No release notes were provided for this version.';

  return (
    <motion.div
      role="status"
      aria-live="polite"
      initial={{ opacity: 0, y: 12, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={APPLE_SNAPPY}
      className="fixed bottom-5 right-5 z-40 w-[340px] max-w-[calc(100vw-2.5rem)]"
    >
      <div className="relative bg-[#141416] border border-[#27272A] rounded-2xl shadow-[0_18px_40px_rgba(0,0,0,0.65)] overflow-hidden">
        <button
          type="button"
          onClick={onOpen}
          className="group block w-full text-left px-4 pt-3.5 pb-3 cursor-pointer hover:bg-[#1F1F24]/70 transition-colors"
          aria-label={`View Rheow ${info.version} release notes`}
        >
          <div className="flex items-center gap-2.5 pr-7">
            <div className="w-8 h-8 rounded-lg bg-[#2563EB]/15 border border-[#2563EB]/30 flex items-center justify-center text-[#60A5FA] shrink-0">
              <Sparkles className="w-4 h-4 stroke-[2.2]" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#F4F4F5]">Update available</p>
              <p className="text-[11px] text-[#71717A] mt-0.5">Rheow {info.version}</p>
            </div>
          </div>

          <p className="mt-3 text-[11px] leading-relaxed text-[#A1A1AA] whitespace-pre-wrap line-clamp-4">
            {notes}
          </p>

          <span className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#60A5FA] group-hover:text-[#93C5FD]">
            Release notes
            <ArrowUpRight className="w-3 h-3 stroke-[2.4]" />
          </span>
        </button>

        <button
          type="button"
          onClick={onDismiss}
          className="absolute top-2 right-2 w-6 h-6 rounded-md flex items-center justify-center text-[#71717A] hover:text-[#F4F4F5] hover:bg-[#1F1F24] cursor-pointer"
          aria-label="Dismiss update notice"
          title="Dismiss"
        >
          <X className="w-3.5 h-3.5 stroke-[2.2]" />
        </button>
      </div>
    </motion.div>
  );
};
