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
 * Floating bottom-right Update Notice matching FigCraft `35313` (`01F`):
 * - `w-[332px] bg-[#1F1F24]/[0.95] backdrop-blur-xl border-[#52525B] rounded-[14px] px-4 py-[14px]`
 * - `30×30 bg-[#172554] border-[#2563EB] rounded-[8px]` icon tile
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
      className="fixed bottom-5 right-5 z-40 w-[332px] max-w-[calc(100vw-2.5rem)]"
    >
      <div className="rheow-popover-glass relative rounded-[14px] overflow-hidden">
        <button
          type="button"
          onClick={onOpen}
          className="group block w-full text-left px-4 py-[14px] hover:bg-[#27272D]/55 transition-colors"
          aria-label={`View Rheow ${info.version} release notes`}
        >
          <div className="flex items-start gap-2.5 pr-7">
            <div className="w-[30px] h-[30px] rounded-[8px] bg-[#172554] border border-[#2563EB] flex items-center justify-center text-[#60A5FA] shrink-0">
              <Sparkles size={14} strokeWidth={1.8} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium text-[#F4F4F5] leading-snug">
                Update available
              </p>
              <p className="font-mono text-[12px] text-[#8B8B94] leading-snug">
                Rheow {info.version}
              </p>
            </div>
          </div>

          <p className="mt-2 text-[12px] text-[#A1A1AA] line-clamp-2 leading-[1.35]">
            {notes}
          </p>

          <div className="mt-2 inline-flex items-center gap-1 text-[12px] font-medium text-[#60A5FA] group-hover:underline">
            <span>Release notes</span>
            <ArrowUpRight size={12} />
          </div>
        </button>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss update notification"
          className="absolute top-3.5 right-3.5 w-6 h-6 rounded-[6px] flex items-center justify-center text-[#8B8B94] hover:text-[#F4F4F5] hover:bg-[#27272D] transition-colors"
        >
          <X size={12} />
        </button>
      </div>
    </motion.div>
  );
};
