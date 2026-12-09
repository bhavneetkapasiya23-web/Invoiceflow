import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { CheckCircle2, CreditCard, Download, Lock } from 'lucide-react';
import { getApiErrorMessage } from '../api/http';
import {
  createPublicCheckoutApi,
  getPublicInvoiceApi,
  getPublicPdfUrl,
} from '../api/public';
import { StatusBadge } from '../components/StatusBadge';
import { formatDate, formatINR } from '../utils/format';

export function PublicInvoicePage() {
  const { token } = useParams<{ token: string }>();
  const [searchParams] = useSearchParams();
  const paymentParam = searchParams.get('payment');
  const [payError, setPayError] = useState<string | null>(null);

  const invoiceQuery = useQuery({
    queryKey: ['public-invoice', token],
    queryFn: () => getPublicInvoiceApi(token!),
    enabled: Boolean(token),
  });

  const payMutation = useMutation({
    mutationFn: () => createPublicCheckoutApi(token!),
    onSuccess: ({ url }) => {
      window.location.href = url;
    },
    onError: (err) => setPayError(getApiErrorMessage(err)),
  });

  if (invoiceQuery.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
      </div>
    );
  }

  const inv = invoiceQuery.data;
  if (!inv) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-lg font-bold text-slate-900">Invoice Unavailable</h1>
          <p className="mt-2 text-sm text-slate-500">
            {getApiErrorMessage(invoiceQuery.error, 'This invoice link is invalid or expired.')}
          </p>
        </div>
      </div>
    );
  }

  const canPay =
    (inv.status === 'SENT' || inv.status === 'PARTIALLY_PAID' || inv.status === 'OVERDUE') &&
    inv.balanceDue > 0;

  return (
    <div className="min-h-screen bg-slate-100 px-4 py-10">
      <div className="mx-auto max-w-3xl space-y-5">
        {paymentParam === 'success' ? (
          <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
            Payment submitted! If your status has not updated yet, Stripe webhook confirmation may
            take a few seconds — refresh to see the updated balance.
          </div>
        ) : null}

        {paymentParam === 'cancelled' ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            Checkout was cancelled. You can complete your payment anytime using the button below.
          </div>
        ) : null}

        {payError ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {payError}
          </div>
        ) : null}

        {/* Top Pay Bar */}
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="text-lg font-bold text-slate-900">{inv.number}</span>
              <StatusBadge status={inv.status} />
            </div>
            <p className="mt-1 text-sm text-slate-600">
              Balance due:{' '}
              <span className="font-bold text-slate-900">{formatINR(inv.balanceDue)}</span>
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href={getPublicPdfUrl(inv.publicToken)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-4 w-4" /> Download PDF
            </a>

            {canPay ? (
              <button
                type="button"
                disabled={payMutation.isPending}
                onClick={() => payMutation.mutate()}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 disabled:opacity-50"
              >
                <CreditCard className="h-4 w-4" />
                {payMutation.isPending ? 'Redirecting...' : `Pay Now (${formatINR(inv.balanceDue)})`}
              </button>
            ) : null}
          </div>
        </div>

        {/* Invoice Document */}
        <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          {inv.status === 'PAID' ? (
            <div className="pointer-events-none absolute right-8 top-10 -rotate-12 rounded-lg border-4 border-emerald-500/30 px-4 py-1 text-3xl font-extrabold tracking-widest text-emerald-600/30">
              PAID
            </div>
          ) : null}

          <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row">
            <div>
              <h1 className="text-xl font-bold text-slate-900">
                {inv.business.businessName || inv.business.name}
              </h1>
              {inv.business.address ? (
                <p className="mt-1 text-xs text-slate-500">{inv.business.address}</p>
              ) : null}
              {inv.business.state ? (
                <p className="text-xs text-slate-500">State: {inv.business.state}</p>
              ) : null}
              {inv.business.gstin ? (
                <p className="font-mono text-xs text-slate-600">GSTIN: {inv.business.gstin}</p>
              ) : null}
            </div>
            <div className="sm:text-right text-xs text-slate-500">
              <p className="font-bold uppercase tracking-wider text-indigo-600">Tax Invoice</p>
              <p className="mt-1 text-base font-bold text-slate-900">{inv.number}</p>
              <p className="mt-1">Issue Date: {formatDate(inv.issueDate)}</p>
              <p>Due Date: {formatDate(inv.dueDate)}</p>
            </div>
          </div>

          <div className="py-5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Billed To
            </p>
            <p className="mt-1 font-semibold text-slate-900">{inv.client.name}</p>
            <p className="text-xs text-slate-500">{inv.client.email}</p>
            {inv.client.state ? (
              <p className="text-xs text-slate-500">State: {inv.client.state}</p>
            ) : null}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-y border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="py-2.5 pl-2">Item</th>
                  <th className="py-2.5 text-right">Qty</th>
                  <th className="py-2.5 text-right">Rate</th>
                  <th className="py-2.5 text-right">GST</th>
                  <th className="py-2.5 pr-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {inv.items.map((item, idx) => (
                  <tr key={item.id ?? idx}>
                    <td className="py-3 pl-2 font-medium text-slate-800">{item.description}</td>
                    <td className="py-3 text-right text-slate-600">{item.quantity}</td>
                    <td className="py-3 text-right text-slate-600">{formatINR(item.rate)}</td>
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
                <span>Paid</span>
                <span>{formatINR(inv.amountPaid)}</span>
              </div>
              <div className="flex justify-between font-bold text-indigo-700">
                <span>Balance Due</span>
                <span>{formatINR(inv.balanceDue)}</span>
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

        <p className="flex items-center justify-center gap-1.5 text-xs text-slate-500">
          <Lock className="h-3.5 w-3.5" /> Secured by InvoiceFlow &amp; Stripe Checkout
        </p>
      </div>
    </div>
  );
}
