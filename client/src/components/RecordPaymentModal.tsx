import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { PaymentMethod } from '../types';
import { formatINR, paiseToRupees, rupeesToPaise } from '../utils/format';
import { GlassButton, GlassDialog, GlassInput, GlassSelect } from './glass';

const METHOD_OPTIONS = [
  { value: 'upi', label: 'UPI' },
  { value: 'bank_transfer', label: 'NEFT / IMPS / Bank transfer' },
  { value: 'stripe', label: 'Online card / Stripe' },
  { value: 'cash', label: 'Cash' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'other', label: 'Other' },
];

interface RecordPaymentModalProps {
  open: boolean;
  onClose: () => void;
  balanceDuePaise: number;
  onSubmit: (payload: {
    amount: number;
    method: PaymentMethod;
    reference?: string;
  }) => Promise<void>;
  isSaving: boolean;
  error?: string | null;
}

export function RecordPaymentModal({
  open,
  onClose,
  balanceDuePaise,
  onSubmit,
  isSaving,
  error,
}: RecordPaymentModalProps) {
  const maxRupees = paiseToRupees(balanceDuePaise);

  const schema = z.object({
    amountRupees: z.coerce
      .number()
      .positive('Enter an amount greater than ₹0')
      .max(maxRupees, `Cannot exceed balance due (${formatINR(balanceDuePaise)})`),
    method: z.enum(['stripe', 'upi', 'bank_transfer', 'cash', 'cheque', 'other']),
    reference: z.string().trim().max(80).optional(),
  });

  type FormValues = z.infer<typeof schema>;

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      amountRupees: maxRupees,
      method: 'bank_transfer',
      reference: '',
    },
  });

  useEffect(() => {
    if (open) {
      reset({
        amountRupees: maxRupees,
        method: 'bank_transfer',
        reference: '',
      });
    }
  }, [open, maxRupees, reset]);

  const handleFormSubmit = async (values: FormValues) => {
    await onSubmit({
      amount: rupeesToPaise(values.amountRupees),
      method: values.method,
      reference: values.reference,
    });
  };

  return (
    <GlassDialog
      open={open}
      onClose={onClose}
      title="Record payment"
      description={`Remaining balance due: ${formatINR(balanceDuePaise)}`}
      size="sm"
      footer={
        <>
          <GlassButton variant="ghost" onClick={onClose}>
            Cancel
          </GlassButton>
          <GlassButton
            variant="primary"
            type="submit"
            form="record-payment-form"
            loading={isSaving}
          >
            Save payment
          </GlassButton>
        </>
      }
    >
      <form id="record-payment-form" onSubmit={handleSubmit(handleFormSubmit)} className="space-y-4">
        {error ? (
          <div
            role="alert"
            className="rounded-glass-sm border border-rosemuted-200 bg-rosemuted-50 px-3.5 py-2.5 text-xs font-medium text-rosemuted-700"
          >
            {error}
          </div>
        ) : null}

        <GlassInput
          label="Amount received (₹)"
          type="number"
          step="0.01"
          className="tabular-money"
          error={errors.amountRupees?.message}
          {...register('amountRupees')}
        />

        <GlassSelect
          label="Payment method"
          options={METHOD_OPTIONS}
          error={errors.method?.message}
          {...register('method')}
        />

        <GlassInput
          label="Reference / UTR (optional)"
          placeholder="e.g. NEFT/HDFC20269921"
          className="font-mono text-xs"
          error={errors.reference?.message}
          {...register('reference')}
        />
      </form>
    </GlassDialog>
  );
}
