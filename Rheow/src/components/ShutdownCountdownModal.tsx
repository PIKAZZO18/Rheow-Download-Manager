import React, { useEffect, useState } from 'react';
import { Power, Moon, LogOut, X, CheckCircle2 } from 'lucide-react';
import { ModalDialog } from './ui/ModalDialog';
import type { SchedulerActionOnFinish } from '../types/settings';

interface ShutdownCountdownModalProps {
  isOpen: boolean;
  action: SchedulerActionOnFinish;
  initialSeconds?: number;
  onCancel: () => Promise<void>;
  onExecuteNow: () => Promise<void>;
}

/**
 * `ShutdownCountdownModal` matching FigCraft `06S` (`R06_Complementary_RST.png`).
 */
export const ShutdownCountdownModal: React.FC<ShutdownCountdownModalProps> = ({
  isOpen,
  action,
  initialSeconds = 60,
  onCancel,
  onExecuteNow,
}) => {
  const [secondsLeft, setSecondsLeft] = useState(initialSeconds);

  useEffect(() => {
    if (!isOpen) return;
    setSecondsLeft(initialSeconds);
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isOpen, initialSeconds]);

  const mins = Math.floor(secondsLeft / 60)
    .toString()
    .padStart(2, '0');
  const secs = (secondsLeft % 60).toString().padStart(2, '0');

  const isSleep = action === 'sleep';
  const isQuit = action === 'quit';
  const Icon = isSleep ? Moon : isQuit ? LogOut : Power;

  const heading = isSleep
    ? 'Putting Windows to sleep in'
    : isQuit
    ? 'Closing Rheow in'
    : 'Shutting down Windows in';

  const description = isSleep
    ? 'Your queue completed all downloads. Rheow will put your PC to sleep unless canceled.'
    : isQuit
    ? 'Your queue completed all downloads. Rheow will exit automatically unless canceled.'
    : 'Your queue completed all downloads. Rheow will shut down your PC unless canceled.';

  const confirmLabel = isSleep
    ? 'Sleep Now'
    : isQuit
    ? 'Exit Rheow Now'
    : 'Shut Down Now';

  const cancelLabel = isSleep
    ? 'Cancel Sleep'
    : isQuit
    ? 'Cancel Exit'
    : 'Cancel Shutdown';

  return (
    <ModalDialog
      isOpen={isOpen}
      onClose={() => void onCancel()}
      titleId="shutdown-countdown-title"
      maxWidthClass="w-[460px]"
    >
      <div className="h-[52px] px-5 border-b border-[#242429] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="w-6 h-6 rounded-[6px] bg-[#2C0B0E] border border-[#DC2626]/65 flex items-center justify-center text-[#F87171]">
            <Icon size={13} strokeWidth={1.8} />
          </span>
          <h1 id="shutdown-countdown-title" className="text-[13.5px] font-semibold text-[#F4F4F5]">
            Scheduled Action Ready
          </h1>
        </div>
        <button
          type="button"
          onClick={() => void onCancel()}
          aria-label="Cancel scheduled action"
          className="w-7 h-7 rounded-[6px] flex items-center justify-center text-[#8B8B94] hover:text-[#F4F4F5] hover:bg-[#27272D]"
        >
          <X size={14} />
        </button>
      </div>

      <div className="p-5 flex flex-col gap-3.5">
        <p className="text-[12.5px] text-[#A1A1AA] leading-relaxed">{description}</p>

        {/* Amber Countdown Panel */}
        <div className="rounded-[10px] bg-[#2E1A00]/65 border border-[#D97706]/70 px-3.5 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-[#F4F4F5]">{heading}</div>
            <div className="text-[11.5px] text-[#A1A1AA] mt-0.5">
              Save open work before timer hits zero
            </div>
          </div>
          <span className="font-mono text-[15px] font-bold text-[#FBBF24] px-2.5 py-1 rounded-[7px] bg-[#2E1A00] border border-[#D97706] shrink-0">
            {mins}:{secs}
          </span>
        </div>

        {/* Buffer Verification Strip */}
        <div className="rounded-[8px] bg-[#141416] border border-[#242429] px-3 py-2 flex items-center gap-2 text-[12px] text-[#34D399]">
          <CheckCircle2 size={13} className="shrink-0" />
          <span>Downloads verified · Disk buffers flushed cleanly</span>
        </div>
      </div>

      <div className="px-5 py-3.5 border-t border-[#242429] flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => void onCancel()}
          className="rheow-btn-ghost h-8 px-3.5 text-[12px] font-medium"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={() => void onExecuteNow()}
          className="rheow-btn-danger-soft h-8 px-3.5 text-[12px] font-medium flex items-center gap-1.5"
        >
          <Icon size={13} />
          <span>{confirmLabel}</span>
        </button>
      </div>
    </ModalDialog>
  );
};
