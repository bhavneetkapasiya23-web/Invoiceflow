import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Client } from '../types';
import { INDIAN_STATES } from '../utils/format';
import { Modal } from './Modal';

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

const clientFormSchema = z.object({
  name: z.string().trim().min(2, 'Client name is required'),
  email: z.string().trim().email('Valid email is required'),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => v === '' || GSTIN_REGEX.test(v), 'GSTIN must be 15 valid characters')
    .optional(),
  state: z.string().optional(),
  address: z.string().max(300).optional(),
});

export type ClientFormValues = z.infer<typeof clientFormSchema>;

export function ClientModal({
  open,
  onClose,
  initialClient,
  onSubmit,
  isSaving,
  error,
}: {
  open: boolean;
  onClose: () => void;
  initialClient?: Client | null;
  onSubmit: (values: ClientFormValues) => Promise<void>;
  isSaving: boolean;
  error?: string | null;
}) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ClientFormValues>({
    resolver: zodResolver(clientFormSchema),
    defaultValues: {
      name: '',
      email: '',
      gstin: '',
      state: '',
      address: '',
    },
  });

  useEffect(() => {
    if (open) {
      reset({
        name: initialClient?.name ?? '',
        email: initialClient?.email ?? '',
        gstin: initialClient?.gstin ?? '',
        state: initialClient?.state ?? '',
        address: initialClient?.address ?? '',
      });
    }
  }, [open, initialClient, reset]);

  return (
    <Modal open={open} onClose={onClose} title={initialClient ? 'Edit Client' : 'Add Client'}>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {error ? (
          <div className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>
        ) : null}

        <div>
          <label className="block text-sm font-medium text-slate-700">Client Name *</label>
          <input
            {...register('name')}
            placeholder="e.g. Aarav Retail Pvt Ltd"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
          {errors.name ? <p className="mt-1 text-xs text-rose-600">{errors.name.message}</p> : null}
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700">Email *</label>
          <input
            type="email"
            {...register('email')}
            placeholder="billing@company.in"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
          {errors.email ? (
            <p className="mt-1 text-xs text-rose-600">{errors.email.message}</p>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-slate-700">GSTIN</label>
            <input
              {...register('gstin')}
              placeholder="09AABCP1234F1Z5"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
            {errors.gstin ? (
              <p className="mt-1 text-xs text-rose-600">{errors.gstin.message}</p>
            ) : null}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">State</label>
            <select
              {...register('state')}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="">Select state...</option>
              {INDIAN_STATES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700">Address</label>
          <textarea
            {...register('address')}
            rows={2}
            placeholder="Street, City, PIN"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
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
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {isSaving ? 'Saving...' : initialClient ? 'Save Changes' : 'Create Client'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
