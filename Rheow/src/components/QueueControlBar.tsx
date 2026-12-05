import React from 'react';
import { Play, Pause, Plus, ListOrdered } from 'lucide-react';
import type { QueueRecord } from '../types/settings';

interface QueueControlBarProps {
  queue: QueueRecord;
  waitingCount: number;
  activeCount: number;
  onStartQueue: (queueId: string) => void;
  onPauseQueue: (queueId: string) => void;
  onUpdateQueue: (
    queueId: string,
    patch: { maxConcurrent?: number; downloadOrder?: 'fifo' | 'smallest' }
  ) => void;
  onAddDownloadClick?: () => void;
}

export const QueueControlBar: React.FC<QueueControlBarProps> = ({
  queue,
  waitingCount,
  activeCount,
  onStartQueue,
  onPauseQueue,
  onUpdateQueue,
  onAddDownloadClick,
}) => {
  return (
    <div className="w-full bg-[#141416] border border-[#27272A] rounded-[14px] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 select-none">
      {/* Left: Queue Status & Counters */}
      <div className="flex items-center gap-3">
        <div
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ${
            queue.isRunning
              ? 'bg-[#10B981]/15 border-[#10B981]/30 text-[#34D399]'
              : 'bg-[#1F1F24] border-[#27272A] text-[#A1A1AA]'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              queue.isRunning ? 'bg-[#34D399] animate-pulse' : 'bg-[#71717A]'
            }`}
          />
          <span>{queue.isRunning ? 'Running' : 'Idle'}</span>
        </div>

        <div className="flex items-center gap-2 text-xs text-[#A1A1AA] tabular-nums">
          <span className="flex items-center gap-1.5 font-medium">
            <ListOrdered className="w-3.5 h-3.5 text-[#71717A]" />
            <strong className="text-[#F4F4F5] font-mono">{waitingCount}</strong> waiting
          </span>
          <span className="text-[#3F3F46]">•</span>
          <span className="flex items-center gap-1 font-medium">
            <strong className="text-[#F4F4F5] font-mono">{activeCount}</strong> active
          </span>
        </div>
      </div>

      {/* Right: Concurrency, Order & Queue Start/Pause */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5 bg-[#1F1F24] border border-[#27272A] rounded-lg px-2.5 h-8 text-xs">
          <span className="text-[#71717A] text-[11px] font-medium">Max concurrent:</span>
          <select
            value={queue.maxConcurrent}
            onChange={(e) =>
              onUpdateQueue(queue.id, { maxConcurrent: Number(e.target.value) })
            }
            aria-label="Queue max concurrent"
            className="bg-transparent text-[#F4F4F5] font-semibold text-xs outline-none cursor-pointer"
          >
            {[1, 2, 3, 4, 5, 6, 8, 10].map((num) => (
              <option key={num} value={num} className="bg-[#18181B] text-[#F4F4F5]">
                {num} {num === 1 ? 'file' : 'files'}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5 bg-[#1F1F24] border border-[#27272A] rounded-lg px-2.5 h-8 text-xs">
          <span className="text-[#71717A] text-[11px] font-medium">Order:</span>
          <select
            value={queue.downloadOrder}
            onChange={(e) =>
              onUpdateQueue(queue.id, {
                downloadOrder: e.target.value as 'fifo' | 'smallest',
              })
            }
            aria-label="Queue download order"
            className="bg-transparent text-[#F4F4F5] font-semibold text-xs outline-none cursor-pointer"
          >
            <option value="fifo" className="bg-[#18181B] text-[#F4F4F5]">
              FIFO (Oldest)
            </option>
            <option value="smallest" className="bg-[#18181B] text-[#F4F4F5]">
              Smallest First
            </option>
          </select>
        </div>

        {onAddDownloadClick && (
          <button
            type="button"
            onClick={onAddDownloadClick}
            className="h-8 px-2.5 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#27272A] text-[#F4F4F5] text-xs font-medium flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Download</span>
          </button>
        )}

        {queue.isRunning ? (
          <button
            type="button"
            onClick={() => onPauseQueue(queue.id)}
            className="h-8 px-3 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-[#09090B] text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
          >
            <Pause className="w-3.5 h-3.5 fill-current" />
            <span>Pause Queue</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onStartQueue(queue.id)}
            className="h-8 px-3.5 rounded-lg bg-[#10B981] hover:bg-[#059669] text-[#09090B] text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Start Queue</span>
          </button>
        )}
      </div>
    </div>
  );
};
