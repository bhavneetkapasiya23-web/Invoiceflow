import React, { useEffect, useState } from 'react';
import { formatINR, paiseToRupees, rupeesToPaise } from '../utils/format';
import { Modal } from './Modal';

export function RecordPaymentModal({
  open,
  onClose,
  balanceDuePaise,
  onSubmit,
  isSaving,
  error,
}: {
  open: boolean;
  onClose: () => void;
  balanceDuePaise: number;
  onSubmit: (payload: {
    amount: number;
    method: 'cash' | 'bank_transfer' | 'upi' | 'cheque' | 'other';
  }) => Promise<void>;
  isSaving: boolean;
  error?: string | null;
}) {
  const [amountRupees, setAmountRupees] = useState(String(paiseToRupees(balanceDuePaise)));
  const [method, setMethod] = useState<'cash' | 'bank_transfer' | 'upi' | 'cheque' | 'other'>(
    'bank_transfer',
  );

  useEffect(() => {
    if (open) {
      setAmountRupees(String(paiseToRupees(balanceDuePaise)));
    }
  }, [open, balanceDuePaise]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const paise = rupeesToPaise(Number(amountRupees));
    await onSubmit({ amount: paise, method });
  };

  return (
    <Modal open={open} onClose={onClose} title="Record Manual Payment">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error ? (
          <div className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>
        ) : null}

        <div className="rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-600">
          Remaining balance due:{' '}
          <span className="font-semibold text-slate-900">{formatINR(balanceDuePaise)}</span>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700">Amount Received (₹)</label>
          <input
            type="number"
            step="0.01"
            min="0.01"
            max={paiseToRupees(balanceDuePaise)}
            required
            value={amountRupees}
            onChange={(e) => setAmountRupees(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700">Payment Method</label>
          <select
            value={method}
            onChange={(e) => setMethod(e.target.value as typeof method)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          >
            <option value="bank_transfer">Bank Transfer (NEFT / IMPS)</option>
            <option value="upi">UPI</option>
            <option value="cash">Cash</option>
            <option value="cheque">Cheque</option>
            <option value="other">Other</option>
          </select>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            {isSaving ? 'Recording...' : 'Record Payment'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
