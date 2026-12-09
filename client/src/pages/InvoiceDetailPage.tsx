import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Ban,
  Check,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Lock,
  Mail,
  Pencil,
  Send,
} from 'lucide-react';
import { getApiErrorMessage } from '../api/http';
import {
  downloadInvoicePdfApi,
  getInvoiceApi,
  recordPaymentApi,
  sendInvoiceApi,
  voidInvoiceApi,
} from '../api/invoices';
import {
  GlassButton,
  GlassCard,
  GlassDialog,
  GlassSkeleton,
  InvoiceStatusBadge,
  useToast,
} from '../components/glass';
import { RecordPaymentModal } from '../components/RecordPaymentModal';
import { ReminderDraftModal } from '../components/ReminderDraftModal';
import { ErrorState, PageTransition } from '../components/StateViews';
import { PaymentMethod } from '../types';
import { formatDate, formatINR } from '../utils/format';

export function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [voidDialogOpen, setVoidDialogOpen] = useState(false);
  const [reminderOpen, setReminderOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const invoiceQuery = useQuery({
    queryKey: ['invoice', id],
    queryFn: () => getInvoiceApi(id!),
    enabled: Boolean(id),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['invoice', id] });
    queryClient.invalidateQueries({ queryKey: ['invoices'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const sendMutation = useMutation({
    mutationFn: () => sendInvoiceApi(id!),
    onSuccess: (res) => {
      toast({
        title: `Invoice ${res.invoice.number} sent`,
        description: `Public payment link is now live for ${res.invoice.client?.name}.`,
      });
      invalidate();
    },
    onError: (err) => toast({ title: getApiErrorMessage(err), tone: 'error' }),
  });

  const voidMutation = useMutation({
    mutationFn: () => voidInvoiceApi(id!),
    onSuccess: (inv) => {
      setVoidDialogOpen(false);
      toast({ title: `Invoice ${inv.number} voided`, tone: 'info' });
      invalidate();
    },
    onError: (err) => toast({ title: getApiErrorMessage(err), tone: 'error' }),
  });

  const paymentMutation = useMutation({
    mutationFn: (payload: { amount: number; method: PaymentMethod; reference?: string }) =>
      recordPaymentApi(id!, payload),
    onSuccess: () => {
      setPaymentError(null);
      setPaymentModalOpen(false);
      toast({ title: 'Payment recorded' });
      invalidate();
    },
    onError: (err) => setPaymentError(getApiErrorMessage(err)),
  });

  if (invoiceQuery.isLoading) {
    return (
      <div className="space-y-4">
        <GlassSkeleton className="h-12 w-72" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <GlassSkeleton className="h-[640px] lg:col-span-8" />
          <GlassSkeleton className="h-[420px] lg:col-span-4" />
        </div>
      </div>
    );
  }

  if (invoiceQuery.isError || !invoiceQuery.data) {
    return (
      <ErrorState
        message={getApiErrorMessage(invoiceQuery.error, 'Invoice not found')}
        onRetry={() => invoiceQuery.refetch()}
      />
    );
  }

  const inv = invoiceQuery.data;
  const balanceDue = Math.max(0, inv.total - inv.amountPaid);
  const publicPayUrl = `${window.location.origin}/pay/${inv.publicToken}`;
  const isDraft = inv.status === 'DRAFT';
  const canPay = inv.status === 'SENT' || inv.status === 'PARTIALLY_PAID' || inv.status === 'OVERDUE';
  const canVoid = inv.status !== 'PAID' && inv.status !== 'VOID';

  const copyPublicLink = async () => {
    await navigator.clipboard.writeText(publicPayUrl);
    setCopied(true);
    toast({ title: 'Public invoice link copied' });
    window.setTimeout(() => setCopied(false), 1800);
  };

  const timelineSteps = [
    { label: 'Created', date: inv.createdAt, done: true },
    { label: 'Sent to client', date: inv.sentAt, done: Boolean(inv.sentAt) },
    { label: 'Viewed by client', date: inv.viewedAt, done: Boolean(inv.viewedAt) },
    { label: 'Paid in full', date: inv.paidAt, done: Boolean(inv.paidAt) },
  ];

  return (
    <PageTransition className="space-y-5">
      {/* Top Action Header */}
      <div className="no-print flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <GlassButton
            variant="secondary"
            size="sm"
            aria-label="Back to invoices"
            onClick={() => navigate('/invoices')}
          >
            <ArrowLeft className="h-4 w-4" />
          </GlassButton>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-mono text-xl font-bold text-slate-900 sm:text-2xl">
                {inv.number}
              </h1>
              <InvoiceStatusBadge status={inv.status} />
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Issued {formatDate(inv.issueDate)} · Due {formatDate(inv.dueDate)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isDraft ? (
            <>
              <GlassButton
                variant="secondary"
                size="sm"
                leftIcon={<Pencil className="h-3.5 w-3.5" />}
                onClick={() => navigate(`/invoices/${inv.id}/edit`)}
              >
                Edit draft
              </GlassButton>
              <GlassButton
                variant="primary"
                size="sm"
                leftIcon={<Send className="h-3.5 w-3.5" />}
                loading={sendMutation.isPending}
                onClick={() => sendMutation.mutate()}
              >
                Send invoice
              </GlassButton>
            </>
          ) : null}

          <GlassButton
            variant="secondary"
            size="sm"
            leftIcon={<Download className="h-3.5 w-3.5" />}
            onClick={() => downloadInvoicePdfApi(inv.id, inv.number)}
          >
            Download PDF
          </GlassButton>

          {canPay && balanceDue > 0 ? (
            <GlassButton
              variant="primary"
              size="sm"
              leftIcon={<CreditCard className="h-3.5 w-3.5" />}
              onClick={() => {
                setPaymentError(null);
                setPaymentModalOpen(true);
              }}
            >
              Record payment
            </GlassButton>
          ) : null}

          {inv.status === 'OVERDUE' ? (
            <GlassButton
              variant="secondary"
              size="sm"
              leftIcon={<Mail className="h-3.5 w-3.5" />}
              onClick={() => setReminderOpen(true)}
            >
              Draft reminder
            </GlassButton>
          ) : null}

          {canVoid ? (
            <GlassButton
              variant="danger"
              size="sm"
              leftIcon={<Ban className="h-3.5 w-3.5" />}
              onClick={() => setVoidDialogOpen(true)}
            >
              Void
            </GlassButton>
          ) : null}
        </div>
      </div>

      {/* Locked-Edit Banner for Non-Drafts */}
      {!isDraft ? (
        <div className="no-print glass-surface flex flex-col gap-2 rounded-glass px-4 py-3 text-xs text-slate-700 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <Lock className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
            <span>
              This invoice is locked for GST audit compliance because it has already been issued.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <GlassButton
              variant="secondary"
              size="sm"
              leftIcon={copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              onClick={copyPublicLink}
            >
              {copied ? 'Copied link' : 'Copy public link'}
            </GlassButton>
            <Link
              to={`/pay/${inv.publicToken}`}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-glass-sm bg-accent-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-accent-700"
            >
              Client view <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      ) : null}

      {/* Main Split: Left A4 Paper Preview + Right Timeline & Payments */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Realistic A4 Invoice Paper Preview */}
        <div className="lg:col-span-8">
          <div className="glass-paper relative overflow-hidden rounded-glass p-6 sm:p-10">
            {inv.status === 'PAID' ? (
              <div
                aria-label="Paid watermark"
                className="pointer-events-none absolute right-8 top-10 -rotate-12 select-none rounded-lg border-[3px] border-sage-700/30 px-4 py-1 text-3xl font-extrabold tracking-widest text-sage-700/25"
              >
                PAID
              </div>
            ) : null}

            {/* Invoice Header */}
            <div className="flex flex-col justify-between gap-6 border-b border-slate-200 pb-6 sm:flex-row">
              <div className="space-y-1">
                <div className="flex items-center gap-3">
                  {inv.user?.logoUrl ? (
                    <img
                      src={inv.user.logoUrl}
                      alt={inv.user.businessName || inv.user.name}
                      className="h-11 w-11 rounded-glass-sm object-cover border border-slate-200"
                    />
                  ) : (
                    <div className="flex h-10 w-10 items-center justify-center rounded-glass-sm bg-accent-600 text-xs font-bold text-white">
                      IF
                    </div>
                  )}
                  <h2 className="text-lg font-bold text-slate-900">
                    {inv.user?.businessName || inv.user?.name}
                  </h2>
                </div>
                {inv.user?.address ? (
                  <p className="pt-1 text-xs text-slate-600 max-w-xs">{inv.user.address}</p>
                ) : null}
                {inv.user?.state ? (
                  <p className="text-xs text-slate-600">State: {inv.user.state}</p>
                ) : null}
                {inv.user?.gstin ? (
                  <p className="font-mono text-xs text-slate-700">GSTIN: {inv.user.gstin}</p>
                ) : null}
              </div>

              <div className="sm:text-right">
                <p className="text-xs font-semibold tracking-wide text-accent-700">Tax invoice</p>
                <p className="mt-1 font-mono text-lg font-bold text-slate-900">{inv.number}</p>
                <p className="mt-2 text-xs text-slate-600">
                  Issue date: <span className="font-medium text-slate-900">{formatDate(inv.issueDate)}</span>
                </p>
                <p className="text-xs text-slate-600">
                  Due date: <span className="font-medium text-slate-900">{formatDate(inv.dueDate)}</span>
                </p>
              </div>
            </div>

            {/* Bill To */}
            <div className="grid grid-cols-1 gap-4 py-6 sm:grid-cols-2">
              <div>
                <p className="text-xs font-medium text-slate-400">Bill to</p>
                <p className="mt-1 text-sm font-semibold text-slate-900">{inv.client?.name}</p>
                <p className="text-xs text-slate-600">{inv.client?.email}</p>
                {inv.client?.address ? (
                  <p className="mt-0.5 text-xs text-slate-600">{inv.client.address}</p>
                ) : null}
                {inv.client?.state ? (
                  <p className="text-xs text-slate-600">Place of supply: {inv.client.state}</p>
                ) : null}
                {inv.client?.gstin ? (
                  <p className="mt-0.5 font-mono text-xs text-slate-700">
                    GSTIN: {inv.client.gstin}
                  </p>
                ) : null}
              </div>
              <div className="sm:text-right">
                <p className="text-xs font-medium text-slate-400">Tax regime</p>
                <p className="mt-1 text-sm font-semibold text-slate-900">
                  {inv.igst > 0 ? 'Inter-state supply (IGST)' : 'Intra-state supply (CGST + SGST)'}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">Currency: Indian Rupee (INR)</p>
              </div>
            </div>

            {/* Line Items Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-y border-slate-200 bg-slate-50/90 text-slate-600">
                  <tr>
                    <th className="py-2.5 pl-2 pr-3 font-semibold">Item &amp; description</th>
                    <th className="px-2 py-2.5 text-right font-semibold">Qty</th>
                    <th className="px-2 py-2.5 text-right font-semibold">Rate</th>
                    <th className="px-2 py-2.5 text-right font-semibold">Disc.</th>
                    <th className="px-2 py-2.5 text-right font-semibold">GST</th>
                    <th className="py-2.5 pl-2 pr-2 text-right font-semibold">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(inv.items ?? []).map((item) => (
                    <tr key={item.id}>
                      <td className="py-3 pl-2 pr-3 font-medium text-slate-900">
                        {item.description}
                      </td>
                      <td className="px-2 py-3 text-right text-slate-600 tabular-money">
                        {item.quantity}
                      </td>
                      <td className="px-2 py-3 text-right text-slate-600 tabular-money">
                        {formatINR(item.rate)}
                      </td>
                      <td className="px-2 py-3 text-right text-slate-600 tabular-money">
                        {item.discount > 0 ? formatINR(item.discount) : '—'}
                      </td>
                      <td className="px-2 py-3 text-right text-slate-600 tabular-money">
                        {item.gstRate}%
                      </td>
                      <td className="py-3 pl-2 pr-2 text-right font-semibold text-slate-900 tabular-money">
                        {formatINR(item.taxable + item.taxAmount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Summary Totals */}
            <div className="mt-6 flex justify-end">
              <div className="w-full max-w-xs space-y-2 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span className="tabular-money font-medium text-slate-900">
                    {formatINR(inv.subtotal)}
                  </span>
                </div>
                {inv.discountTotal > 0 ? (
                  <div className="flex justify-between text-slate-600">
                    <span>Discount</span>
                    <span className="tabular-money font-medium text-rosemuted-700">
                      -{formatINR(inv.discountTotal)}
                    </span>
                  </div>
                ) : null}
                <div className="flex justify-between text-slate-600">
                  <span>Taxable value</span>
                  <span className="tabular-money font-medium text-slate-900">
                    {formatINR(inv.subtotal - inv.discountTotal)}
                  </span>
                </div>
                {inv.igst > 0 ? (
                  <div className="flex justify-between text-slate-600">
                    <span>IGST</span>
                    <span className="tabular-money font-medium text-slate-900">
                      {formatINR(inv.igst)}
                    </span>
                  </div>
                ) : (
                  <>
                    <div className="flex justify-between text-slate-600">
                      <span>CGST</span>
                      <span className="tabular-money font-medium text-slate-900">
                        {formatINR(inv.cgst)}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>SGST</span>
                      <span className="tabular-money font-medium text-slate-900">
                        {formatINR(inv.sgst)}
                      </span>
                    </div>
                  </>
                )}

                <div className="flex justify-between border-t border-slate-200 pt-2.5 text-sm font-bold text-slate-900">
                  <span>Grand total</span>
                  <span className="tabular-money">{formatINR(inv.total)}</span>
                </div>
                <div className="flex justify-between text-sage-700">
                  <span>Amount paid</span>
                  <span className="tabular-money font-medium">{formatINR(inv.amountPaid)}</span>
                </div>
                <div className="flex justify-between text-sm font-bold text-accent-700">
                  <span>Balance due</span>
                  <span className="tabular-money">{formatINR(balanceDue)}</span>
                </div>
              </div>
            </div>

            {inv.notes ? (
              <div className="mt-8 border-t border-slate-200/80 pt-4 text-xs text-slate-600">
                <p className="font-semibold text-slate-800">Notes &amp; terms</p>
                <p className="mt-1 whitespace-pre-line leading-relaxed">{inv.notes}</p>
              </div>
            ) : null}
          </div>
        </div>

        {/* Right Column: Timeline & Payments */}
        <div className="no-print space-y-5 lg:col-span-4">
          <GlassCard variant="strong" padding="md">
            <h2 className="text-sm font-semibold text-slate-900">Status timeline</h2>
            <ol className="mt-4 space-y-4">
              {timelineSteps.map((step, idx) => (
                <li key={step.label} className="relative flex items-start gap-3">
                  {idx < timelineSteps.length - 1 ? (
                    <span
                      aria-hidden="true"
                      className={`absolute left-[11px] top-6 h-6 w-px ${
                        step.done ? 'bg-accent-200' : 'bg-slate-200'
                      }`}
                    />
                  ) : null}
                  <span
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs ${
                      step.done
                        ? 'border-accent-200 bg-accent-50 text-accent-700'
                        : 'border-slate-200 bg-white text-slate-300'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-xs font-semibold ${
                        step.done ? 'text-slate-900' : 'text-slate-400'
                      }`}
                    >
                      {step.label}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {step.date ? formatDate(step.date) : 'Pending'}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </GlassCard>

          <GlassCard variant="strong" padding="md">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Payments</h2>
              <span className="tabular-money text-xs font-medium text-slate-500">
                {(inv.payments ?? []).length} recorded
              </span>
            </div>

            {(inv.payments ?? []).length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">
                No payments recorded yet.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-slate-200/70">
                {(inv.payments ?? []).map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold capitalize text-slate-900">
                        {p.method.replace('_', ' ')}
                      </p>
                      <p className="truncate text-[11px] text-slate-500">
                        {formatDate(p.paidAt)}
                        {p.reference ? ` · ${p.reference}` : ''}
                      </p>
                    </div>
                    <span className="tabular-money shrink-0 text-xs font-bold text-sage-700">
                      +{formatINR(p.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </GlassCard>
        </div>
      </div>

      {/* Record Payment Dialog */}
      <RecordPaymentModal
        open={paymentModalOpen}
        onClose={() => setPaymentModalOpen(false)}
        balanceDuePaise={balanceDue}
        onSubmit={async (payload) => {
          await paymentMutation.mutateAsync(payload);
        }}
        isSaving={paymentMutation.isPending}
        error={paymentError}
      />

      {/* Void Confirmation Dialog */}
      <GlassDialog
        open={voidDialogOpen}
        onClose={() => setVoidDialogOpen(false)}
        title={`Void ${inv.number}?`}
        description="This invoice will be marked as void and can no longer receive payments."
        size="sm"
        footer={
          <>
            <GlassButton variant="ghost" onClick={() => setVoidDialogOpen(false)}>
              Cancel
            </GlassButton>
            <GlassButton
              variant="danger"
              loading={voidMutation.isPending}
              onClick={() => voidMutation.mutate()}
            >
              Confirm void
            </GlassButton>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          Are you sure you want to void this invoice for{' '}
          <strong className="text-slate-900">{inv.client?.name}</strong>?
        </p>
      </GlassDialog>

      {/* AI Reminder Dialog */}
      <ReminderDraftModal
        open={reminderOpen}
        onClose={() => setReminderOpen(false)}
        invoiceId={inv.id}
        invoiceNumber={inv.number}
      />
    </PageTransition>
  );
}
