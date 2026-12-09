import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pause, Play, Plus, Repeat } from 'lucide-react';
import { listClientsApi } from '../api/clients';
import { getApiErrorMessage } from '../api/http';
import {
  createRecurringApi,
  listRecurringApi,
  pauseRecurringApi,
  resumeRecurringApi,
} from '../api/recurring';
import { EmptyState } from '../components/EmptyState';
import { Modal } from '../components/Modal';
import { TableSkeleton } from '../components/Skeletons';
import { Frequency } from '../types';
import { GST_RATES, formatDate, formatINR, rupeesToPaise, toDateInputValue } from '../utils/format';

export function RecurringPage() {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [clientId, setClientId] = useState('');
  const [frequency, setFrequency] = useState<Frequency>('MONTHLY');
  const [nextRunAt, setNextRunAt] = useState(() => toDateInputValue());
  const [endsAt, setEndsAt] = useState('');
  const [dueInDays, setDueInDays] = useState(15);
  const [autoSend, setAutoSend] = useState(false);
  const [description, setDescription] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [rateRupees, setRateRupees] = useState('15000');
  const [gstRate, setGstRate] = useState(18);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const recurringQuery = useQuery({
    queryKey: ['recurring'],
    queryFn: listRecurringApi,
  });

  const clientsQuery = useQuery({
    queryKey: ['clients', 'recurring-dropdown'],
    queryFn: () => listClientsApi({ page: 1, limit: 100 }),
  });

  const createMutation = useMutation({
    mutationFn: createRecurringApi,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recurring'] });
      setModalOpen(false);
      setDescription('');
    },
    onError: (err) => setFormError(getApiErrorMessage(err)),
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      active ? pauseRecurringApi(id) : resumeRecurringApi(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recurring'] });
    },
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!clientId) {
      setFormError('Please select a client.');
      return;
    }
    await createMutation.mutateAsync({
      clientId,
      frequency,
      nextRunAt,
      endsAt: endsAt || null,
      templateJson: {
        dueInDays,
        autoSend,
        notes: notes || null,
        items: [
          {
            description: description.trim(),
            quantity,
            rate: rupeesToPaise(Number(rateRupees)),
            discount: 0,
            gstRate,
          },
        ],
      },
    });
  };

  const items = recurringQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Recurring Invoices</h1>
          <p className="text-sm text-slate-500">
            Automate retainer &amp; subscription billing on weekly, monthly, quarterly, or yearly schedules
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setFormError(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500"
        >
          <Plus className="h-4 w-4" /> New Schedule
        </button>
      </div>

      {recurringQuery.isLoading ? (
        <TableSkeleton rows={4} cols={5} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Repeat}
          title="No recurring schedules yet"
          description="Set up automated invoice generation for your retainer clients."
          action={
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
            >
              + Create Schedule
            </button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-6 py-3">Client</th>
                  <th className="px-6 py-3">Frequency</th>
                  <th className="px-6 py-3">Next Run</th>
                  <th className="px-6 py-3">Template Amount</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((rec) => {
                  const baseTotal = rec.templateJson.items.reduce(
                    (sum, it) => sum + it.quantity * it.rate,
                    0,
                  );
                  return (
                    <tr key={rec.id} className="hover:bg-slate-50">
                      <td className="px-6 py-3.5">
                        <p className="font-medium text-slate-900">{rec.client?.name}</p>
                        <p className="text-xs text-slate-500">
                          {rec.templateJson.items[0]?.description}
                        </p>
                      </td>
                      <td className="px-6 py-3.5 font-medium text-slate-700">{rec.frequency}</td>
                      <td className="px-6 py-3.5 text-slate-600">{formatDate(rec.nextRunAt)}</td>
                      <td className="px-6 py-3.5 font-medium text-slate-900">
                        {formatINR(baseTotal)} + GST
                      </td>
                      <td className="px-6 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            rec.active
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {rec.active ? 'Active' : 'Paused'}
                        </span>
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => toggleMutation.mutate({ id: rec.id, active: rec.active })}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          {rec.active ? (
                            <>
                              <Pause className="h-3.5 w-3.5" /> Pause
                            </>
                          ) : (
                            <>
                              <Play className="h-3.5 w-3.5" /> Resume
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Recurring Schedule">
        <form onSubmit={handleCreate} className="space-y-4">
          {formError ? (
            <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {formError}
            </div>
          ) : null}

          <div>
            <label className="block text-sm font-medium text-slate-700">Client *</label>
            <select
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Select client...</option>
              {(clientsQuery.data?.items ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">Frequency</label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as Frequency)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
              >
                <option value="WEEKLY">Weekly</option>
                <option value="MONTHLY">Monthly</option>
                <option value="QUARTERLY">Quarterly</option>
                <option value="YEARLY">Yearly</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Next Run Date</label>
              <input
                type="date"
                value={nextRunAt}
                onChange={(e) => setNextRunAt(e.target.value)}
                required
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Ends At (opt.)</label>
              <input
                type="date"
                value={endsAt}
                onChange={(e) => setEndsAt(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">Line Item Description *</label>
            <input
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Monthly Website Retainer"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">Qty</label>
              <input
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Rate (₹)</label>
              <input
                type="number"
                step="0.01"
                min={0}
                value={rateRupees}
                onChange={(e) => setRateRupees(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">GST %</label>
              <select
                value={gstRate}
                onChange={(e) => setGstRate(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
              >
                {GST_RATES.map((r) => (
                  <option key={r} value={r}>
                    {r}%
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 items-center">
            <div>
              <label className="block text-xs font-medium text-slate-700">Due in (days)</label>
              <input
                type="number"
                min={0}
                max={365}
                value={dueInDays}
                onChange={(e) => setDueInDays(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
              />
            </div>
            <label className="mt-5 flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={autoSend}
                onChange={(e) => setAutoSend(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600"
              />
              Create directly as SENT
            </label>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {createMutation.isPending ? 'Creating...' : 'Create Schedule'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
