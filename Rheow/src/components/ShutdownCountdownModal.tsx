import React, { useEffect, useState } from 'react';
import { LogOut, Moon, Power } from 'lucide-react';
import type { SchedulerActionOnFinish } from '../types/settings';
import { Button } from './ui/Button';
import { ModalDialog, ModalFooter, ModalHeader } from './ui/ModalDialog';

export interface ShutdownCountdownModalProps {
  isOpen: boolean;
  action: SchedulerActionOnFinish;
  initialSeconds?: number;
  queueName?: string;
  completedCount?: number;
  /** Optional freeze flag for deterministic `?__mock=` / Playwright verification (`06S`). */
  freezeCountdown?: boolean;
  onCancel: () => Promise<void> | void;
  onExecuteNow: () => Promise<void> | void;
}

interface ShutdownCountdownContentProps {
  action: SchedulerActionOnFinish;
  initialSeconds: number;
  queueName?: string;
  completedCount?: number;
  freezeCountdown: boolean;
  onCancel: () => Promise<void> | void;
  onExecuteNow: () => Promise<void> | void;
}

const ShutdownCountdownContent: React.FC<ShutdownCountdownContentProps> = ({
  action,
  initialSeconds,
  queueName,
  completedCount,
  freezeCountdown,
  onCancel,
  onExecuteNow,
}) => {
  const [secondsLeft, setSecondsLeft] = useState(initialSeconds);

  useEffect(() => {
    if (freezeCountdown) return;
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [freezeCountdown]);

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

  const queuePrefix =
    queueName && completedCount !== undefined
      ? `${queueName} completed ${completedCount} download${completedCount === 1 ? '' : 's'}`
      : 'Your queue completed all downloads';

  const description = isSleep
    ? `${queuePrefix}. Rheow will put your PC to sleep unless canceled.`
    : isQuit
      ? `${queuePrefix}. Rheow will exit automatically unless canceled.`
      : `${queuePrefix}. Rheow will shut down your PC unless canceled.`;

  const confirmLabel = isSleep
    ? 'Sleep Now'
    : isQuit
      ? 'Exit Rheow Now'
      : 'Shut Down Now';

  return (
    <>
      <ModalHeader
        title="Scheduled Action Ready"
        titleId="shutdown-countdown-title"
        icon={<Icon size={14} strokeWidth={1.8} />}
        iconTone="red"
        onClose={() => void onCancel()}
        className="min-h-[57px] py-[14px]"
      />

      <div className="p-5 flex flex-col gap-[14px]">
        <p className="text-[13px] font-normal leading-[1.45] text-text-secondary">
          {description}
        </p>

        {/* Amber Countdown Card (`CountdownCard`) */}
        <div className="rounded-lg bg-bg-card border border-border-warning-subtle px-4 py-[14px] flex items-center justify-between gap-3">
          <div className="text-[13px] font-medium leading-[1.4] text-text-primary min-w-0">
            {heading}
          </div>
          <span
            aria-live="polite"
            className="min-w-[84px] h-[42px] px-[14px] py-2 rounded-popover bg-surface-warning-subtle border border-border-warning-subtle inline-flex items-center justify-center text-[18px] font-bold leading-[1.35] tabular-nums text-ink-warning-light shrink-0"
          >
            {mins}:{secs}
          </span>
        </div>
      </div>

      <ModalFooter className="min-h-[57px] gap-3">
        <Button variant="ghost" size="md" className="px-3" onClick={() => void onCancel()}>
          Cancel
        </Button>
        <Button
          variant="danger"
          size="md"
          leftIcon={<Icon size={13} strokeWidth={1.8} aria-hidden="true" />}
          onClick={() => void onExecuteNow()}
        >
          {confirmLabel}
        </Button>
      </ModalFooter>
    </>
  );
};

/**
 * `ShutdownCountdownModal` matching FigCraft `06S` (`42354`).
 */
export const ShutdownCountdownModal: React.FC<ShutdownCountdownModalProps> = ({
  isOpen,
  action,
  initialSeconds = 60,
  queueName,
  completedCount,
  freezeCountdown = false,
  onCancel,
  onExecuteNow,
}) => {
  return (
    <ModalDialog
      isOpen={isOpen}
      onClose={() => void onCancel()}
      titleId="shutdown-countdown-title"
      maxWidthClass="w-[460px]"
    >
      {isOpen && (
        <ShutdownCountdownContent
          key={`${action}:${initialSeconds}:${freezeCountdown}`}
          action={action}
          initialSeconds={initialSeconds}
          queueName={queueName}
          completedCount={completedCount}
          freezeCountdown={freezeCountdown}
          onCancel={onCancel}
          onExecuteNow={onExecuteNow}
        />
      )}
    </ModalDialog>
  );
};
