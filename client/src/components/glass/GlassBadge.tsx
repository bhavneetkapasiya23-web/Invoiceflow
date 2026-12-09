import React from 'react';
import { InvoiceStatus } from '../../types';

export type GlassBadgeTone = 'neutral' | 'accent' | 'sage' | 'amber' | 'rose' | 'muted';

export interface GlassBadgeProps {
  children: React.ReactNode;
  tone?: GlassBadgeTone;
  className?: string;
}

const toneClasses: Record<GlassBadgeTone, string> = {
  neutral: 'bg-slate-100/85 text-slate-700 border-slate-200/90',
  accent: 'bg-accent-50/90 text-accent-700 border-accent-200/85',
  sage: 'bg-sage-50/90 text-sage-700 border-sage-200/90',
  amber: 'bg-ambermuted-50/90 text-ambermuted-700 border-ambermuted-200/90',
  rose: 'bg-rosemuted-50/90 text-rosemuted-700 border-rosemuted-200/90',
  muted: 'bg-slate-100/70 text-slate-500 border-slate-200/80 line-through decoration-slate-400/70',
};

export function GlassBadge({ children, tone = 'neutral', className = '' }: GlassBadgeProps) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] backdrop-blur-sm ${toneClasses[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

const STATUS_META: Record<InvoiceStatus, { label: string; tone: GlassBadgeTone }> = {
  DRAFT: { label: 'Draft', tone: 'neutral' },
  SENT: { label: 'Sent', tone: 'accent' },
  PARTIALLY_PAID: { label: 'Partially paid', tone: 'amber' },
  PAID: { label: 'Paid', tone: 'sage' },
  OVERDUE: { label: 'Overdue', tone: 'rose' },
  VOID: { label: 'Void', tone: 'muted' },
};

export function InvoiceStatusBadge({
  status,
  className = '',
}: {
  status: InvoiceStatus;
  className?: string;
}) {
  const meta = STATUS_META[status];
  return (
    <GlassBadge tone={meta.tone} className={className}>
      {meta.label}
    </GlassBadge>
  );
}
