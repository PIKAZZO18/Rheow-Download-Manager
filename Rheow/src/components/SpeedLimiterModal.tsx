import React, { useState, useEffect } from 'react';
import { Gauge, X, AlertTriangle, Check } from 'lucide-react';
import { ModalDialog } from './ui/ModalDialog';
import { Select } from './ui/Select';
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
  { label: '500 KB/s', value: 500, unit: 'KBytes/sec' as const },
  { label: '1 MB/s', value: 1, unit: 'MBytes/sec' as const },
  { label: '2 MB/s', value: 2, unit: 'MBytes/sec' as const },
  { label: '5 MB/s', value: 5, unit: 'MBytes/sec' as const },
];

/**
 * `SpeedLimiterModal` matching FigCraft `06D` (`R06A_Modals_Add_Setup.png`).
 */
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

  useEffect(() => {
    if (!isOpen) return;
    setSpeedLimit(initialSettings?.speedLimit ? String(initialSettings.speedLimit) : '500');
    setUnit(initialSettings?.unit || 'KBytes/sec');
  }, [isOpen, initialSettings?.speedLimit, initialSettings?.unit]);

  const numericValue = parseFloat(speedLimit);
  const isValid = !Number.isNaN(numericValue) && numericValue > 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid) return;
    onApply({
      speedLimit: numericValue,
      unit,
      alwaysOnStartup: initialSettings?.alwaysOnStartup ?? false,
      enabled: true,
    });
    onClose();
  };

  return (
    <ModalDialog isOpen={isOpen} onClose={onClose} titleId="speed-limiter-title" maxWidthClass="w-[470px]">
      <div className="min-h-[57px] px-[18px] py-[14px] bg-[#18181B] border-b border-[#1E1E22] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-7 h-7 rounded-[7px] bg-[#451A03] border border-[#242429] flex items-center justify-center text-[#FBBF24] shrink-0">
            <Gauge size={14} strokeWidth={1.8} />
          </span>
          <h1 id="speed-limiter-title" className="text-[14px] font-semibold text-[#F4F4F5] truncate">
            {targetFileName
              ? `Speed Limiter — ${truncateFileName(targetFileName, 28)}`
              : 'Speed Limiter'}
          </h1>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="w-[26px] h-[26px] rounded-[6px] flex items-center justify-center text-[#8B8B94] hover:text-[#F4F4F5] hover:bg-[#27272D] shrink-0"
        >
          <X size={13} />
        </button>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="p-5 flex flex-col gap-3.5">
          {/* Maximum Speed Row */}
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="speed-limit-input" className="text-[12.5px] font-medium text-[#A1A1AA]">
              Maximum Speed
            </label>
            <div className="flex items-center gap-1.5">
              <input
                id="speed-limit-input"
                type="number"
                min={1}
                step="any"
                value={speedLimit}
                onChange={(e) => setSpeedLimit(e.target.value)}
                className="w-[86px] h-8 px-2.5 rounded-[8px] bg-[#141416] border border-[#3B82F6] font-mono text-[12.5px] text-[#F4F4F5] focus:outline-none"
              />
              <Select
                ariaLabel="Speed unit"
                value={unit}
                onChange={(val) => setUnit(val)}
                options={[
                  { value: 'KBytes/sec' as const, label: 'KB/s' },
                  { value: 'MBytes/sec' as const, label: 'MB/s' },
                ]}
                className="h-8 w-[84px]"
                align="right"
              />
            </div>
          </div>

          {/* Preset Pills (`32561`: solid `#2563EB` active, `#18181B` inactive) */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {SPEED_PRESETS.map((preset) => {
              const active = numericValue === preset.value && unit === preset.unit;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setSpeedLimit(String(preset.value));
                    setUnit(preset.unit);
                  }}
                  className={`h-[25px] px-2.5 rounded-[7px] border font-mono text-[11px] transition-colors ${
                    active
                      ? 'bg-[#2563EB] border-[#2563EB] text-white font-medium'
                      : 'bg-[#18181B] border-[#242429] text-[#A1A1AA] hover:border-[#34343D] hover:text-[#F4F4F5]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {/* Warning Box (`32561` Advisory) */}
          <div className="rounded-[10px] bg-[#451A03] border border-[#B45309] px-3 py-2.5 flex items-start gap-2.5 text-[12px] text-[#FDE68A]">
            <AlertTriangle size={14} className="text-[#FBBF24] shrink-0 mt-0.5" />
            <span>Maintaining at least 64 KB/s helps prevent remote server timeouts.</span>
          </div>
        </div>

        {/* Footer */}
        <div className="px-[18px] py-3 bg-[#18181B] border-t border-[#1E1E22] flex items-center justify-between gap-2">
          <div>
            {hasActiveLimit && (
              <button
                type="button"
                onClick={() => {
                  onApply(
                    {
                      speedLimit: 0,
                      unit: 'KBytes/sec',
                      alwaysOnStartup: false,
                      enabled: false,
                    },
                    true
                  );
                  onClose();
                }}
                className="rheow-btn-danger-soft h-8 px-3 text-[12px] font-medium"
              >
                Remove Limit
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rheow-btn-ghost h-8 px-3.5 text-[12px] font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!isValid}
              className="rheow-btn-primary h-8 px-3.5 text-[12px] font-medium flex items-center gap-1.5 disabled:opacity-45"
            >
              <Check size={13} />
              <span>Apply</span>
            </button>
          </div>
        </div>
      </form>
    </ModalDialog>
  );
};
