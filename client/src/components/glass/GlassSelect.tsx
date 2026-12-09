import React, { useId } from 'react';
import { ChevronDown } from 'lucide-react';

export interface GlassSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface GlassSelectProps extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'children'> {
  label?: string;
  hint?: string;
  error?: string;
  options: GlassSelectOption[];
  placeholder?: string;
  containerClassName?: string;
}

export const GlassSelect = React.forwardRef<HTMLSelectElement, GlassSelectProps>(
  function GlassSelect(
    {
      label,
      hint,
      error,
      options,
      placeholder,
      id,
      className = '',
      containerClassName = '',
      ...rest
    },
    ref,
  ) {
    const autoId = useId();
    const selectId = id ?? autoId;
    const errorId = `${selectId}-error`;

    return (
      <div className={`space-y-1.5 ${containerClassName}`}>
        {label ? (
          <label htmlFor={selectId} className="block text-sm font-medium text-slate-700">
            {label}
          </label>
        ) : null}
        <div className="relative">
          <select
            ref={ref}
            id={selectId}
            aria-invalid={error ? 'true' : undefined}
            aria-describedby={error ? errorId : undefined}
            className={`min-h-[44px] w-full appearance-none rounded-glass-sm border bg-white/65 pl-3.5 pr-9 py-2.5 text-sm text-slate-900 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] backdrop-blur-md transition-colors focus:border-accent-600 focus:bg-white/90 focus:outline-none focus:ring-2 focus:ring-accent-600/20 disabled:cursor-not-allowed disabled:opacity-60 ${
              error ? 'border-rosemuted-700/60' : 'border-slate-300/75'
            } ${className}`}
            {...rest}
          >
            {placeholder ? <option value="">{placeholder}</option> : null}
            {options.map((opt) => (
              <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                {opt.label}
              </option>
            ))}
          </select>
          <ChevronDown
            aria-hidden="true"
            className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
          />
        </div>
        {error ? (
          <p id={errorId} role="alert" className="text-xs font-medium text-rosemuted-700">
            {error}
          </p>
        ) : hint ? (
          <p className="text-xs text-slate-400">{hint}</p>
        ) : null}
      </div>
    );
  },
);
