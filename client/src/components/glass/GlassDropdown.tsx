import React, { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { GLASS_SPRING } from './GlassCard';

export interface GlassDropdownItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  danger?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

export interface GlassDropdownProps {
  trigger: (props: {
    open: boolean;
    toggle: () => void;
    ariaProps: {
      'aria-haspopup': 'menu';
      'aria-expanded': boolean;
      'aria-controls': string;
    };
  }) => React.ReactNode;
  items?: GlassDropdownItem[];
  content?: (close: () => void) => React.ReactNode;
  align?: 'left' | 'right';
  widthClass?: string;
}

export function GlassDropdown({
  trigger,
  items,
  content,
  align = 'right',
  widthClass = 'min-w-[196px]',
}: GlassDropdownProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative inline-flex">
      {trigger({
        open,
        toggle: () => setOpen((v) => !v),
        ariaProps: {
          'aria-haspopup': 'menu',
          'aria-expanded': open,
          'aria-controls': menuId,
        },
      })}

      <AnimatePresence>
        {open ? (
          <motion.div
            id={menuId}
            role={items ? 'menu' : undefined}
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.96 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.97 }}
            transition={prefersReducedMotion ? { duration: 0.1 } : GLASS_SPRING}
            style={{ transformOrigin: align === 'right' ? 'top right' : 'top left' }}
            className={`glass-surface-strong absolute top-full z-40 mt-2 rounded-glass p-1.5 shadow-glass-elevated ${widthClass} ${
              align === 'right' ? 'right-0' : 'left-0'
            }`}
          >
            {content
              ? content(() => setOpen(false))
              : (items ?? []).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    disabled={item.disabled}
                    onClick={() => {
                      setOpen(false);
                      item.onSelect();
                    }}
                    className={`flex min-h-[38px] w-full items-center gap-2.5 rounded-glass-sm px-3 py-2 text-left text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-45 ${
                      item.danger
                        ? 'text-rosemuted-700 hover:bg-rosemuted-50/90'
                        : 'text-slate-700 hover:bg-white/80 hover:text-slate-900'
                    }`}
                  >
                    {item.icon ? (
                      <span className="shrink-0 opacity-80" aria-hidden="true">
                        {item.icon}
                      </span>
                    ) : null}
                    <span className="truncate">{item.label}</span>
                  </button>
                ))}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
