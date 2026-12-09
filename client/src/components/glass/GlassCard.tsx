import React from 'react';
import { motion, useReducedMotion, type HTMLMotionProps } from 'framer-motion';
import { useSupportsSvgBackdropFilter } from './LiquidGlassFilter';

export type GlassCardVariant = 'glass' | 'strong' | 'paper' | 'subtle';

export interface GlassCardProps extends Omit<HTMLMotionProps<'div'>, 'children'> {
  children: React.ReactNode;
  variant?: GlassCardVariant;
  refract?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  animateEntrance?: boolean;
  entranceDelay?: number;
}

const paddingClasses: Record<NonNullable<GlassCardProps['padding']>, string> = {
  none: '',
  sm: 'p-4',
  md: 'p-5 sm:p-6',
  lg: 'p-6 sm:p-8',
};

export const GLASS_SPRING = {
  type: 'spring' as const,
  stiffness: 260,
  damping: 22,
};

export function GlassCard({
  children,
  variant = 'glass',
  refract = false,
  padding = 'md',
  animateEntrance = false,
  entranceDelay = 0,
  className = '',
  ...rest
}: GlassCardProps) {
  const prefersReducedMotion = useReducedMotion();
  const supportsRefract = useSupportsSvgBackdropFilter();

  const surfaceClass =
    variant === 'paper'
      ? 'glass-paper'
      : variant === 'strong'
        ? 'glass-surface-strong'
        : variant === 'subtle'
          ? 'bg-white/60 border border-white/75 shadow-sm'
          : refract && supportsRefract
            ? 'glass-surface-refract'
            : 'glass-surface';

  const motionProps =
    animateEntrance && !prefersReducedMotion
      ? {
          initial: { opacity: 0, y: 12 },
          animate: { opacity: 1, y: 0 },
          transition: { ...GLASS_SPRING, delay: entranceDelay },
        }
      : {};

  return (
    <motion.div
      {...motionProps}
      className={`rounded-glass ${surfaceClass} ${paddingClasses[padding]} ${className}`}
      {...rest}
    >
      {children}
    </motion.div>
  );
}
