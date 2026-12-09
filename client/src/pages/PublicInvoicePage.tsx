import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  CreditCard,
  Download,
  Lock,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { getPublicInvoiceApi, payPublicInvoiceApi } from '../api/public';
import {
  GlassBackdrop,
  GlassBadge,
  GlassButton,
  GlassCard,
  GlassDialog,
  GlassSkeleton,
  InvoiceStatusBadge,
  useToast,
} from '../components/glass';
import { ErrorState, PageTransition } from '../components/StateViews';
import { PaymentMethod } from '../types';
import { formatDate, formatINR } from '../utils/format';

const PAYMENT_OPTIONS: Array<{
  value: PaymentMethod;
  label: string;
  hint: string;
  icon: typeof Smartphone;
}> = [
  {
    value: 'upi',
    label: 'UPI / QR Instant Pay',
    hint: 'GPay, PhonePe, Paytm, BHIM — zero surcharge',
    icon: Smartphone,
  },
  {
    value: 'stripe',
    label: 'Credit or Debit Card',
    hint: 'Visa, Mastercard, RuPay via 256-bit checkout',
    icon: CreditCard,
  },
  {
    value: 'bank_transfer',
    label: 'NetBanking / IMPS',
    hint: 'Instant transfer from all major Indian banks',
    icon: Building2,
  },
];

