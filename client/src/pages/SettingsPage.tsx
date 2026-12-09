import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { updateBusinessApi } from '../api/auth';
import { getApiErrorMessage } from '../api/http';
import { useAuth } from '../context/AuthContext';
import { INDIAN_STATES } from '../utils/format';

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

const businessSchema = z.object({
  name: z.string().trim().min(2, 'Name is required'),
  businessName: z.string().optional(),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => v === '' || GSTIN_REGEX.test(v), 'GSTIN must be 15 valid characters')
    .optional(),
  state: z.string().optional(),
  address: z.string().max(300).optional(),
  logoUrl: z
    .string()
    .trim()
    .refine((v) => v === '' || /^https?:\/\//i.test(v), 'Must be an http:// or https:// URL')
    .optional(),
  invoicePrefix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{2,10}$/, '2-10 alphanumeric characters'),
});

type BusinessValues = z.infer<typeof businessSchema>;

export function SettingsPage() {
  const { user, setUser } = useAuth();
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<BusinessValues>({
    resolver: zodResolver(businessSchema),
    defaultValues: {
      name: user?.name ?? '',
      businessName: user?.businessName ?? '',
      gstin: user?.gstin ?? '',
      state: user?.state ?? '',
      address: user?.address ?? '',
      logoUrl: user?.logoUrl ?? '',
      invoicePrefix: user?.invoicePrefix ?? 'INV',
    },
  });

  const onSubmit = async (values: BusinessValues) => {
    setSavedMsg(null);
    setErrorMsg(null);
    try {
      const updated = await updateBusinessApi({
        name: values.name,
        businessName: values.businessName || null,
        gstin: values.gstin || null,
        state: values.state || null,
        address: values.address || null,
        logoUrl: values.logoUrl || null,
        invoicePrefix: values.invoicePrefix,
      });
      setUser(updated);
      setSavedMsg('Business profile updated successfully.');
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Business Settings</h1>
        <p className="text-sm text-slate-500">
          Your state determines CGST+SGST vs IGST automatically on all new invoices.
        </p>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        {savedMsg ? (
          <div className="rounded-lg bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">
            {savedMsg}
          </div>
        ) : null}
        {errorMsg ? (
          <div className="rounded-lg bg-rose-50 px-4 py-2.5 text-sm text-rose-700">{errorMsg}</div>
        ) : null}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-slate-700">Your Name *</label>
            <input
              {...register('name')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
            {errors.name ? <p className="mt-1 text-xs text-rose-600">{errors.name.message}</p> : null}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">Business Name</label>
            <input
              {...register('businessName')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-slate-700">GSTIN (15 chars)</label>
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
            <label className="block text-sm font-medium text-slate-700">Business State</label>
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
          <label className="block text-sm font-medium text-slate-700">Business Address</label>
          <textarea
            {...register('address')}
            rows={2}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-slate-700">Invoice Prefix *</label>
            <input
              {...register('invoicePrefix')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
            {errors.invoicePrefix ? (
              <p className="mt-1 text-xs text-rose-600">{errors.invoicePrefix.message}</p>
            ) : null}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">Logo URL (optional)</label>
            <input
              {...register('logoUrl')}
              placeholder="https://..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
            {errors.logoUrl ? (
              <p className="mt-1 text-xs text-rose-600">{errors.logoUrl.message}</p>
            ) : null}
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 disabled:opacity-50"
          >
            {isSubmitting ? 'Saving...' : 'Save Business Profile'}
          </button>
        </div>
      </form>
    </div>
  );
}
