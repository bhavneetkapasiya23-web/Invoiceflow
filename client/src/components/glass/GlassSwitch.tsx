import { useId } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { GLASS_SPRING } from './GlassCard';

export interface GlassSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  description?: string;
  ariaLabel?: string;
  disabled?: boolean;
  id?: string;
}

export function GlassSwitch({
  checked,
  onChange,
  label,
  description,
  ariaLabel,
  disabled = false,
  id,
}: GlassSwitchProps) {
  const autoId = useId();
  const switchId = id ?? autoId;
  const prefersReducedMotion = useReducedMotion();

  return (
    <div className="inline-flex items-center gap-3">
      <button
        id={switchId}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className="group relative inline-flex h-11 w-12 shrink-0 items-center justify-center focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span
          className={`flex h-6 w-11 items-center rounded-full border p-0.5 transition-colors group-focus-visible:ring-2 group-focus-visible:ring-accent-600 group-focus-visible:ring-offset-2 ${
            checked
              ? 'border-accent-500/80 bg-accent-600 shadow-[inset_0_1px_2px_rgba(0,0,0,0.12)]'
              : 'border-slate-300/80 bg-white/75 shadow-[inset_0_1px_2px_rgba(15,23,42,0.06)]'
          }`}
        >
          <motion.span
            layout
            transition={prefersReducedMotion ? { duration: 0 } : GLASS_SPRING}
            className={`h-5 w-5 rounded-full bg-white shadow-sm ${checked ? 'ml-auto' : 'mr-auto'}`}
          />
        </span>
      </button>
      {label || description ? (
        <label htmlFor={switchId} className="cursor-pointer select-none">
          {label ? <span className="block text-sm font-medium text-slate-800">{label}</span> : null}
          {description ? <span className="block text-xs text-slate-500">{description}</span> : null}
        </label>
      ) : null}
    </div>
  );
}
