import React from 'react';
import { motion } from 'motion/react';
import { resolveMotionTransition, springSwitch } from '../../utils/motion';

export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  ariaLabel?: string;
  id?: string;
  className?: string;
}

/**
 * Canonical 36x20px Mintify Bites Switch matching FigCraft `05A` & `03B`:
 * - Active track: `bg-accent-blue` (`#2563EB`), border transparent
 * - Inactive track: `bg-bg-muted` (`#232329`), `1px solid border-border-default` (`#242429`)
 * - Knob: exact `16x16px` white pill (`x=2` off, `x=18` on, `y=2`) with `/apple-design` springSwitch
 */
export const Switch: React.FC<SwitchProps> = ({
  checked,
  onChange,
  disabled = false,
  ariaLabel,
  id,
  className = '',
}) => {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-150 select-none ${
        checked
          ? 'bg-accent-blue border-transparent'
          : 'bg-bg-muted border-border-default'
      } ${disabled ? 'opacity-50' : ''} ${className}`}
    >
      <motion.span
        initial={false}
        animate={{ x: checked ? 17 : 1 }}
        transition={resolveMotionTransition(springSwitch)}
        className="pointer-events-none block h-4 w-4 rounded-full bg-white shadow-sm"
      />
    </button>
  );
};
