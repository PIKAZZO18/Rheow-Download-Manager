import React, { useState, useEffect, useRef } from 'react';
import { Gauge, X, Zap } from 'lucide-react';
import { ModalDialog } from './ui/ModalDialog';
import { truncateFileName } from '../utils/format';

export interface SpeedLimiterSettings {
  speedLimit: number;
  unit: 'KBytes/sec' | 'MBytes/sec';
  alwaysOnStartup: boolean;
  enabled: boolean;
}

interface SpeedLimiterModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApply: (settings: SpeedLimiterSettings, removeLimit?: boolean) => void;
  initialSettings?: Partial<SpeedLimiterSettings>;
  targetFileName?: string;
  hasActiveLimit?: boolean;
}

const SPEED_PRESETS = [
  { label: '256 KB/s', value: 256, unit: 'KBytes/sec' as const },
  { label: '512 KB/s', value: 512, unit: 'KBytes/sec' as const },
  { label: '1 MB/s', value: 1, unit: 'MBytes/sec' as const },
  { label: '2 MB/s', value: 2, unit: 'MBytes/sec' as const },
  { label: '5 MB/s', value: 5, unit: 'MBytes/sec' as const },
  { label: '10 MB/s', value: 10, unit: 'MBytes/sec' as const },
];

export const SpeedLimiterModal: React.FC<SpeedLimiterModalProps> = ({
  isOpen,
  onClose,
  onApply,
  initialSettings,
  targetFileName,
  hasActiveLimit = false,
}) => {
  const [speedLimit, setSpeedLimit] = useState<string>(
    initialSettings?.speedLimit ? String(initialSettings.speedLimit) : '500'
  );
  const [unit, setUnit] = useState<'KBytes/sec' | 'MBytes/sec'>(
    initialSettings?.unit || 'KBytes/sec'
  );
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSpeedLimit(initialSettings?.speedLimit ? String(initialSettings.speedLimit) : '500');
    setUnit(initialSettings?.unit || 'KBytes/sec');
    setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 40);
  }, [isOpen, initialSettings]);

  const handleSave = (e?: React.FormEvent) => {
    e?.preventDefault();
    const num = parseFloat(speedLimit);
    const validNum = Number.isNaN(num) || num <= 0 ? 500 : num;
    onApply({
      speedLimit: validNum,
      unit,
      alwaysOnStartup: initialSettings?.alwaysOnStartup ?? false,
      enabled: true,
    });
    onClose();
  };

  const handleRemove = () => {
    onApply(
      {
        speedLimit: 0,
        unit,
        alwaysOnStartup: false,
        enabled: false,
      },
      true
    );
    onClose();
  };

  return (
    <ModalDialog isOpen={isOpen} onClose={onClose} titleId="speed-limiter-title" maxWidthClass="max-w-[440px]">
      <form onSubmit={handleSave}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#27272A]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/30 flex items-center justify-center text-[#FBBF24] shrink-0">
              <Gauge className="w-4 h-4 stroke-[2.2]" />
            </div>
            <div className="min-w-0">
              <h1 id="speed-limiter-title" className="text-sm font-semibold text-[#F4F4F5] truncate">
                Speed Limiter
              </h1>
              {targetFileName && (
                <p className="text-[11px] text-[#71717A] truncate" title={targetFileName}>
                  {truncateFileName(targetFileName, 36)}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close speed limiter modal"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F24] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4 stroke-[2]" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="speed-limit-input" className="block text-xs font-medium text-[#A1A1AA]">
              Maximum Download Speed
            </label>
            <div className="flex items-center gap-2">
              <input
                id="speed-limit-input"
                ref={inputRef}
                type="number"
                min={1}
                step="any"
                autoFocus
                value={speedLimit}
                onChange={(e) => setSpeedLimit(e.target.value)}
                className="flex-1 h-9 px-3 rounded-lg bg-[#09090B] border border-[#3F3F46] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/25 focus:outline-none text-xs font-mono tabular-nums text-[#F4F4F5] select-text"
              />
              <div className="inline-flex p-0.5 rounded-lg bg-[#09090B] border border-[#27272A]">
                {(['KBytes/sec', 'MBytes/sec'] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setUnit(u)}
                    className={`px-2.5 h-8 rounded-md text-xs font-mono font-semibold cursor-pointer transition-colors ${
                      unit === u
                        ? 'bg-[#1F1F24] text-[#F4F4F5]'
                        : 'text-[#71717A] hover:text-[#A1A1AA]'
                    }`}
                  >
                    {u === 'KBytes/sec' ? 'KB/s' : 'MB/s'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-[11px] font-medium text-[#71717A]">Quick Presets</span>
            <div className="grid grid-cols-3 gap-1.5">
              {SPEED_PRESETS.map((p) => {
                const active = Number(speedLimit) === p.value && unit === p.unit;
                return (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setSpeedLimit(String(p.value));
                      setUnit(p.unit);
                    }}
                    className={`h-8 rounded-lg border text-xs font-mono flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#2563EB]/20 border-[#2563EB]/50 text-[#60A5FA] font-semibold'
                        : 'bg-[#18181B] border-[#27272A] text-[#A1A1AA] hover:text-[#F4F4F5]'
                    }`}
                  >
                    <Zap className="w-3 h-3" />
                    <span>{p.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[#27272A] bg-[#18181B]/60 flex items-center justify-between gap-2">
          <div>
            {hasActiveLimit && (
              <button
                type="button"
                onClick={handleRemove}
                className="h-8 px-3 rounded-lg bg-[#EF4444]/15 hover:bg-[#EF4444]/25 border border-[#EF4444]/30 text-xs font-semibold text-[#F87171] cursor-pointer"
              >
                Remove Limit
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3.5 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#27272A] text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-8 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold active:scale-95 transition-all cursor-pointer"
            >
              Apply Limit
            </button>
          </div>
        </div>
      </form>
    </ModalDialog>
  );
};
