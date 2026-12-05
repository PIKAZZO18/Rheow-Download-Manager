import React, { useEffect, useState } from 'react';
import { Power, Moon, LogOut, X } from 'lucide-react';
import { ModalDialog } from './ui/ModalDialog';
import type { SchedulerActionOnFinish } from '../types/settings';

interface ShutdownCountdownModalProps {
  isOpen: boolean;
  action: SchedulerActionOnFinish;
  initialSeconds?: number;
  onCancel: () => Promise<void>;
  onExecuteNow: () => Promise<void>;
}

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
  const pct = Math.max(0, Math.min(100, (secondsLeft / Math.max(1, initialSeconds)) * 100));

  const actionMeta =
    action === 'sleep'
      ? {
          title: 'Scheduled Sleep',
          desc: 'All scheduled downloads finished. Your computer will sleep soon.',
          cancelLabel: 'Cancel Sleep',
          nowLabel: 'Sleep Now',
          icon: Moon,
        }
      : action === 'quit'
      ? {
          title: 'Scheduled Exit',
          desc: 'All scheduled downloads finished. Rheow will exit soon.',
          cancelLabel: 'Cancel Exit',
          nowLabel: 'Exit Now',
          icon: LogOut,
        }
      : {
          title: 'Scheduled Shut Down',
          desc: 'All scheduled downloads finished. Your computer will shut down soon.',
          cancelLabel: 'Cancel Shutdown',
          nowLabel: 'Shut Down Now',
          icon: Power,
        };

  const Icon = actionMeta.icon;

  return (
    <ModalDialog
      isOpen={isOpen}
      onClose={() => void onCancel()}
      titleId="shutdown-countdown-title"
      closeOnBackdrop={false}
      maxWidthClass="max-w-[440px]"
    >
      <div className="flex items-center justify-between px-5 py-4 border-b border-[#27272A]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#EF4444]/15 border border-[#EF4444]/30 flex items-center justify-center text-[#F87171] shrink-0">
            <Icon className="w-4 h-4 stroke-[2.2]" />
          </div>
          <h1 id="shutdown-countdown-title" className="text-sm font-semibold text-[#F4F4F5]">
            {actionMeta.title}
          </h1>
        </div>

        <button
          type="button"
          onClick={() => void onCancel()}
          aria-label="Cancel scheduled action"
          className="w-7 h-7 rounded-lg flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F24] cursor-pointer"
        >
          <X className="w-4 h-4 stroke-[2]" />
        </button>
      </div>

      <div className="p-5 space-y-4">
        <p className="text-xs text-[#A1A1AA] leading-relaxed">{actionMeta.desc}</p>

        <div className="p-4 rounded-xl bg-[#18181B] border border-[#27272A] flex flex-col items-center gap-3">
          <div className="text-3xl font-mono font-bold tracking-tight tabular-nums text-[#F4F4F5]">
            {mins}:{secs}
          </div>
          <div className="w-full h-1.5 bg-[#686873] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#EF4444] rounded-full transition-[width] duration-700"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </div>

      <div className="px-5 py-3.5 border-t border-[#27272A] bg-[#18181B]/60 flex items-center justify-end gap-2">
        <button
          type="button"
          autoFocus
          onClick={() => void onCancel()}
          className="h-8 px-3.5 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#3F3F46] text-xs font-semibold text-[#F4F4F5] active:scale-95 transition-all cursor-pointer"
        >
          {actionMeta.cancelLabel}
        </button>
        <button
          type="button"
          onClick={() => void onExecuteNow()}
          className="h-8 px-3.5 rounded-lg bg-[#EF4444] hover:bg-[#DC2626] text-white text-xs font-semibold active:scale-95 transition-all cursor-pointer"
        >
          {actionMeta.nowLabel}
        </button>
      </div>
    </ModalDialog>
  );
};
