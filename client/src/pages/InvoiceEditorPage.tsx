import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Plus, Sparkles, Trash2 } from 'lucide-react';
import { AiInvoiceDraftResult, generateAiInvoiceDraftApi } from '../api/ai';
import { listClientsApi } from '../api/clients';
import { getApiErrorMessage } from '../api/http';
import {
  createInvoiceApi,
  getInvoiceApi,
  sendInvoiceApi,
  updateInvoiceApi,
} from '../api/invoices';
import { useAuth } from '../context/AuthContext';
import {
  GST_RATES,
  formatINR,
  paiseToRupees,
  previewGst,
  rupeesToPaise,
  toDateInputValue,
} from '../utils/format';

interface EditableRow {
  description: string;
  quantity: number;
  rateRupees: string;
  discountRupees: string;
  gstRate: number;
}

const DEFAULT_ROW: EditableRow = {
  description: '',
  quantity: 1,
  rateRupees: '0',
  discountRupees: '0',
  gstRate: 18,
};

export function InvoiceEditorPage() {
  const { id } = useParams<{ id: string }>();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [clientId, setClientId] = useState('');
  const [issueDate, setIssueDate] = useState(() => toDateInputValue());
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 15);
    return toDateInputValue(d);
  });
  const [notes, setNotes] = useState('');
  const [rows, setRows] = useState<EditableRow[]>([{ ...DEFAULT_ROW }]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // AI Draft state
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiResult, setAiResult] = useState<AiInvoiceDraftResult | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const clientsQuery = useQuery({
    queryKey: ['clients', 'editor-list'],
    queryFn: () => listClientsApi({ page: 1, limit: 100 }),
  });

  const existingInvoiceQuery = useQuery({
    queryKey: ['invoice', id],
    queryFn: () => getInvoiceApi(id!),
    enabled: isEditing,
  });

  useEffect(() => {
    const inv = existingInvoiceQuery.data;
    if (!inv) return;
    setClientId(inv.clientId);
    setIssueDate(toDateInputValue(inv.issueDate));
    setDueDate(toDateInputValue(inv.dueDate));
    setNotes(inv.notes ?? '');
    if (inv.items?.length) {
      setRows(
        inv.items.map((it) => ({
          description: it.description,
          quantity: it.quantity,
          rateRupees: String(paiseToRupees(it.rate)),
          discountRupees: String(paiseToRupees(it.discount)),
          gstRate: it.gstRate,
        })),
      );
    }
  }, [existingInvoiceQuery.data]);

  const aiMutation = useMutation({
    mutationFn: generateAiInvoiceDraftApi,
    onSuccess: (result) => {
      setAiError(null);
      setAiResult(result);
      if (result.matchedClientId) {
        setClientId(result.matchedClientId);
      }
      const nextIssue = new Date();
      const nextDue = new Date();
      nextDue.setDate(nextDue.getDate() + (result.draft.dueInDays ?? 15));
      setIssueDate(toDateInputValue(nextIssue));
      setDueDate(toDateInputValue(nextDue));
      setNotes(result.draft.notes || '');
      setRows(
        result.draft.items.map((it) => ({
          description: it.description,
          quantity: it.quantity,
          rateRupees: String(paiseToRupees(it.rate)),
          discountRupees: '0',
          gstRate: it.gstRate,
        })),
      );
    },
    onError: (err) => setAiError(getApiErrorMessage(err)),
  });

  const selectedClient = useMemo(
    () => (clientsQuery.data?.items ?? []).find((c) => c.id === clientId),
    [clientsQuery.data, clientId],
  );

  const gstPreview = useMemo(() => {
    return previewGst(
      user?.state,
      selectedClient?.state,
      rows.map((r) => ({
        quantity: r.quantity,
        ratePaise: rupeesToPaise(Number(r.rateRupees)),
        discountPaise: rupeesToPaise(Number(r.discountRupees)),
        gstRate: r.gstRate,
      })),
    );
  }, [user?.state, selectedClient?.state, rows]);

  const saveMutation = useMutation({
    mutationFn: async ({ sendAfterSave }: { sendAfterSave: boolean }) => {
      const payload = {
        clientId,
        issueDate,
        dueDate,
        notes: notes || null,
        items: rows.map((r) => ({
          description: r.description.trim(),
          quantity: Number(r.quantity),
          rate: rupeesToPaise(Number(r.rateRupees)),
          discount: rupeesToPaise(Number(r.discountRupees)),
          gstRate: Number(r.gstRate),
        })),
      };

      const saved = isEditing
        ? await updateInvoiceApi(id!, payload)
        : await createInvoiceApi(payload);

      if (sendAfterSave) {
        await sendInvoiceApi(saved.id);
      }
      return saved;
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['invoice', saved.id] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      navigate(`/invoices/${saved.id}`);
    },
    onError: (err) => setErrorMsg(getApiErrorMessage(err)),
  });

  const handleSave = (sendAfterSave: boolean) => {
    setErrorMsg(null);
    if (!clientId) {
      setErrorMsg('Please select a client.');
      return;
    }
    if (rows.some((r) => !r.description.trim())) {
      setErrorMsg('Every line item needs a description.');
      return;
    }
    saveMutation.mutate({ sendAfterSave });
  };

  if (isEditing && existingInvoiceQuery.isLoading) {
    return <div className="py-12 text-center text-sm text-slate-500">Loading invoice...</div>;
  }

  if (isEditing && existingInvoiceQuery.data && existingInvoiceQuery.data.status !== 'DRAFT') {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800">
        <p className="font-semibold">This invoice cannot be edited</p>
        <p className="mt-1">
          Only DRAFT invoices can be modified. Once sent, amounts are locked to preserve PDF &amp;
          accounting integrity.
        </p>
        <Link
          to={`/invoices/${id}`}
          className="mt-4 inline-block font-semibold text-indigo-700 underline"
        >
          Back to invoice details
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            to="/invoices"
            className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              {isEditing ? `Edit ${existingInvoiceQuery.data?.number}` : 'New Invoice'}
            </h1>
            <p className="text-sm text-slate-500">
              Client-side totals are a preview; the server computes &amp; locks final GST totals.
            </p>
          </div>
        </div>
      </div>

      {/* Create with AI Box */}
      {!isEditing ? (
        <div className="rounded-2xl border border-indigo-200 bg-gradient-to-r from-indigo-50 to-white p-5 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-semibold text-indigo-900">
            <Sparkles className="h-4 w-4 text-indigo-600" />
            Create Draft with AI
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Describe the work in plain English/Hinglish (e.g. &ldquo;Invoice Aarav Retail for 5
            hours of UI design at 1500 per hour with 18% GST&rdquo;). This only pre-fills a DRAFT.
          </p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder="Rahul ko 5 hours design work ka 5000 ka invoice banao..."
              className="flex-1 rounded-xl border border-indigo-200 bg-white px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="button"
              disabled={aiMutation.isPending || aiPrompt.trim().length < 5}
              onClick={() => aiMutation.mutate(aiPrompt)}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              {aiMutation.isPending ? 'Drafting...' : 'Generate Draft'}
            </button>
          </div>

          {aiError ? <p className="mt-2 text-xs text-rose-600">{aiError}</p> : null}

          {aiResult && aiResult.needsClientSelection ? (
            <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <p className="font-medium">
                Could not auto-match &ldquo;{aiResult.draft.clientName}&rdquo; unambiguously. Please
                select the client below:
              </p>
              {aiResult.clientCandidates.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  {aiResult.clientCandidates.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setClientId(c.id)}
                      className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 font-medium text-slate-800 hover:bg-amber-100"
                    >
                      {c.name} ({Math.round(c.confidence * 100)}% match)
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {errorMsg ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {errorMsg}
        </div>
      ) : null}

      <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        {/* Header Metadata */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-sm font-medium text-slate-700">Client *</label>
            <select
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="">Select client...</option>
              {(clientsQuery.data?.items ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.state ? `(${c.state})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">Issue Date *</label>
            <input
              type="date"
              value={issueDate}
              onChange={(e) => setIssueDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">Due Date *</label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        {/* GST Context Banner */}
        <div className="rounded-xl bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
          Tax Mode:{' '}
          <strong className="text-slate-900">
            {gstPreview.taxType === 'CGST_SGST'
              ? `Intra-state (${user?.state} → ${selectedClient?.state}) — CGST + SGST`
              : `Inter-state (${user?.state || 'Unset'} → ${selectedClient?.state || 'Unset'}) — IGST`}
          </strong>
        </div>

        {/* Line Items */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Line Items</h2>
            <button
              type="button"
              onClick={() => setRows((prev) => [...prev, { ...DEFAULT_ROW }])}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" /> Add Row
            </button>
          </div>

          <div className="space-y-3">
            {rows.map((row, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-12 sm:items-end"
              >
                <div className="sm:col-span-4">
                  <label className="block text-xs font-medium text-slate-500">Description</label>
                  <input
                    type="text"
                    value={row.description}
                    onChange={(e) =>
                      setRows((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, description: e.target.value } : r)),
                      )
                    }
                    placeholder="Service or item description"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-500">Qty</label>
                  <input
                    type="number"
                    min={1}
                    value={row.quantity}
                    onChange={(e) =>
                      setRows((prev) =>
                        prev.map((r, i) =>
                          i === idx ? { ...r, quantity: Math.max(1, Number(e.target.value)) } : r,
                        ),
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-500">Rate (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={row.rateRupees}
                    onChange={(e) =>
                      setRows((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, rateRupees: e.target.value } : r)),
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-500">Discount (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={row.discountRupees}
                    onChange={(e) =>
                      setRows((prev) =>
                        prev.map((r, i) =>
                          i === idx ? { ...r, discountRupees: e.target.value } : r,
                        ),
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                  />
                </div>

                <div className="flex items-end gap-2 sm:col-span-2">
                  <div className="flex-1">
                    <label className="block text-xs font-medium text-slate-500">GST %</label>
                    <select
                      value={row.gstRate}
                      onChange={(e) =>
                        setRows((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, gstRate: Number(e.target.value) } : r,
                          ),
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"
                    >
                      {GST_RATES.map((rate) => (
                        <option key={rate} value={rate}>
                          {rate}%
                        </option>
                      ))}
                    </select>
                  </div>

                  {rows.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))}
                      className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Notes + Totals */}
        <div className="grid grid-cols-1 gap-6 pt-2 md:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-slate-700">Notes / Terms</label>
            <textarea
              rows={4}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Payment terms, bank instructions, thank-you note..."
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="space-y-2 rounded-xl bg-slate-50 p-5 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span>{formatINR(gstPreview.subtotal)}</span>
            </div>
            {gstPreview.discountTotal > 0 ? (
              <div className="flex justify-between text-slate-600">
                <span>Discount</span>
                <span>-{formatINR(gstPreview.discountTotal)}</span>
              </div>
            ) : null}
            <div className="flex justify-between text-slate-600">
              <span>Taxable Value</span>
              <span>{formatINR(gstPreview.taxableTotal)}</span>
            </div>
            {gstPreview.taxType === 'CGST_SGST' ? (
              <>
                <div className="flex justify-between text-slate-600">
                  <span>CGST</span>
                  <span>{formatINR(gstPreview.cgst)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>SGST</span>
                  <span>{formatINR(gstPreview.sgst)}</span>
                </div>
              </>
            ) : (
              <div className="flex justify-between text-slate-600">
                <span>IGST</span>
                <span>{formatINR(gstPreview.igst)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-slate-200 pt-2.5 text-base font-bold text-slate-900">
              <span>Grand Total (Preview)</span>
              <span>{formatINR(gstPreview.total)}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-4">
          <button
            type="button"
            disabled={saveMutation.isPending}
            onClick={() => handleSave(false)}
            className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {saveMutation.isPending ? 'Saving...' : 'Save as Draft'}
          </button>
          {!isEditing || existingInvoiceQuery.data?.status === 'DRAFT' ? (
            <button
              type="button"
              disabled={saveMutation.isPending}
              onClick={() => handleSave(true)}
              className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 disabled:opacity-50"
            >
              {saveMutation.isPending ? 'Sending...' : 'Save & Send Invoice'}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
