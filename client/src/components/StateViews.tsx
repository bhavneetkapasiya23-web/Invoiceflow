import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { formatINR } from '../utils/format';
import { GLASS_SPRING, GlassButton, GlassCard } from './glass';

export function PageTransition({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={prefersReducedMotion ? { duration: 0 } : { ...GLASS_SPRING, stiffness: 280, damping: 26 }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function AnimatedCurrency({
  paise,
  className = '',
}: {
  paise: number;
  className?: string;
}) {
  const prefersReducedMotion = useReducedMotion();
  const [displayValue, setDisplayValue] = useState(prefersReducedMotion ? paise : 0);

  useEffect(() => {
    if (prefersReducedMotion) {
      setDisplayValue(paise);
      return;
    }
    const startVal = displayValue;
    const diff = paise - startVal;
    if (diff === 0) return;

    const duration = 520;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      // Ease out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(Math.round(startVal + diff * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paise, prefersReducedMotion]);

  return <span className={`tabular-money ${className}`}>{formatINR(displayValue)}</span>;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <GlassCard variant="glass" padding="lg" className="text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-glass bg-white/80 text-slate-500 shadow-sm border border-white/90">
        {icon}
      </div>
      <h3 className="mt-4 text-base font-semibold text-slate-900">{title}</h3>
      <p className="mx-auto mt-1.5 max-w-sm text-sm text-slate-600">{description}</p>
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
    </GlassCard>
  );
}

export function ErrorState({
  title = 'Unable to load data',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <GlassCard variant="strong" padding="lg" className="text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-glass bg-rosemuted-50 text-rosemuted-700 border border-rosemuted-200">
        <AlertCircle className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="mt-4 text-base font-semibold text-slate-900">{title}</h3>
      <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">{message}</p>
      {onRetry ? (
        <div className="mt-5 flex justify-center">
          <GlassButton
            variant="secondary"
            leftIcon={<RefreshCw className="h-4 w-4" />}
            onClick={onRetry}
          >
            Try again
          </GlassButton>
        </div>
      ) : null}
    </GlassCard>
  );
}