export function PublicInvoicePage() {
  const { token } = useParams<{ token: string }>();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [payDialogOpen, setPayDialogOpen] = useState(false);
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod>('upi');

  const invoiceQuery = useQuery({
    queryKey: ['public-invoice', token],
    queryFn: () => getPublicInvoiceApi(token ?? ''),
    enabled: Boolean(token),
    retry: false,
  });

  const payMutation = useMutation({
    mutationFn: () => payPublicInvoiceApi(token ?? '', selectedMethod),
    onSuccess: (updated) => {
      queryClient.setQueryData(['public-invoice', token], updated);
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setPayDialogOpen(false);
      toast({
        tone: 'success',
        title: 'Payment successful',
        description: `Thank you! Invoice ${updated.number} is now marked as paid.`,
      });
    },
    onError: (err) => {
      toast({
        tone: 'error',
        title: 'Payment could not be completed',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    },
  });

  const invoice = invoiceQuery.data;
  const canPay =
    invoice &&
    invoice.balanceDue > 0 &&
    invoice.status !== 'PAID' &&
    invoice.status !== 'VOID';

  return (
    <div className="relative min-h-screen w-full overflow-x-clip">
      <GlassBackdrop />

      <main className="relative z-10 mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-10">
        {invoiceQuery.isLoading ? (
          <div className="space-y-4">
            <GlassCard variant="glass" padding="md">
              <GlassSkeleton className="h-8 w-56" />
              <GlassSkeleton className="mt-3 h-4 w-40" />
            </GlassCard>
            <GlassCard variant="strong" padding="lg">
              <GlassSkeleton className="h-64 w-full" />
            </GlassCard>
          </div>
        ) : invoiceQuery.isError || !invoice ? (
          <div className="mx-auto max-w-lg pt-12">
            <ErrorState
              title="Invoice link unavailable"
              message={
                invoiceQuery.error instanceof Error
                  ? invoiceQuery.error.message
                  : 'We could not locate this invoice. Check the link with the sender.'
              }
            />
            <div className="mt-6 text-center">
              <Link
                to="/dashboard"
                className="text-xs font-medium text-accent-700 hover:underline"
              >
                Return to InvoiceFlow workspace
              </Link>
            </div>
          </div>
        ) : (
          <PageTransition className="space-y-5">
            {/* Top Glass Action Header */}
            <GlassCard
              variant="glass"
              refract
              padding="md"
              className="no-print flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-center gap-3 min-w-0">
                {invoice.business.logoUrl ? (
                  <img
                    src={invoice.business.logoUrl}
                    alt={invoice.business.businessName ?? 'Business logo'}
                    className="h-11 w-11 shrink-0 rounded-glass-sm border border-white/80 bg-white object-contain p-1"
                  />
                ) : (
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-glass-sm bg-accent-600 text-sm font-bold text-white shadow-sm">
                    {(invoice.business.businessName || invoice.business.name)
                      .slice(0, 2)
                      .toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="truncate text-base font-bold text-slate-900">
                      {invoice.business.businessName ?? invoice.business.name}
                    </h1>
                    <InvoiceStatusBadge status={invoice.status} />
                  </div>
                  <p className="text-xs text-slate-500">
                    Invoice <span className="font-mono font-semibold">{invoice.number}</span> ·
                    Due {formatDate(invoice.dueDate)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <GlassButton
                  variant="secondary"
                  size="sm"
                  leftIcon={<Download className="h-4 w-4" />}
                  onClick={() => window.print()}
                >
                  Download PDF
                </GlassButton>
                {canPay ? (
                  <GlassButton
                    variant="primary"
                    size="sm"
                    leftIcon={<CreditCard className="h-4 w-4" />}
                    onClick={() => setPayDialogOpen(true)}
                  >
                    Pay now {formatINR(invoice.balanceDue)}
                  </GlassButton>
                ) : null}
              </div>
            </GlassCard>

            {/* Status Banners */}
            {invoice.status === 'PAID' ? (
              <div
                role="status"
                className="flex items-center justify-between gap-3 rounded-glass border border-sage-200 bg-sage-50/90 px-5 py-3.5 text-sm text-sage-800 backdrop-blur-md"
              >
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-sage-600" />
                  <div>
                    <p className="font-semibold">Payment received in full</p>
                    <p className="text-xs text-sage-700">
                      Settled on {invoice.paidAt ? formatDate(invoice.paidAt) : 'record'}. Thank
                      you for your business.
                    </p>
                  </div>
                </div>
                <GlassBadge tone="sage">Paid</GlassBadge>
              </div>
            ) : invoice.status === 'OVERDUE' ? (
              <div
                role="alert"
                className="flex flex-col gap-3 rounded-glass border border-rosemuted-200 bg-rosemuted-50/90 px-5 py-3.5 text-sm text-rosemuted-800 backdrop-blur-md sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-2.5">
                  <AlertTriangle className="h-5 w-5 shrink-0 text-rosemuted-600" />
                  <div>
                    <p className="font-semibold">This invoice is overdue</p>
                    <p className="text-xs text-rosemuted-700">
                      Payment of{' '}
                      <strong className="tabular-money">{formatINR(invoice.balanceDue)}</strong>{' '}
                      was due on {formatDate(invoice.dueDate)}.
                    </p>
                  </div>
                </div>
                {canPay ? (
                  <GlassButton
                    variant="primary"
                    size="sm"
                    onClick={() => setPayDialogOpen(true)}
                  >
                    Settle now
                  </GlassButton>
                ) : null}
              </div>
            ) : invoice.status === 'PARTIALLY_PAID' ? (
              <div
                role="status"
                className="flex items-center justify-between gap-3 rounded-glass border border-ambermuted-200 bg-ambermuted-50/90 px-5 py-3.5 text-sm text-ambermuted-800 backdrop-blur-md"
              >
                <div>
                  <p className="font-semibold">Partial payment recorded</p>
                  <p className="text-xs text-ambermuted-700">
                    Paid {formatINR(invoice.amountPaid)} of {formatINR(invoice.total)} · Remaining
                    balance{' '}
                    <strong className="tabular-money">{formatINR(invoice.balanceDue)}</strong>.
                  </p>
                </div>
              </div>
            ) : invoice.status === 'VOID' ? (
              <div
                role="status"
                className="rounded-glass border border-slate-200 bg-white/75 px-5 py-3.5 text-sm text-slate-600"
              >
                This invoice has been voided by the issuer and requires no payment.
              </div>
            ) : null}

            {/* Crisp Invoice Paper Sheet */}
            <article className="glass-paper relative overflow-hidden rounded-glass p-6 sm:p-10">
              {invoice.status === 'PAID' ? (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute right-8 top-8 -rotate-12 rounded-xl border-4 border-sage-500/25 px-4 py-1 text-2xl font-black tracking-widest text-sage-600/25"
                >
                  PAID
                </div>
              ) : null}

              {/* Header */}
              <div className="flex flex-col justify-between gap-6 border-b border-slate-200 pb-6 sm:flex-row">
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-accent-700">
                    Tax Invoice
                  </p>
                  <h2 className="mt-1 font-mono text-2xl font-bold text-slate-900">
                    {invoice.number}
                  </h2>
                  <div className="mt-3 space-y-0.5 text-xs text-slate-600">
                    <p className="font-semibold text-slate-900">
                      {invoice.business.businessName ?? invoice.business.name}
                    </p>
                    {invoice.business.address ? <p>{invoice.business.address}</p> : null}
                    {invoice.business.gstin ? (
                      <p className="font-mono">GSTIN: {invoice.business.gstin}</p>
                    ) : null}
                    <p>{invoice.business.email}</p>
                  </div>
                </div>

                <div className="space-y-3 sm:text-right">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Billed to
                    </p>
                    <p className="mt-1 text-sm font-semibold text-slate-900">
                      {invoice.client.name}
                    </p>
                    <p className="text-xs text-slate-600">{invoice.client.email}</p>
                    {invoice.client.address ? (
                      <p className="text-xs text-slate-500">{invoice.client.address}</p>
                    ) : null}
                    {invoice.client.gstin ? (
                      <p className="font-mono text-xs text-slate-600">
                        GSTIN: {invoice.client.gstin}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex gap-6 text-xs sm:justify-end">
                    <div>
                      <p className="text-slate-400">Issued</p>
                      <p className="font-semibold text-slate-900">
                        {formatDate(invoice.issueDate)}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-400">Due date</p>
                      <p className="font-semibold text-slate-900">
                        {formatDate(invoice.dueDate)}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Line Items Table */}
              <div className="mt-6 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-3 pr-4">Description</th>
                      <th className="px-3 py-3 text-right">Qty</th>
                      <th className="px-3 py-3 text-right">Rate</th>
                      <th className="px-3 py-3 text-right">GST</th>
                      <th className="py-3 pl-3 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {invoice.items.map((item) => (
                      <tr key={item.id}>
                        <td className="py-3.5 pr-4">
                          <p className="font-medium text-slate-900">{item.description}</p>
                          {item.discount > 0 ? (
                            <p className="text-xs text-slate-500">
                              Discount: -{formatINR(item.discount)}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-3 py-3.5 text-right text-slate-700 tabular-money">
                          {item.quantity}
                        </td>
                        <td className="px-3 py-3.5 text-right text-slate-700 tabular-money">
                          {formatINR(item.rate)}
                        </td>
                        <td className="px-3 py-3.5 text-right text-slate-600 tabular-money">
                          {item.gstRate}%
                        </td>
                        <td className="py-3.5 pl-3 text-right font-semibold text-slate-900 tabular-money">
                          {formatINR(item.taxable + item.taxAmount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Totals Breakdown */}
              <div className="mt-6 flex flex-col justify-between gap-6 border-t border-slate-200 pt-6 sm:flex-row">
                <div className="max-w-md space-y-3 text-xs text-slate-600">
                  {invoice.notes ? (
                    <div>
                      <p className="font-semibold uppercase tracking-wider text-slate-400">
                        Notes &amp; Payment Instructions
                      </p>
                      <p className="mt-1.5 whitespace-pre-line leading-relaxed text-slate-600">
                        {invoice.notes}
                      </p>
                    </div>
                  ) : null}

                  {invoice.payments.length > 0 ? (
                    <div className="pt-2">
                      <p className="font-semibold uppercase tracking-wider text-slate-400">
                        Payment history
                      </p>
                      <ul className="mt-1.5 space-y-1">
                        {invoice.payments.map((p) => (
                          <li
                            key={p.id}
                            className="flex items-center justify-between gap-4 rounded bg-slate-50 px-2.5 py-1.5 text-xs"
                          >
                            <span className="capitalize text-slate-600">
                              {p.method.replace('_', ' ')} · {formatDate(p.paidAt)}
                            </span>
                            <span className="font-semibold text-sage-700 tabular-money">
                              {formatINR(p.amount)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>

                <div className="w-full sm:w-72 space-y-2 text-sm">
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal</span>
                    <span className="tabular-money">{formatINR(invoice.subtotal)}</span>
                  </div>
                  {invoice.discountTotal > 0 ? (
                    <div className="flex justify-between text-slate-600">
                      <span>Discount</span>
                      <span className="tabular-money">
                        -{formatINR(invoice.discountTotal)}
                      </span>
                    </div>
                  ) : null}
                  {invoice.cgst > 0 || invoice.sgst > 0 ? (
                    <>
                      <div className="flex justify-between text-slate-600">
                        <span>CGST</span>
                        <span className="tabular-money">{formatINR(invoice.cgst)}</span>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span>SGST</span>
                        <span className="tabular-money">{formatINR(invoice.sgst)}</span>
                      </div>
                    </>
                  ) : (
                    <div className="flex justify-between text-slate-600">
                      <span>IGST</span>
                      <span className="tabular-money">{formatINR(invoice.igst)}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-slate-200 pt-2.5 text-base font-bold text-slate-900">
                    <span>Total</span>
                    <span className="tabular-money">{formatINR(invoice.total)}</span>
                  </div>
                  {invoice.amountPaid > 0 ? (
                    <div className="flex justify-between text-sage-700">
                      <span>Paid</span>
                      <span className="tabular-money">-{formatINR(invoice.amountPaid)}</span>
                    </div>
                  ) : null}
                  <div className="flex justify-between rounded-lg bg-accent-50 px-3 py-2 text-base font-bold text-accent-900">
                    <span>Balance due</span>
                    <span className="tabular-money">{formatINR(invoice.balanceDue)}</span>
                  </div>
                </div>
              </div>
            </article>

            {/* Bottom Pay CTA + Secure Payment Footer */}
            <div className="no-print flex flex-col items-center justify-between gap-4 rounded-glass border border-white/80 bg-white/55 px-5 py-4 backdrop-blur-md sm:flex-row">
              <div className="flex items-center gap-2.5 text-xs text-slate-600">
                <ShieldCheck className="h-4 w-4 shrink-0 text-sage-600" />
                <span>
                  256-bit TLS encrypted checkout · GST-compliant receipt generated instantly upon
                  settlement.
                </span>
              </div>
              {canPay ? (
                <GlassButton
                  variant="primary"
                  leftIcon={<Lock className="h-3.5 w-3.5" />}
                  onClick={() => setPayDialogOpen(true)}
                  className="w-full sm:w-auto shrink-0"
                >
                  Pay now {formatINR(invoice.balanceDue)}
                </GlassButton>
              ) : null}
            </div>
          </PageTransition>
        )}
      </main>

      {/* Online Checkout Dialog */}
      {invoice ? (
        <GlassDialog
          open={payDialogOpen}
          onClose={() => setPayDialogOpen(false)}
          title={`Pay ${formatINR(invoice.balanceDue)}`}
          description={`Settling ${invoice.number} for ${
            invoice.business.businessName ?? invoice.business.name
          }.`}
          size="sm"
          footer={
            <>
              <GlassButton variant="ghost" onClick={() => setPayDialogOpen(false)}>
                Cancel
              </GlassButton>
              <GlassButton
                variant="primary"
                loading={payMutation.isPending}
                onClick={() => payMutation.mutate()}
              >
                Confirm &amp; Pay {formatINR(invoice.balanceDue)}
              </GlassButton>
            </>
          }
        >
          <div className="space-y-2.5" role="radiogroup" aria-label="Payment method">
            {PAYMENT_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = selectedMethod === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setSelectedMethod(opt.value)}
                  className={`flex w-full items-center gap-3.5 rounded-glass-sm border px-4 py-3 text-left transition-all ${
                    active
                      ? 'border-accent-500 bg-accent-50/80 shadow-sm'
                      : 'border-white/90 bg-white/70 hover:bg-white'
                  }`}
                >
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                      active
                        ? 'bg-accent-600 text-white'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">{opt.label}</p>
                    <p className="text-xs text-slate-500">{opt.hint}</p>
                  </div>
                </button>
              );
            })}
          </div>
          <p className="mt-4 flex items-center gap-1.5 text-[11px] text-slate-500">
            <Lock className="h-3.5 w-3.5 text-slate-400" />
            Simulated secure checkout for preview — marks invoice PAID immediately.
          </p>
        </GlassDialog>
      ) : null}
    </div>
  );
}
