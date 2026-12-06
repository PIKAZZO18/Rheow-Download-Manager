import React from 'react';
import { motion } from 'motion/react';
import { springSwitch } from '../../utils/motion';

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  ariaLabel?: string;
}

/**
 * 36x20px Mintify Bites Switch with Apple spring thumb physics.
 */
export const Switch: React.FC<SwitchProps> = ({
  checked,
  onChange,
  disabled = false,
  ariaLabel,
}) => {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border p-0.5 transition-colors duration-150 ${
        checked
          ? 'bg-[#2563EB] border-[#3B82F6]'
          : 'bg-[#27272A] border-[#3F3F46]'
      } ${disabled ? 'opacity-50' : ''}`}
    >
      <motion.span
        layout
        transition={springSwitch}
        className={`pointer-events-none block h-3.5 w-3.5 rounded-full bg-white shadow-sm ${
          checked ? 'ml-auto' : 'mr-auto'
        }`}
      />
    </button>
  );
};
