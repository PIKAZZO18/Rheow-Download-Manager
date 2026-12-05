import React, { useState } from 'react';
import { ListOrdered, X } from 'lucide-react';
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

export const NewQueueModal: React.FC<NewQueueModalProps> = ({
  isOpen,
  onClose,
  onCreate,
}) => {
  const [name, setName] = useState('');
  const [maxConcurrent, setMaxConcurrent] = useState(2);
  const [downloadOrder, setDownloadOrder] = useState<'fifo' | 'smallest'>('fifo');
  const [autoStart, setAutoStart] = useState(false);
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
      await onCreate({
        name: trimmed,
        maxConcurrent,
        autoStart,
        downloadOrder,
      });
      setName('');
      setMaxConcurrent(2);
      setDownloadOrder('fifo');
      setAutoStart(false);
      onClose();
    } catch (err: any) {
      setError(typeof err === 'string' ? err : 'Failed to create queue');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog isOpen={isOpen} onClose={onClose} titleId="new-queue-title" maxWidthClass="max-w-[440px]">
      <form onSubmit={handleSubmit}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#27272A]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#2563EB]/15 border border-[#2563EB]/30 flex items-center justify-center text-[#60A5FA] shrink-0">
              <ListOrdered className="w-4 h-4 stroke-[2.2]" />
            </div>
            <h1 id="new-queue-title" className="text-sm font-semibold text-[#F4F4F5]">
              New Download Queue
            </h1>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close new queue dialog"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F24] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4 stroke-[2]" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="queue-name-input" className="block text-xs font-medium text-[#A1A1AA]">
              Queue Name
            </label>
            <input
              id="queue-name-input"
              type="text"
              autoFocus
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g. Night Batch"
              className="w-full h-9 px-3 rounded-lg bg-[#09090B] border border-[#3F3F46] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/25 focus:outline-none text-xs text-[#F4F4F5] placeholder-[#71717A] select-text"
            />
            {error && <p className="text-[11px] text-[#F87171]">{error}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="queue-concurrency" className="block text-xs font-medium text-[#A1A1AA]">
                Max Concurrent
              </label>
              <select
                id="queue-concurrency"
                value={maxConcurrent}
                onChange={(e) => setMaxConcurrent(Number(e.target.value))}
                className="w-full h-9 px-2.5 rounded-lg bg-[#09090B] border border-[#3F3F46] focus:border-[#2563EB] focus:outline-none text-xs font-semibold text-[#F4F4F5] cursor-pointer"
              >
                {[1, 2, 3, 4, 5, 6, 8, 10].map((num) => (
                  <option key={num} value={num} className="bg-[#18181B]">
                    {num} {num === 1 ? 'file' : 'files'}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="queue-order" className="block text-xs font-medium text-[#A1A1AA]">
                Download Order
              </label>
              <select
                id="queue-order"
                value={downloadOrder}
                onChange={(e) => setDownloadOrder(e.target.value as 'fifo' | 'smallest')}
                className="w-full h-9 px-2.5 rounded-lg bg-[#09090B] border border-[#3F3F46] focus:border-[#2563EB] focus:outline-none text-xs font-semibold text-[#F4F4F5] cursor-pointer"
              >
                <option value="fifo" className="bg-[#18181B]">
                  FIFO (Oldest First)
                </option>
                <option value="smallest" className="bg-[#18181B]">
                  Smallest File First
                </option>
              </select>
            </div>
          </div>

          <div className="px-3.5 py-3 rounded-xl bg-[#18181B] border border-[#27272A] flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-[#F4F4F5]">
              Start queue automatically on launch
            </span>
            <Switch
              checked={autoStart}
              onChange={setAutoStart}
              ariaLabel="Start queue automatically on launch"
            />
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[#27272A] bg-[#18181B]/60 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3.5 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#27272A] text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="h-8 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold active:scale-95 transition-all disabled:opacity-50 cursor-pointer"
          >
            {submitting ? 'Creating…' : 'Create Queue'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
};
