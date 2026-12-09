import React, { useId } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { GLASS_SPRING } from './GlassCard';

export interface GlassTabItem<T extends string = string> {
  value: T;
  label: string;
  count?: number;
  icon?: React.ReactNode;
}

export interface GlassTabsProps<T extends string = string> {
  items: Array<GlassTabItem<T>>;
  value: T;
  onChange: (value: T) => void;
  layoutId?: string;
  ariaLabel?: string;
  size?: 'sm' | 'md';
  className?: string;
}

export function GlassTabs<T extends string = string>({
  items,
  value,
  onChange,
  layoutId,
  ariaLabel = 'Tabs',
  size = 'md',
  className = '',
}: GlassTabsProps<T>) {
  const autoId = useId();
  const indicatorId = layoutId ?? `glass-tab-lens-${autoId}`;
  const prefersReducedMotion = useReducedMotion();

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`glass-surface inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-glass p-1 ${className}`}
    >
      {items.map((item) => {
        const selected = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(item.value)}
            className={`relative inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-glass-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-600 ${
              size === 'sm' ? 'min-h-[36px] px-3 py-1.5 text-xs' : 'min-h-[40px] px-3.5 py-2 text-sm'
            } ${selected ? 'text-slate-900' : 'text-slate-600 hover:text-slate-900'}`}
          >
            {selected ? (
              <motion.span
                layoutId={indicatorId}
                transition={prefersReducedMotion ? { duration: 0 } : GLASS_SPRING}
                className="absolute inset-0 rounded-glass-sm border border-white/90 bg-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,1),0_4px_14px_rgba(30,41,59,0.08)]"
                aria-hidden="true"
              />
            ) : null}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {item.icon ? <span aria-hidden="true">{item.icon}</span> : null}
              <span>{item.label}</span>
              {typeof item.count === 'number' ? (
                <span
                  className={`tabular-money text-xs ${
                    selected ? 'text-accent-600 font-semibold' : 'text-slate-400'
                  }`}
                >
                  {item.count}
                </span>
              ) : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}
