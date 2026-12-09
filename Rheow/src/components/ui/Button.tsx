import React from 'react';
import { Loader2 } from 'lucide-react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'outline' | 'danger' | 'icon';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'rheow-btn-primary disabled:bg-none disabled:bg-btn-primary-disabled-bg disabled:border-btn-primary-disabled-border disabled:text-btn-primary-disabled-text disabled:shadow-none',
  secondary:
    'rheow-btn-secondary disabled:opacity-45',
  ghost:
    'rheow-btn-ghost disabled:opacity-45',
  outline:
    'bg-transparent text-text-secondary border border-border-control hover:bg-bg-popover hover:text-text-primary hover:border-border-input rounded-md transition-colors disabled:opacity-45',
  danger:
    'rheow-btn-danger-soft disabled:opacity-45',
  icon:
    'bg-bg-canvas border border-border-control text-text-secondary hover:bg-bg-hover hover:text-text-primary hover:border-border-input transition-colors disabled:opacity-45',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-7 px-2.5 text-[12px] font-medium rounded-sm gap-1.5',
  md: 'h-8 pl-[11px] pr-[13px] text-[12px] font-medium rounded-md gap-1.5',
  lg: 'h-9 px-4 text-[13px] font-medium rounded-md gap-2',
};

const ICON_SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'w-[26px] h-[26px] p-0 rounded-sm border-transparent bg-transparent hover:bg-bg-hover hover:border-transparent',
  md: 'w-7 h-7 p-0 rounded-sm',
  lg: 'w-8 h-8 p-0 rounded-md',
};

/**
 * Canonical Mintify Bites Button matching FigCraft Page 10 & 11 (`btn/*`, `ib/*`, `bulk/*`).
 */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'secondary',
      size = 'md',
      loading = false,
      disabled = false,
      leftIcon,
      rightIcon,
      type = 'button',
      className = '',
      children,
      ...rest
    },
    ref
  ) => {
    const isDisabled = disabled || loading;
    const sizeClasses = variant === 'icon' ? ICON_SIZE_CLASSES[size] : SIZE_CLASSES[size];

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        className={`inline-flex items-center justify-center whitespace-nowrap select-none shrink-0 ${VARIANT_CLASSES[variant]} ${sizeClasses} ${className}`}
        {...rest}
      >
        {loading ? (
          <Loader2 size={13} strokeWidth={2} className="animate-spin shrink-0" aria-hidden="true" />
        ) : (
          leftIcon
        )}
        {children}
        {!loading && rightIcon}
      </button>
    );
  }
);

Button.displayName = 'Button';
