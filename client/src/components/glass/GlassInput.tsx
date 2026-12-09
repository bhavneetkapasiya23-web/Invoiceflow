import React, { useId } from 'react';

export interface GlassInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  leftSlot?: React.ReactNode;
  rightSlot?: React.ReactNode;
  containerClassName?: string;
}

export const GlassInput = React.forwardRef<HTMLInputElement, GlassInputProps>(
  function GlassInput(
    {
      label,
      hint,
      error,
      leftSlot,
      rightSlot,
      id,
      className = '',
      containerClassName = '',
      ...rest
    },
    ref,
  ) {
    const autoId = useId();
    const inputId = id ?? autoId;
    const errorId = `${inputId}-error`;
    const hintId = `${inputId}-hint`;

    return (
      <div className={`space-y-1.5 ${containerClassName}`}>
        {label ? (
          <label htmlFor={inputId} className="block text-sm font-medium text-slate-700">
            {label}
          </label>
        ) : null}
        <div className="relative flex items-center">
          {leftSlot ? (
            <div className="pointer-events-none absolute left-3.5 flex items-center text-slate-400">
              {leftSlot}
            </div>
          ) : null}
          <input
            ref={ref}
            id={inputId}
            aria-invalid={error ? 'true' : undefined}
            aria-describedby={error ? errorId : hint ? hintId : undefined}
            className={`min-h-[44px] w-full rounded-glass-sm border bg-white/65 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] backdrop-blur-md transition-colors focus:border-accent-600 focus:bg-white/90 focus:outline-none focus:ring-2 focus:ring-accent-600/20 disabled:cursor-not-allowed disabled:opacity-60 ${
              error ? 'border-rosemuted-700/60 focus:border-rosemuted-700 focus:ring-rosemuted-700/15' : 'border-slate-300/75'
            } ${leftSlot ? 'pl-10' : ''} ${rightSlot ? 'pr-10' : ''} ${className}`}
            {...rest}
          />
          {rightSlot ? (
            <div className="absolute right-2.5 flex items-center">{rightSlot}</div>
          ) : null}
        </div>
        {error ? (
          <p id={errorId} role="alert" className="text-xs font-medium text-rosemuted-700">
            {error}
          </p>
        ) : hint ? (
          <p id={hintId} className="text-xs text-slate-400">
            {hint}
          </p>
        ) : null}
      </div>
    );
  },
);

export interface GlassTextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: string;
  error?: string;
  containerClassName?: string;
}

export const GlassTextarea = React.forwardRef<HTMLTextAreaElement, GlassTextareaProps>(
  function GlassTextarea(
    { label, hint, error, id, className = '', containerClassName = '', rows = 3, ...rest },
    ref,
  ) {
    const autoId = useId();
    const textareaId = id ?? autoId;
    const errorId = `${textareaId}-error`;

    return (
      <div className={`space-y-1.5 ${containerClassName}`}>
        {label ? (
          <label htmlFor={textareaId} className="block text-sm font-medium text-slate-700">
            {label}
          </label>
        ) : null}
        <textarea
          ref={ref}
          id={textareaId}
          rows={rows}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? errorId : undefined}
          className={`w-full rounded-glass-sm border bg-white/65 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] backdrop-blur-md transition-colors focus:border-accent-600 focus:bg-white/90 focus:outline-none focus:ring-2 focus:ring-accent-600/20 disabled:cursor-not-allowed disabled:opacity-60 ${
            error ? 'border-rosemuted-700/60' : 'border-slate-300/75'
          } ${className}`}
          {...rest}
        />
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
