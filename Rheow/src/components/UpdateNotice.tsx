import React from 'react';
import { motion } from 'motion/react';
import { ArrowUpRight, Sparkles, X } from 'lucide-react';
import type { UpdateState } from '../types/updater';
import { plainReleaseNotes } from '../utils/releaseNotes';
import { springSnappy } from '../utils/motion';

interface UpdateNoticeProps {
  state: UpdateState;
  onOpen: () => void;
  onDismiss: () => void;
}

/**
 * Floating bottom-right Update Notice matching FigCraft `01F` (`M01_Downloads_Extra.png`).
 */
export const UpdateNotice: React.FC<UpdateNoticeProps> = ({ state, onOpen, onDismiss }) => {
  const { info } = state;
  if (!info) return null;

  const notes =
    plainReleaseNotes(info.notes) || 'Improvements and fixes are ready to download.';

  return (
    <motion.div
      role="status"
      aria-live="polite"
      initial={{ opacity: 0, y: 12, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={springSnappy}
      className="fixed bottom-5 right-5 z-40 w-[300px] max-w-[calc(100vw-2.5rem)]"
    >
      <div className="relative rounded-[12px] bg-[#1F1F24]/96 backdrop-blur-xl border border-[#34343D] shadow-[0_18px_40px_rgba(0,0,0,0.62),inset_0_1px_0_rgba(255,255,255,0.08)] overflow-hidden">
        <button
          type="button"
          onClick={onOpen}
          className="group block w-full text-left p-3.5 hover:bg-[#27272D]/60 transition-colors"
          aria-label={`View Rheow ${info.version} release notes`}
        >
          <div className="flex items-start gap-2.5 pr-6">
            <div className="w-7 h-7 rounded-[7px] bg-[#00185F] border border-[#3B82F6]/60 flex items-center justify-center text-[#60A5FA] shrink-0 mt-0.5">
              <Sparkles size={13} strokeWidth={1.8} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] font-semibold text-[#F4F4F5] leading-tight">
                Update available
              </p>
              <p className="font-mono text-[11.5px] text-[#8B8B94] mt-0.5">
                Rheow {info.version}
              </p>
            </div>
          </div>

          <p className="mt-2.5 text-[12px] text-[#A1A1AA] line-clamp-2 leading-relaxed">
            {notes}
          </p>

          <div className="mt-2.5 inline-flex items-center gap-1 text-[12px] font-medium text-[#60A5FA] group-hover:underline">
            <span>Release notes</span>
            <ArrowUpRight size={12} />
          </div>
        </button>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss update notification"
          className="absolute top-2.5 right-2.5 w-6 h-6 rounded-[6px] flex items-center justify-center text-[#8B8B94] hover:text-[#F4F4F5] hover:bg-[#27272D] transition-colors"
        >
          <X size={13} />
        </button>
      </div>
    </motion.div>
  );
};
