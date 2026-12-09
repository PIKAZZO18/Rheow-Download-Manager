import React, { useState, useEffect, useRef } from 'react';
import { Folder, Layers, Minus, Plus } from 'lucide-react';
import { Button } from './ui/Button';
import { ModalDialog, ModalFooter, ModalHeader } from './ui/ModalDialog';
import { Switch } from './ui/Switch';

export interface NewQueueModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (params: {
    name: string;
    maxConcurrent: number;
    autoStart: boolean;
    downloadOrder: 'fifo' | 'smallest';
  }) => Promise<void>;
  initialName?: string;
  initialMaxConcurrent?: number;
  initialAutoStart?: boolean;
  initialDownloadOrder?: 'fifo' | 'smallest';
}

type NewQueueModalBodyProps = Omit<NewQueueModalProps, 'isOpen'>;

const NewQueueModalBody: React.FC<NewQueueModalBodyProps> = ({
  onClose,
  onCreate,
  initialName = '',
  initialMaxConcurrent = 3,
  initialAutoStart = true,
  initialDownloadOrder = 'fifo',
}) => {
  const [name, setName] = useState(initialName);
  const [maxConcurrent, setMaxConcurrent] = useState(initialMaxConcurrent);
  const [downloadOrder, setDownloadOrder] = useState<'fifo' | 'smallest'>(initialDownloadOrder);
  const [autoStart, setAutoStart] = useState(initialAutoStart);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => nameInputRef.current?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Queue name is required');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onCreate({ name: trimmed, maxConcurrent, autoStart, downloadOrder });
      onClose();
    } catch (err) {
      setError(String(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <ModalHeader
        title="Create New Queue"
        titleId="new-queue-title"
        icon={<Layers size={14} strokeWidth={1.8} />}
        iconTone="blue"
        onClose={onClose}
        className="py-[14px]"
      />

      <form onSubmit={handleSubmit} noValidate>
        <div className="p-5 flex flex-col gap-[14px]">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="new-queue-name"
              className="text-[12px] font-medium leading-[16px] text-text-secondary"
            >
              Queue Name
            </label>
            <div
              className={`h-[34px] rounded-md bg-bg-canvas border px-3 flex items-center gap-2 transition-colors ${
                error
                  ? 'border-status-danger focus-within:border-status-danger'
                  : 'border-accent-primary focus-within:border-accent-primary'
              }`}
            >
              <Folder
                size={13}
                strokeWidth={1.8}
                className="text-text-muted shrink-0"
                aria-hidden="true"
              />
              <input
                ref={nameInputRef}
                id="new-queue-name"
                type="text"
                value={name}
                aria-invalid={Boolean(error)}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Courses & Lectures"
                className="flex-1 bg-transparent text-[13px] text-text-primary placeholder:text-border-input focus:outline-none min-w-0 select-text"
              />
            </div>
            {error && (
              <p role="alert" className="text-[12px] font-medium text-ink-danger-bright">
                {error}
              </p>
            )}
          </div>

          <div className="rounded-lg bg-bg-card border border-border-default divide-y divide-border-divider overflow-hidden">
            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <span className="text-[13px] font-normal text-text-primary">
                Max Concurrent Downloads
              </span>
              <div className="inline-flex items-center gap-3">
                <button
                  type="button"
                  aria-label="Decrease max concurrent"
                  onClick={() => setMaxConcurrent((n) => Math.max(1, n - 1))}
                  className="w-[26px] h-[26px] rounded-sm bg-bg-canvas border border-border-control hover:border-border-input text-text-secondary hover:text-text-primary flex items-center justify-center transition-colors"
                >
                  <Minus size={12} strokeWidth={1.8} aria-hidden="true" />
                </button>
                <span className="min-w-[14px] text-center font-mono text-[13px] text-text-primary tabular-nums">
                  {maxConcurrent}
                </span>
                <button
                  type="button"
                  aria-label="Increase max concurrent"
                  onClick={() => setMaxConcurrent((n) => Math.min(10, n + 1))}
                  className="w-[26px] h-[26px] rounded-sm bg-bg-canvas border border-border-control hover:border-border-input text-text-secondary hover:text-text-primary flex items-center justify-center transition-colors"
                >
                  <Plus size={12} strokeWidth={1.8} aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <span className="text-[13px] font-normal text-text-primary">
                Start automatically when items are added
              </span>
              <Switch
                checked={autoStart}
                onChange={setAutoStart}
                ariaLabel="Start automatically when items are added"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-[12px] font-medium leading-[16px] text-text-secondary">
              Download Order
            </span>
            <div
              role="radiogroup"
              aria-label="Download Order"
              className="rounded-[10px] bg-bg-card border border-border-default p-1 grid grid-cols-2 gap-1"
            >
              {(
                [
                  { id: 'fifo', label: 'FIFO (Oldest First)' },
                  { id: 'smallest', label: 'Smallest First' },
                ] as const
              ).map((opt) => {
                const active = downloadOrder === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setDownloadOrder(opt.id)}
                    className={`h-[30px] rounded-sm border text-[12px] font-medium transition-colors ${
                      active
                        ? 'bg-surface-info-subtle border-accent-primary text-white'
                        : 'border-transparent text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <ModalFooter align="end" className="gap-3">
          <Button variant="ghost" size="md" onClick={onClose} className="px-3">
            Cancel
          </Button>
          <Button
            variant="primary"
            size="md"
            type="submit"
            loading={submitting}
            leftIcon={<Plus size={13} strokeWidth={2} aria-hidden="true" />}
          >
            Create Queue
          </Button>
        </ModalFooter>
      </form>
    </>
  );
};

/**
 * `NewQueueModal` matching FigCraft `06T` (`42658`).
 */
export const NewQueueModal: React.FC<NewQueueModalProps> = ({ isOpen, ...props }) => {
  if (!isOpen) return null;

  const resetKey = `${props.initialName ?? ''}|${String(props.initialMaxConcurrent ?? 3)}|${String(props.initialAutoStart ?? true)}|${props.initialDownloadOrder ?? 'fifo'}`;

  return (
    <ModalDialog
      isOpen={isOpen}
      onClose={props.onClose}
      titleId="new-queue-title"
      maxWidthClass="w-[460px]"
    >
      <NewQueueModalBody key={resetKey} {...props} />
    </ModalDialog>
  );
};
