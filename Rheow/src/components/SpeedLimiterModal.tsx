import React, { useState, useEffect, useRef } from 'react';
import { AlertTriangle, Check, Gauge } from 'lucide-react';
import { truncateFileName } from '../utils/format';
import { Button } from './ui/Button';
import { ModalDialog, ModalFooter, ModalHeader } from './ui/ModalDialog';
import { Select } from './ui/Select';

export interface SpeedLimiterSettings {
  speedLimit: number;
  unit: 'KBytes/sec' | 'MBytes/sec';
  alwaysOnStartup: boolean;
  enabled: boolean;
}

export interface SpeedLimiterModalProps {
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

type SpeedLimiterModalBodyProps = Omit<SpeedLimiterModalProps, 'isOpen'>;

const SpeedLimiterModalBody: React.FC<SpeedLimiterModalBodyProps> = ({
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
    initialSettings?.unit ?? 'KBytes/sec'
  );
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => inputRef.current?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, []);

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

  const handleRemoveLimit = () => {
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
  };

  return (
    <>
      <ModalHeader
        title={
          targetFileName
            ? `Speed Limiter — ${truncateFileName(targetFileName, 30)}`
            : 'Speed Limiter'
        }
        titleId="speed-limiter-title"
        icon={<Gauge size={14} strokeWidth={1.8} />}
        iconTone="amber"
        onClose={onClose}
        className="py-[14px]"
      />

      <form onSubmit={handleSubmit} noValidate>
        <div className="p-5 flex flex-col gap-[14px]">
          <div className="flex items-center justify-between gap-3">
            <label
              htmlFor="speed-limit-input"
              className="text-[13px] font-medium leading-[18px] text-text-primary"
            >
              Maximum Speed
            </label>
            <div className="flex items-center gap-2">
              <input
                ref={inputRef}
                id="speed-limit-input"
                type="number"
                min={1}
                step="any"
                value={speedLimit}
                onChange={(e) => setSpeedLimit(e.target.value)}
                className="w-[88px] h-[34px] px-3 rounded-md bg-bg-canvas border border-accent-primary font-mono text-[12px] text-text-primary focus:outline-none tabular-nums select-text [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              />
              <Select
                ariaLabel="Speed unit"
                value={unit}
                onChange={(val) => setUnit(val)}
                options={[
                  { value: 'KBytes/sec' as const, label: 'KB/s' },
                  { value: 'MBytes/sec' as const, label: 'MB/s' },
                ]}
                className="h-[34px] w-[86px]"
                align="right"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {SPEED_PRESETS.map((preset) => {
              const active = numericValue === preset.value && unit === preset.unit;
              return (
                <button
                  key={preset.label}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setSpeedLimit(String(preset.value));
                    setUnit(preset.unit);
                  }}
                  className={`h-[25px] px-[9px] rounded-chip border font-mono text-[11px] font-normal inline-flex items-center transition-colors tabular-nums ${
                    active
                      ? 'bg-accent-blue border-transparent text-white'
                      : 'bg-bg-card border-border-default text-text-secondary hover:border-border-hover hover:text-text-primary'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="rounded-[10px] bg-surface-warning-subtle border border-border-warning-subtle p-3 flex items-start gap-2.5 text-[12px] font-medium leading-[16px] text-ink-warning-light min-h-[58px]">
            <AlertTriangle
              size={15}
              strokeWidth={1.8}
              className="text-ink-warning-bright shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span className="max-w-[366px]">
              Maintaining at least 64 KB/s helps prevent remote server timeouts.
            </span>
          </div>
        </div>

        <ModalFooter align="between">
          <div>
            {hasActiveLimit && (
              <Button variant="danger" size="md" onClick={handleRemoveLimit} className="px-3">
                Remove Limit
              </Button>
            )}
          </div>
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="md" onClick={onClose} className="px-3">
              Cancel
            </Button>
            <Button
              variant="primary"
              size="md"
              type="submit"
              disabled={!isValid}
              leftIcon={<Check size={13} strokeWidth={2} aria-hidden="true" />}
            >
              Apply Limit
            </Button>
          </div>
        </ModalFooter>
      </form>
    </>
  );
};

/**
 * `SpeedLimiterModal` matching FigCraft `06D` (`32235`).
 */
export const SpeedLimiterModal: React.FC<SpeedLimiterModalProps> = ({ isOpen, ...props }) => {
  if (!isOpen) return null;

  const resetKey = `${props.targetFileName ?? ''}|${String(props.initialSettings?.speedLimit ?? '')}|${props.initialSettings?.unit ?? ''}|${String(props.hasActiveLimit ?? false)}`;

  return (
    <ModalDialog
      isOpen={isOpen}
      onClose={props.onClose}
      titleId="speed-limiter-title"
      maxWidthClass="w-[470px]"
    >
      <SpeedLimiterModalBody key={resetKey} {...props} />
    </ModalDialog>
  );
};
