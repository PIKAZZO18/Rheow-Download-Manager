import React, { useState } from 'react';
import { Layers, X, Folder, Minus, Plus } from 'lucide-react';
import { ModalDialog } from './ui/ModalDialog';
import { Switch } from './ui/Switch';

interface NewQueueModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (params: {
    name: string;
    maxConcurrent: number;
    autoStart: boolean;
    downloadOrder: 'fifo' | 'smallest';
  }) => Promise<void>;
}

/**
 * `NewQueueModal` matching FigCraft `06T` (`R06_Complementary_RST.png`).
 */
export const NewQueueModal: React.FC<NewQueueModalProps> = ({
  isOpen,
  onClose,
  onCreate,
}) => {
  const [name, setName] = useState('');
  const [maxConcurrent, setMaxConcurrent] = useState(3);
  const [downloadOrder, setDownloadOrder] = useState<'fifo' | 'smallest'>('fifo');
  const [autoStart, setAutoStart] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      setName('');
      setMaxConcurrent(3);
      setDownloadOrder('fifo');
      setAutoStart(true);
      onClose();
    } catch (err) {
      setError(String(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog isOpen={isOpen} onClose={onClose} titleId="new-queue-title" maxWidthClass="w-[440px]">
      <div className="h-[52px] px-5 border-b border-[#242429] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="w-6 h-6 rounded-[6px] bg-[#00185F] border border-[#3B82F6]/60 flex items-center justify-center text-[#60A5FA]">
            <Layers size={13} strokeWidth={1.8} />
          </span>
          <h1 id="new-queue-title" className="text-[13.5px] font-semibold text-[#F4F4F5]">
            Create New Queue
          </h1>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="w-7 h-7 rounded-[6px] flex items-center justify-center text-[#8B8B94] hover:text-[#F4F4F5] hover:bg-[#27272D]"
        >
          <X size={14} />
        </button>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="p-5 flex flex-col gap-4">
          {/* Queue Name */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="new-queue-name" className="text-[12px] font-medium text-[#A1A1AA]">
              Queue Name
            </label>
            <div className="h-9 rounded-[8px] bg-[#141416] border border-[#34343D] focus-within:border-[#3B82F6] px-3 flex items-center gap-2">
              <Folder size={13} className="text-[#8B8B94] shrink-0" />
              <input
                id="new-queue-name"
                type="text"
                autoFocus
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Courses & Lectures"
                className="flex-1 bg-transparent text-[13px] text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none"
              />
            </div>
            {error && <p className="text-[12px] text-[#F87171]">{error}</p>}
          </div>

          {/* Max Concurrent Downloads */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12.5px] font-medium text-[#F4F4F5]">
              Max Concurrent Downloads
            </span>
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                aria-label="Decrease max concurrent"
                onClick={() => setMaxConcurrent((n) => Math.max(1, n - 1))}
                className="w-7 h-7 rounded-[6px] bg-[#141416] border border-[#34343D] hover:border-[#52525B] text-[#A1A1AA] hover:text-[#F4F4F5] flex items-center justify-center"
              >
                <Minus size={12} />
              </button>
              <span className="w-7 text-center font-mono text-[13px] text-[#F4F4F5]">
                {maxConcurrent}
              </span>
              <button
                type="button"
                aria-label="Increase max concurrent"
                onClick={() => setMaxConcurrent((n) => Math.min(10, n + 1))}
                className="w-7 h-7 rounded-[6px] bg-[#141416] border border-[#34343D] hover:border-[#52525B] text-[#A1A1AA] hover:text-[#F4F4F5] flex items-center justify-center"
              >
                <Plus size={12} />
              </button>
            </div>
          </div>

          {/* Auto-start toggle */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12.5px] font-medium text-[#F4F4F5]">
              Start automatically when items are added
            </span>
            <Switch
              checked={autoStart}
              onChange={setAutoStart}
              ariaLabel="Start automatically when items are added"
            />
          </div>

          {/* Download Order */}
          <div className="flex flex-col gap-1.5">
            <span className="text-[12px] font-medium text-[#A1A1AA]">Download Order</span>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'fifo' as const, label: 'FIFO (Oldest First)' },
                { id: 'smallest' as const, label: 'Smallest First' },
              ].map((opt) => {
                const active = downloadOrder === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDownloadOrder(opt.id)}
                    className={`h-8 rounded-[8px] border text-[12px] font-medium transition-colors ${
                      active
                        ? 'bg-[#172554]/70 border-[#3B82F6] text-[#93C5FD]'
                        : 'bg-[#141416] border-[#242429] text-[#A1A1AA] hover:border-[#34343D] hover:text-[#F4F4F5]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[#242429] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rheow-btn-ghost h-8 px-3.5 text-[12px] font-medium"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rheow-btn-primary h-8 px-3.5 text-[12px] font-medium flex items-center gap-1.5 disabled:opacity-50"
          >
            <Plus size={13} />
            <span>Create Queue</span>
          </button>
        </div>
      </form>
    </ModalDialog>
  );
};
