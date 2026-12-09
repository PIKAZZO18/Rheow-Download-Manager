import React, { useId } from 'react';
import { Check, Minus } from 'lucide-react';

export interface CheckboxProps {
  checked: boolean;
  indeterminate?: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  label?: React.ReactNode;
  ariaLabel?: string;
  id?: string;
  className?: string;
  /** Stop pointer/click bubbling when placed inside clickable table rows. */
  stopPropagation?: boolean;
}

/**
 * Canonical 16x16px rounded-[4px] Checkbox matching FigCraft `01A` Multi-Select,
 * Dashboard table rows, and `06I` Delete Confirmation (`Checkbox` 24x24 hit box).
 */
export const Checkbox: React.FC<CheckboxProps> = ({
  checked,
  indeterminate = false,
  onChange,
  disabled = false,
  label,
  ariaLabel,
  id,
  className = '',
  stopPropagation = false,
}) => {
  const generatedLabelId = useId();
  const isFilled = checked || indeterminate;

  const handleToggle = (e: React.MouseEvent | React.KeyboardEvent) => {
    if (stopPropagation) e.stopPropagation();
    if (disabled) return;
    onChange(!checked);
  };

  const box = (
    <button
      id={id}
      type="button"
      role="checkbox"
      aria-checked={indeterminate ? 'mixed' : checked}
      aria-label={ariaLabel}
      aria-labelledby={label && !ariaLabel ? generatedLabelId : undefined}
      disabled={disabled}
      onClick={handleToggle}
      onKeyDown={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          handleToggle(e);
        }
      }}
      className={`w-4 h-4 rounded-xs border-[1.2px] inline-flex items-center justify-center shrink-0 transition-colors select-none ${
        isFilled
          ? 'bg-accent-blue border-accent-primary text-white'
          : 'bg-transparent border-border-input hover:border-text-secondary text-transparent'
      } ${disabled ? 'opacity-45' : ''} ${!label ? className : ''}`}
    >
      {indeterminate ? (
        <Minus size={11} strokeWidth={2.6} aria-hidden="true" />
      ) : checked ? (
        <Check size={11} strokeWidth={2.6} aria-hidden="true" />
      ) : null}
    </button>
  );

  if (!label) return box;

  return (
    <label
      htmlFor={id}
      onClick={(e) => {
        if (stopPropagation) e.stopPropagation();
      }}
      className={`inline-flex items-center gap-2 text-[12px] text-text-primary select-none ${
        disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
      } ${className}`}
    >
      {box}
      <span id={generatedLabelId}>{label}</span>
    </label>
  );
};
