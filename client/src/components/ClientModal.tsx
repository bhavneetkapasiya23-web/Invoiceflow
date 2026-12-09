import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Client } from '../types';
import { GSTIN_REGEX, INDIAN_STATES } from '../utils/format';
import { GlassButton, GlassDialog, GlassInput, GlassSelect, GlassTextarea } from './glass';

const clientSchema = z.object({
  name: z.string().trim().min(2, 'Client name must be at least 2 characters'),
  email: z.string().trim().email('Enter a valid email address'),
  gstin: z
    .string()
    .trim()
    .optional()
    .refine((val) => !val || GSTIN_REGEX.test(val.toUpperCase()), {
      message: 'GSTIN must be a valid 15-character Indian GSTIN (e.g. 27AAACV5512N1Z4)',
    }),
  state: z.string().min(1, 'Select a state for accurate GST calculation'),
  address: z.string().trim().max(300, 'Address is too long').optional(),
});

export type ClientFormValues = z.infer<typeof clientSchema>;

interface ClientModalProps {
  open: boolean;
  onClose: () => void;
  initial?: Client | null;
  onSubmit: (values: ClientFormValues) => Promise<void>;
  isSaving: boolean;
  error?: string | null;
}

const STATE_OPTIONS = INDIAN_STATES.map((s) => ({ value: s, label: s }));

export function ClientModal({
  open,
  onClose,
  initial,
  onSubmit,
  isSaving,
  error,
}: ClientModalProps) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ClientFormValues>({
    resolver: zodResolver(clientSchema),
    defaultValues: {
      name: '',
      email: '',
      gstin: '',
      state: 'Uttar Pradesh',
      address: '',
    },
  });

  useEffect(() => {
    if (open) {
      reset({
        name: initial?.name ?? '',
        email: initial?.email ?? '',
        gstin: initial?.gstin ?? '',
        state: initial?.state ?? 'Uttar Pradesh',
        address: initial?.address ?? '',
      });
    }
  }, [open, initial, reset]);

  return (
    <GlassDialog
      open={open}
      onClose={onClose}
      title={initial ? 'Edit client' : 'Add new client'}
      description="Client state determines whether CGST + SGST or IGST applies on their invoices."
      footer={
        <>
          <GlassButton variant="ghost" onClick={onClose}>
            Cancel
          </GlassButton>
          <GlassButton
            variant="primary"
            type="submit"
            form="client-dialog-form"
            loading={isSaving}
          >
            {initial ? 'Save changes' : 'Add client'}
          </GlassButton>
        </>
      }
    >
      <form id="client-dialog-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {error ? (
          <div
            role="alert"
            className="rounded-glass-sm border border-rosemuted-200 bg-rosemuted-50 px-3.5 py-2.5 text-xs font-medium text-rosemuted-700"
          >
            {error}
          </div>
        ) : null}

        <GlassInput
          label="Client or company name"
          placeholder="e.g. Aarav Retail Pvt Ltd"
          error={errors.name?.message}
          {...register('name')}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <GlassInput
            label="Billing email"
            type="email"
            placeholder="billing@company.in"
            error={errors.email?.message}
            {...register('email')}
          />

          <GlassSelect
            label="State"
            options={STATE_OPTIONS}
            placeholder="Select state"
            error={errors.state?.message}
            {...register('state')}
          />
        </div>

        <GlassInput
          label="GSTIN (optional)"
          placeholder="27AAACV5512N1Z4"
          maxLength={15}
          hint="15-character GST Identification Number"
          className="font-mono uppercase"
          error={errors.gstin?.message}
          {...register('gstin')}
        />

        <GlassTextarea
          label="Billing address"
          rows={2}
          placeholder="Street, city, state, PIN code"
          error={errors.address?.message}
          {...register('address')}
        />
      </form>
    </GlassDialog>
  );
}
