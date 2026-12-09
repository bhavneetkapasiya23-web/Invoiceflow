import React from 'react';
import { motion, useReducedMotion, type HTMLMotionProps } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { GLASS_SPRING } from './GlassCard';

export type GlassButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type GlassButtonSize = 'sm' | 'md' | 'lg';

export interface GlassButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  children: React.ReactNode;
  variant?: GlassButtonVariant;
  size?: GlassButtonSize;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  fullWidth?: boolean;
}

const variantClasses: Record<GlassButtonVariant, string> = {
  primary:
    'bg-accent-600 text-white border border-accent-500/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_8px_20px_rgba(59,75,168,0.24)] hover:bg-accent-700',
  secondary:
    'glass-surface text-slate-800 hover:bg-white/70',
  ghost:
    'bg-transparent border border-transparent text-slate-600 hover:bg-white/55 hover:text-slate-900',
  danger:
    'bg-rosemuted-50/90 text-rosemuted-700 border border-rosemuted-200/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] hover:bg-rosemuted-50',
};

const sizeClasses: Record<GlassButtonSize, string> = {
  sm: 'min-h-[38px] px-3.5 py-2 text-xs gap-1.5 rounded-glass-sm',
  md: 'min-h-[44px] px-4 py-2.5 text-sm gap-2 rounded-glass-sm',
  lg: 'min-h-[48px] px-5 py-3 text-sm gap-2 rounded-glass',
};

export const GlassButton = React.forwardRef<HTMLButtonElement, GlassButtonProps>(
  function GlassButton(
    {
      children,
      variant = 'secondary',
      size = 'md',
      loading = false,
      disabled,
      leftIcon,
      rightIcon,
      fullWidth = false,
      className = '',
      type = 'button',
      ...rest
    },
    ref,
  ) {
    const prefersReducedMotion = useReducedMotion();
    const isDisabled = Boolean(disabled || loading);
    const variantClass = variantClasses[variant as GlassButtonVariant];
    const sizeClass = sizeClasses[size as GlassButtonSize];

    return (
      <motion.button
        ref={ref}
        type={type}
        disabled={isDisabled}
        whileHover={isDisabled || prefersReducedMotion ? undefined : { scale: 1.02 }}
        whileTap={isDisabled || prefersReducedMotion ? undefined : { scale: 0.97 }}
        transition={GLASS_SPRING}
        className={`inline-flex items-center justify-center font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-600 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 ${variantClass} ${sizeClass} ${fullWidth ? 'w-full' : ''} ${className}`}
        {...rest}
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
        ) : leftIcon ? (
          <span className="shrink-0" aria-hidden="true">
            {leftIcon}
          </span>
        ) : null}
        <span>{children}</span>
        {!loading && rightIcon ? (
          <span className="shrink-0" aria-hidden="true">
            {rightIcon}
          </span>
        ) : null}
      </motion.button>
    );
  },
);