import React from 'react';
import { motion } from 'motion/react';
import { APPLE_SNAPPY } from '../../utils/motion';

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  id?: string;
  ariaLabel?: string;
  tone?: 'blue' | 'emerald';
}

export const Switch: React.FC<SwitchProps> = ({
  checked,
  onChange,
  disabled = false,
  id,
  ariaLabel,
  tone = 'blue',
}) => {
  const activeBg = tone === 'emerald' ? 'bg-[#10B981]' : 'bg-[#2563EB]';

  return (
    <label
      className={`relative inline-flex items-center justify-center w-[38px] h-[22px] shrink-0 ${
        disabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'
      }`}
    >
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        aria-label={ariaLabel}
        onChange={(e) => onChange(e.target.checked)}
        className="sr-only peer"
      />
      <span
        className={`w-[36px] h-[20px] rounded-full transition-colors duration-200 peer-focus-visible:ring-2 peer-focus-visible:ring-[#2563EB]/50 flex items-center px-[2px] ${
          checked ? activeBg : 'bg-[#3F3F46]'
        }`}
      >
        <motion.span
          layout
          transition={APPLE_SNAPPY}
          className={`block w-4 h-4 rounded-full bg-white shadow-xs ${
            checked ? 'translate-x-4' : 'translate-x-0'
          }`}
        />
      </span>
    </label>
  );
};
