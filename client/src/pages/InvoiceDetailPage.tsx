import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Ban,
  Check,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Pencil,
  Send,
  Sparkles,
} from 'lucide-react';
import { generateAiReminderDraftApi } from '../api/ai';
import { getApiErrorMessage } from '../api/http';
import {
  downloadInvoicePdfApi,
  getInvoiceApi,
  recordPaymentApi,
  sendInvoiceApi,
  voidInvoiceApi,
} from '../api/invoices';
import { Modal } from '../components/Modal';
import { RecordPaymentModal } from '../components/RecordPaymentModal';
import { StatusBadge } from '../components/StatusBadge';
import { formatDate, formatINR } from '../utils/format';

export function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();

  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // AI Reminder state
  const [reminderModalOpen, setReminderModalOpen] = useState(false);
  const [reminderTone, setReminderTone] = useState<'friendly' | 'firm'>('friendly');
  const [reminderText, setReminderText] = useState('');
  const [reminderError, setReminderError] = useState<string | null>(null);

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
      setActionError(null);
      setBannerMsg(
        res.email.previewUrl
          ? `Invoice sent! Preview email at: ${res.email.previewUrl}`
          : 'Invoice sent to client via email.',
      );
      invalidate();
    },
    onError: (err) => setActionError(getApiErrorMessage(err)),
  });

  const voidMutation = useMutation({
    mutationFn: () => voidInvoiceApi(id!),
    onSuccess: () => {
      setActionError(null);
      setBannerMsg('Invoice has been voided.');
      invalidate();
    },
    onError: (err) => setActionError(getApiErrorMessage(err)),
  });

  const paymentMutation = useMutation({
    mutationFn: (payload: {
      amount: number;
      method: 'cash' | 'bank_transfer' | 'upi' | 'cheque' | 'other';
    }) => recordPaymentApi(id!, payload),
    onSuccess: () => {
      setPaymentError(null);
      setPaymentModalOpen(false);
      setBannerMsg('Payment recorded successfully.');
      invalidate();
    },
    onError: (err) => setPaymentError(getApiErrorMessage(err)),
  });

  const reminderMutation = useMutation({
    mutationFn: (tone: 'friendly' | 'firm') => generateAiReminderDraftApi(id!, tone),
    onSuccess: (res) => {
      setReminderError(null);
      setReminderText(res.emailText);
    },
    onError: (err) => setReminderError(getApiErrorMessage(err)),
  });

  const inv = invoiceQuery.data;

  if (invoiceQuery.isLoading) {
    return <div className="py-12 text-center text-sm text-slate-500">Loading invoice...</div>;
  }

  if (!inv) {
    return (
      <div className="py-12 text-center text-sm text-rose-600">
        {getApiErrorMessage(invoiceQuery.error, 'Invoice not found')}
      </div>
    );
  }

  const balanceDue = Math.max(0, inv.total - inv.amountPaid);
  const publicPayUrl = `${window.location.origin}/pay/${inv.publicToken}`;
  const canPay = inv.status === 'SENT' || inv.status === 'PARTIALLY_PAID' || inv.status === 'OVERDUE';
  const canVoid = inv.status === 'DRAFT' || inv.status === 'SENT';

  const copyPublicLink = async () => {
    await navigator.clipboard.writeText(publicPayUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Header & Action Bar */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Link
            to="/invoices"
            className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-bold text-slate-900">{inv.number}</h1>
              <StatusBadge status={inv.status} />
            </div>
            <p className="text-xs text-slate-500">
              Issued {formatDate(inv.issueDate)} • Due {formatDate(inv.dueDate)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {inv.status === 'DRAFT' ? (
            <>
              <Link
                to={`/invoices/${inv.id}/edit`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Pencil className="h-3.5 w-3.5" /> Edit
              </Link>
              <button
                type="button"
                disabled={sendMutation.isPending}
                onClick={() => sendMutation.mutate()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {sendMutation.isPending ? 'Sending...' : 'Send Invoice'}
              </button>
            </>
          ) : null}

          <button
            type="button"
            onClick={() => downloadInvoicePdfApi(inv.id, inv.number)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" /> Download PDF
          </button>

          {canPay && balanceDue > 0 ? (
            <button
              type="button"
              onClick={() => {
                setPaymentError(null);
                setPaymentModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              <CreditCard className="h-3.5 w-3.5" /> Record Payment
            </button>
          ) : null}

          {inv.status === 'OVERDUE' ? (
            <button
              type="button"
              onClick={() => {
                setReminderText('');
                setReminderError(null);
                setReminderModalOpen(true);
                reminderMutation.mutate(reminderTone);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-400"
            >
              <Sparkles className="h-3.5 w-3.5" /> Draft Reminder
            </button>
          ) : null}

          {canVoid ? (
            <button
              type="button"
              disabled={voidMutation.isPending}
              onClick={() => voidMutation.mutate()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              <Ban className="h-3.5 w-3.5" /> Void
            </button>
          ) : null}
        </div>
      </div>

      {bannerMsg ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 break-all">
          {bannerMsg}
        </div>
      ) : null}

      {actionError ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {actionError}
        </div>
      ) : null}

      {/* Public link banner for non-draft */}
      {inv.status !== 'DRAFT' ? (
        <div className="flex flex-col gap-2 rounded-xl border border-indigo-100 bg-indigo-50/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-xs text-indigo-900">
            <span className="font-semibold">Public Payable Link:</span>{' '}
            <span className="font-mono break-all">{publicPayUrl}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={copyPublicLink}
              className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-medium text-indigo-700 ring-1 ring-indigo-200 hover:bg-indigo-50"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <a
              href={`/pay/${inv.publicToken}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-500"
            >
              Open <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* PDF-like Preview */}
        <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-8 shadow-sm lg:col-span-2">
          {inv.status === 'PAID' ? (
            <div className="pointer-events-none absolute right-8 top-10 -rotate-12 rounded-lg border-4 border-emerald-500/30 px-4 py-1 text-3xl font-extrabold tracking-widest text-emerald-600/30">
              PAID
            </div>
          ) : null}

          <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {inv.user?.businessName || inv.user?.name}
              </h2>
              {inv.user?.address ? (
                <p className="mt-1 text-xs text-slate-500">{inv.user.address}</p>
              ) : null}
              {inv.user?.state ? (
                <p className="text-xs text-slate-500">State: {inv.user.state}</p>
              ) : null}
              {inv.user?.gstin ? (
                <p className="mt-0.5 font-mono text-xs text-slate-600">
                  GSTIN: {inv.user.gstin}
                </p>
              ) : null}
            </div>
            <div className="sm:text-right">
              <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                Tax Invoice
              </p>
              <p className="mt-1 text-base font-bold text-slate-900">{inv.number}</p>
              <p className="mt-1 text-xs text-slate-500">Issue: {formatDate(inv.issueDate)}</p>
              <p className="text-xs text-slate-500">Due: {formatDate(inv.dueDate)}</p>
            </div>
          </div>

          <div className="py-5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Bill To
            </p>
            <p className="mt-1 font-semibold text-slate-900">{inv.client?.name}</p>
            <p className="text-xs text-slate-500">{inv.client?.email}</p>
            {inv.client?.address ? (
              <p className="text-xs text-slate-500">{inv.client.address}</p>
            ) : null}
            {inv.client?.state ? (
              <p className="text-xs text-slate-500">State: {inv.client.state}</p>
            ) : null}
            {inv.client?.gstin ? (
              <p className="font-mono text-xs text-slate-600">GSTIN: {inv.client.gstin}</p>
            ) : null}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-y border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="py-2.5 pl-2">Description</th>
                  <th className="py-2.5 text-right">Qty</th>
                  <th className="py-2.5 text-right">Rate</th>
                  <th className="py-2.5 text-right">Disc.</th>
                  <th className="py-2.5 text-right">GST</th>
                  <th className="py-2.5 pr-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(inv.items ?? []).map((item, idx) => (
                  <tr key={item.id ?? idx}>
                    <td className="py-3 pl-2 font-medium text-slate-800">{item.description}</td>
                    <td className="py-3 text-right text-slate-600">{item.quantity}</td>
                    <td className="py-3 text-right text-slate-600">{formatINR(item.rate)}</td>
                    <td className="py-3 text-right text-slate-600">{formatINR(item.discount)}</td>
                    <td className="py-3 text-right text-slate-600">{item.gstRate}%</td>
                    <td className="py-3 pr-2 text-right font-semibold text-slate-900">
                      {formatINR(item.taxable + item.taxAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-6 flex justify-end">
            <div className="w-full max-w-xs space-y-1.5 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>{formatINR(inv.subtotal)}</span>
              </div>
              {inv.discountTotal > 0 ? (
                <div className="flex justify-between text-slate-600">
                  <span>Discount</span>
                  <span>-{formatINR(inv.discountTotal)}</span>
                </div>
              ) : null}
              {inv.igst > 0 ? (
                <div className="flex justify-between text-slate-600">
                  <span>IGST</span>
                  <span>{formatINR(inv.igst)}</span>
                </div>
              ) : (
                <>
                  <div className="flex justify-between text-slate-600">
                    <span>CGST</span>
                    <span>{formatINR(inv.cgst)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>SGST</span>
                    <span>{formatINR(inv.sgst)}</span>
                  </div>
                </>
              )}
              <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
                <span>Grand Total</span>
                <span>{formatINR(inv.total)}</span>
              </div>
              <div className="flex justify-between text-emerald-700">
                <span>Amount Paid</span>
                <span>{formatINR(inv.amountPaid)}</span>
              </div>
              <div className="flex justify-between font-bold text-indigo-700">
                <span>Balance Due</span>
                <span>{formatINR(balanceDue)}</span>
              </div>
            </div>
          </div>

          {inv.notes ? (
            <div className="mt-6 border-t border-slate-100 pt-4 text-xs text-slate-600">
              <p className="font-semibold uppercase tracking-wider text-slate-400">Notes</p>
              <p className="mt-1 whitespace-pre-line">{inv.notes}</p>
            </div>
          ) : null}
        </div>

        {/* Timeline & Payments */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-sm font-semibold text-slate-900">Status Timeline</h3>
            <ul className="mt-4 space-y-3 text-xs">
              <li className="flex items-center justify-between text-slate-600">
                <span>Created</span>
                <span className="font-medium text-slate-900">{formatDate(inv.createdAt)}</span>
              </li>
              {inv.sentAt ? (
                <li className="flex items-center justify-between text-slate-600">
                  <span>Sent to client</span>
                  <span className="font-medium text-slate-900">{formatDate(inv.sentAt)}</span>
                </li>
              ) : null}
              {inv.paidAt ? (
                <li className="flex items-center justify-between text-emerald-700">
                  <span>Paid in full</span>
                  <span className="font-semibold">{formatDate(inv.paidAt)}</span>
                </li>
              ) : null}
            </ul>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-sm font-semibold text-slate-900">Payments</h3>
            {(inv.payments ?? []).length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">No payments recorded yet.</p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {(inv.payments ?? []).map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-semibold uppercase text-slate-800">{p.method}</p>
                      <p className="text-slate-500">{formatDate(p.paidAt)}</p>
                    </div>
                    <span className="font-bold text-emerald-700">{formatINR(p.amount)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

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

      {/* AI Overdue Reminder Modal */}
      <Modal
        open={reminderModalOpen}
        onClose={() => setReminderModalOpen(false)}
        title="AI Overdue Reminder Draft"
      >
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-600">Tone:</span>
            {(['friendly', 'firm'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setReminderTone(t);
                  reminderMutation.mutate(t);
                }}
                className={`rounded-lg px-3 py-1 text-xs font-semibold capitalize ${
                  reminderTone === t
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          {reminderError ? (
            <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {reminderError}
            </div>
          ) : null}

          {reminderMutation.isPending ? (
            <div className="h-36 animate-pulse rounded-xl bg-slate-100" />
          ) : (
            <textarea
              rows={8}
              value={reminderText}
              onChange={(e) => setReminderText(e.target.value)}
              className="w-full rounded-xl border border-slate-300 p-3 text-xs leading-relaxed text-slate-800 focus:border-indigo-500 focus:outline-none"
            />
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => navigator.clipboard.writeText(reminderText)}
              disabled={!reminderText}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              Copy Email Text
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
