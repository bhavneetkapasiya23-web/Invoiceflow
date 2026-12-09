import { useId } from 'react';
import { Check, Minus } from 'lucide-react';

export interface GlassCheckboxProps {
  checked: boolean;
  indeterminate?: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  ariaLabel?: string;
  disabled?: boolean;
}

export function GlassCheckbox({
  checked,
  indeterminate = false,
  onChange,
  label,
  ariaLabel,
  disabled = false,
}: GlassCheckboxProps) {
  const id = useId();
  const active = checked || indeterminate;

  return (
    <label
      htmlFor={id}
      className={`inline-flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center gap-2.5 select-none ${
        disabled ? 'pointer-events-none opacity-50' : ''
      }`}
    >
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        aria-label={ariaLabel ?? label}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-accent-600 peer-focus-visible:ring-offset-2 ${
          active
            ? 'border-accent-600 bg-accent-600 text-white shadow-sm'
            : 'border-slate-300/90 bg-white/75 text-transparent hover:border-slate-400'
        }`}
      >
        {indeterminate ? (
          <Minus className="h-3.5 w-3.5 stroke-[2.5]" />
        ) : (
          <Check className="h-3.5 w-3.5 stroke-[2.5]" />
        )}
      </span>
      {label ? <span className="text-sm font-medium text-slate-700">{label}</span> : null}
    </label>
  );
}
