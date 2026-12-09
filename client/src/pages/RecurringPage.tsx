import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Controller, useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { motion, useReducedMotion } from 'framer-motion';
import {
  CalendarClock,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
  Send,
  Trash2,
} from 'lucide-react';
import { listClientsApi } from '../api/clients';
import {
  createRecurringApi,
  deleteRecurringApi,
  listRecurringApi,
  toggleRecurringApi,
  updateRecurringApi,
} from '../api/recurring';
import {
  GLASS_SPRING,
  GlassBadge,
  GlassButton,
  GlassCard,
  GlassDialog,
  GlassInput,
  GlassSelect,
  GlassSkeleton,
  GlassSwitch,
  GlassTextarea,
  useToast,
} from '../components/glass';
import { EmptyState, ErrorState, PageTransition } from '../components/StateViews';
import { useAuth } from '../context/AuthContext';
import { Frequency, RecurringInvoice } from '../types';
import {
  formatDate,
  formatINR,
  GST_RATES,
  paiseToRupees,
  previewGst,
  rupeesToPaise,
  toDateInputValue,
} from '../utils/format';

const FREQUENCY_OPTIONS: Array<{ value: Frequency; label: string }> = [
  { value: 'WEEKLY', label: 'Weekly' },
  { value: 'MONTHLY', label: 'Monthly' },
  { value: 'QUARTERLY', label: 'Quarterly' },
  { value: 'YEARLY', label: 'Yearly' },
];

const FREQUENCY_LABEL: Record<Frequency, string> = {
  WEEKLY: 'Weekly',
  MONTHLY: 'Monthly',
  QUARTERLY: 'Quarterly',
  YEARLY: 'Yearly',
};

const GST_OPTIONS = GST_RATES.map((r) => ({ value: String(r), label: `${r}%` }));

const recurringItemSchema = z.object({
  description: z.string().trim().min(2, 'Enter a description'),
  quantity: z.coerce.number().int().min(1, 'Min 1'),
  rateRupees: z.coerce.number().min(0, 'Min 0'),
  gstRate: z.coerce.number().refine((v) => GST_RATES.includes(v as (typeof GST_RATES)[number]), {
    message: 'Select GST %',
  }),
});

const recurringFormSchema = z.object({
  clientId: z.string().min(1, 'Select a client'),
  frequency: z.enum(['WEEKLY', 'MONTHLY', 'QUARTERLY', 'YEARLY']),
  nextRunAt: z.string().min(1, 'Pick next billing date'),
  dueInDays: z.coerce.number().int().min(0).max(180),
  autoSend: z.boolean(),
  notes: z.string().max(400).optional(),
  items: z.array(recurringItemSchema).min(1, 'Add at least one line item'),
});

type RecurringFormValues = z.infer<typeof recurringFormSchema>;

export function RecurringPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const prefersReducedMotion = useReducedMotion();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<RecurringInvoice | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RecurringInvoice | null>(null);

  const recurringQuery = useQuery({
    queryKey: ['recurring'],
    queryFn: listRecurringApi,
  });

  const clientsQuery = useQuery({
    queryKey: ['clients', { limit: 100 }],
    queryFn: () => listClientsApi({ limit: 100 }),
  });

  const clients = useMemo(() => clientsQuery.data?.items ?? [], [clientsQuery.data]);
  const clientOptions = clients.map((c) => ({
    value: c.id,
    label: `${c.name}${c.state ? ` (${c.state})` : ''}`,
  }));

  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<RecurringFormValues>({
    resolver: zodResolver(recurringFormSchema),
    defaultValues: {
      clientId: '',
      frequency: 'MONTHLY',
      nextRunAt: toDateInputValue(),
      dueInDays: user?.defaultDueDays ?? 15,
      autoSend: true,
      notes: '',
      items: [{ description: '', quantity: 1, rateRupees: 0, gstRate: 18 }],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'items',
  });

  const watchedItems = watch('items');
  const watchedClientId = watch('clientId');
  const selectedClientState =
    clients.find((c) => c.id === watchedClientId)?.state ?? null;

  const livePreview = previewGst(
    user?.state,
    selectedClientState,
    (watchedItems ?? []).map((item) => ({
      quantity: Number(item.quantity) || 0,
      ratePaise: rupeesToPaise(Number(item.rateRupees) || 0),
      discountPaise: 0,
      gstRate: Number(item.gstRate) || 0,
    })),
  );

  useEffect(() => {
    if (!dialogOpen) return;
    if (editing) {
      reset({
        clientId: editing.clientId,
        frequency: editing.frequency,
        nextRunAt: toDateInputValue(editing.nextRunAt),
        dueInDays: editing.templateJson.dueInDays,
        autoSend: editing.templateJson.autoSend,
        notes: editing.templateJson.notes ?? '',
        items: editing.templateJson.items.map((it) => ({
          description: it.description,
          quantity: it.quantity,
          rateRupees: paiseToRupees(it.rate),
          gstRate: it.gstRate,
        })),
      });
    } else {
      const nextMonth = new Date();
      nextMonth.setDate(nextMonth.getDate() + 7);
      reset({
        clientId: clients[0]?.id ?? '',
        frequency: 'MONTHLY',
        nextRunAt: toDateInputValue(nextMonth),
        dueInDays: user?.defaultDueDays ?? 15,
        autoSend: true,
        notes: user?.defaultNotes ?? '',
        items: [{ description: 'Monthly retainer services', quantity: 1, rateRupees: 45000, gstRate: 18 }],
      });
    }
  }, [dialogOpen, editing, reset, clients, user]);

  const saveMutation = useMutation({
    mutationFn: async (values: RecurringFormValues) => {
      const payload = {
        clientId: values.clientId,
        frequency: values.frequency,
        nextRunAt: values.nextRunAt,
        active: editing ? editing.active : true,
        templateJson: {
          dueInDays: values.dueInDays,
          autoSend: values.autoSend,
          notes: values.notes?.trim() || null,
          items: values.items.map((it) => ({
            description: it.description.trim(),
            quantity: it.quantity,
            rate: rupeesToPaise(it.rateRupees),
            discount: 0,
            gstRate: it.gstRate,
          })),
        },
      };
      if (editing) {
        return updateRecurringApi(editing.id, payload);
      }
      return createRecurringApi(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recurring'] });
      toast({
        tone: 'success',
        title: editing ? 'Schedule updated' : 'Recurring schedule created',
        description: 'Invoices will be generated automatically on the scheduled date.',
      });
      setDialogOpen(false);
      setEditing(null);
    },
    onError: (err) => {
      toast({
        tone: 'error',
        title: 'Unable to save schedule',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      toggleRecurringApi(id, active),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['recurring'] });
      toast({
        tone: updated.active ? 'success' : 'info',
        title: updated.active ? 'Schedule resumed' : 'Schedule paused',
        description: `${updated.client?.name ?? 'Client'} billing is now ${
          updated.active ? 'active' : 'paused'
        }.`,
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteRecurringApi(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recurring'] });
      toast({
        tone: 'success',
        title: 'Schedule deleted',
      });
      setDeleteTarget(null);
    },
  });

  const schedules = recurringQuery.data ?? [];
  const activeCount = schedules.filter((s) => s.active).length;

  return (
    <PageTransition className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Recurring invoices
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Automate retainers and subscriptions with scheduled GST invoice runs.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {schedules.length > 0 ? (
            <GlassBadge tone="sage">{activeCount} active</GlassBadge>
          ) : null}
          <GlassButton
            variant="primary"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={() => {
              setEditing(null);
              setDialogOpen(true);
            }}
          >
            New schedule
          </GlassButton>
        </div>
      </div>

      {/* Content */}
      {recurringQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <GlassCard key={i} variant="glass" padding="md">
              <GlassSkeleton className="h-5 w-44" />
              <GlassSkeleton className="mt-3 h-4 w-32" />
              <GlassSkeleton className="mt-6 h-10 w-full" />
            </GlassCard>
          ))}
        </div>
      ) : recurringQuery.isError ? (
        <ErrorState
          message={
            recurringQuery.error instanceof Error
              ? recurringQuery.error.message
              : 'Unable to load recurring schedules.'
          }
          onRetry={() => recurringQuery.refetch()}
        />
      ) : schedules.length === 0 ? (
        <EmptyState
          icon={<Repeat className="h-6 w-6" />}
          title="No recurring schedules yet"
          description="Set up automated weekly, monthly, or quarterly invoices for retainer clients."
          action={
            <GlassButton
              variant="primary"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => {
                setEditing(null);
                setDialogOpen(true);
              }}
            >
              Create first schedule
            </GlassButton>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {schedules.map((rec, idx) => {
            const estimate = previewGst(
              user?.state,
              rec.client?.state,
              rec.templateJson.items.map((it) => ({
                quantity: it.quantity,
                ratePaise: it.rate,
                discountPaise: it.discount,
                gstRate: it.gstRate,
              })),
            );

            return (
              <motion.div
                key={rec.id}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  ...GLASS_SPRING,
                  delay: prefersReducedMotion ? 0 : Math.min(idx * 0.05, 0.25),
                }}
              >
                <GlassCard
                  variant="glass"
                  padding="md"
                  className={`flex h-full flex-col justify-between transition-opacity ${
                    rec.active ? '' : 'opacity-80'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="truncate text-base font-semibold text-slate-900">
                            {rec.client?.name ?? 'Unknown client'}
                          </h2>
                          <GlassBadge tone="accent">
                            {FREQUENCY_LABEL[rec.frequency]}
                          </GlassBadge>
                          <GlassBadge tone={rec.active ? 'sage' : 'neutral'}>
                            {rec.active ? 'Active' : 'Paused'}
                          </GlassBadge>
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                          {rec.client?.email ?? '—'} · {rec.client?.state ?? 'State not set'}
                        </p>
                      </div>

                      <GlassSwitch
                        checked={rec.active}
                        disabled={toggleMutation.isPending}
                        ariaLabel={`Toggle ${rec.client?.name ?? 'schedule'} active state`}
                        onChange={(nextActive) =>
                          toggleMutation.mutate({ id: rec.id, active: nextActive })
                        }
                      />
                    </div>

                    {/* Line items summary */}
                    <div className="mt-4 rounded-glass-sm border border-white/80 bg-white/65 p-3.5">
                      <div className="space-y-1.5">
                        {rec.templateJson.items.map((item, i) => (
                          <div
                            key={`${rec.id}-item-${i}`}
                            className="flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="truncate text-slate-700">
                              {item.description}{' '}
                              <span className="text-slate-400">× {item.quantity}</span>
                            </span>
                            <span className="shrink-0 font-medium text-slate-800 tabular-money">
                              {formatINR(item.rate * item.quantity)}
                            </span>
                          </div>
                        ))}
                      </div>
                      <div className="mt-2.5 flex items-center justify-between border-t border-slate-200/70 pt-2.5">
                        <span className="text-xs font-medium text-slate-500">
                          Est. cycle total ({estimate.isIntraState ? 'CGST+SGST' : 'IGST'})
                        </span>
                        <span className="text-sm font-bold text-slate-900 tabular-money">
                          {formatINR(estimate.total)}
                        </span>
                      </div>
                    </div>

                    {/* Metadata */}
                    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        <CalendarClock className="h-3.5 w-3.5 text-accent-600" />
                        Next run:{' '}
                        <strong className="font-semibold text-slate-800">
                          {formatDate(rec.nextRunAt)}
                        </strong>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Send className="h-3.5 w-3.5 text-slate-400" />
                        {rec.templateJson.autoSend ? 'Auto-send enabled' : 'Save as draft'}
                      </span>
                      <span>
                        {rec._count?.invoices ?? 0} generated
                      </span>
                    </div>
                  </div>

                  {/* Card Footer */}
                  <div className="mt-5 flex items-center justify-between gap-2 border-t border-white/70 pt-3.5">
                    <GlassButton
                      variant="secondary"
                      size="sm"
                      leftIcon={
                        rec.active ? (
                          <Pause className="h-3.5 w-3.5" />
                        ) : (
                          <Play className="h-3.5 w-3.5" />
                        )
                      }
                      onClick={() =>
                        toggleMutation.mutate({ id: rec.id, active: !rec.active })
                      }
                    >
                      {rec.active ? 'Pause' : 'Resume'}
                    </GlassButton>

                    <div className="flex items-center gap-1.5">
                      <GlassButton
                        variant="ghost"
                        size="sm"
                        leftIcon={<Pencil className="h-3.5 w-3.5" />}
                        onClick={() => {
                          setEditing(rec);
                          setDialogOpen(true);
                        }}
                      >
                        Edit
                      </GlassButton>
                      <GlassButton
                        variant="ghost"
                        size="sm"
                        aria-label="Delete schedule"
                        onClick={() => setDeleteTarget(rec)}
                        className="text-rosemuted-700 hover:text-rosemuted-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </GlassButton>
                    </div>
                  </div>
                </GlassCard>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Recurring Schedule Dialog */}
      <GlassDialog
        open={dialogOpen}
        onClose={() => {
          setDialogOpen(false);
          setEditing(null);
        }}
        title={editing ? 'Edit recurring schedule' : 'Create recurring schedule'}
        description="Configure the billing cadence and line items for automated GST invoicing."
        size="lg"
        footer={
          <>
            <GlassButton
              variant="ghost"
              onClick={() => {
                setDialogOpen(false);
                setEditing(null);
              }}
            >
              Cancel
            </GlassButton>
            <GlassButton
              variant="primary"
              type="submit"
              form="recurring-schedule-form"
              loading={saveMutation.isPending}
            >
              {editing ? 'Save changes' : 'Create schedule'}
            </GlassButton>
          </>
        }
      >
        <form
          id="recurring-schedule-form"
          onSubmit={handleSubmit((values) => saveMutation.mutate(values))}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <GlassSelect
              label="Client"
              options={clientOptions}
              placeholder="Choose client"
              error={errors.clientId?.message}
              {...register('clientId')}
            />
            <GlassSelect
              label="Frequency"
              options={FREQUENCY_OPTIONS}
              error={errors.frequency?.message}
              {...register('frequency')}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <GlassInput
              label="Next run date"
              type="date"
              error={errors.nextRunAt?.message}
              {...register('nextRunAt')}
            />
            <GlassInput
              label="Payment due (days)"
              type="number"
              min={0}
              max={180}
              error={errors.dueInDays?.message}
              {...register('dueInDays')}
            />
          </div>

          <div className="rounded-glass-sm border border-white/90 bg-white/65 px-4 py-3">
            <Controller
              control={control}
              name="autoSend"
              render={({ field }) => (
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-slate-900">
                      Auto-send invoice to client
                    </p>
                    <p className="text-xs text-slate-500">
                      Email the generated GST invoice automatically instead of saving as draft.
                    </p>
                  </div>
                  <GlassSwitch
                    checked={field.value}
                    onChange={field.onChange}
                    ariaLabel="Auto-send invoice to client"
                  />
                </div>
              )}
            />
          </div>

          {/* Template Line Items */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Line items
              </label>
              <GlassButton
                variant="secondary"
                size="sm"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={() =>
                  append({ description: '', quantity: 1, rateRupees: 0, gstRate: 18 })
                }
              >
                Add item
              </GlassButton>
            </div>

            <div className="space-y-2.5">
              {fields.map((field, index) => (
                <div
                  key={field.id}
                  className="grid grid-cols-12 gap-2 rounded-glass-sm border border-white/90 bg-white/75 p-3"
                >
                  <div className="col-span-12 sm:col-span-5">
                    <GlassInput
                      aria-label="Item description"
                      placeholder="Service description"
                      error={errors.items?.[index]?.description?.message}
                      {...register(`items.${index}.description`)}
                    />
                  </div>
                  <div className="col-span-4 sm:col-span-2">
                    <GlassInput
                      aria-label="Quantity"
                      type="number"
                      min={1}
                      placeholder="Qty"
                      error={errors.items?.[index]?.quantity?.message}
                      {...register(`items.${index}.quantity`)}
                    />
                  </div>
                  <div className="col-span-5 sm:col-span-2">
                    <GlassInput
                      aria-label="Rate in INR"
                      type="number"
                      step="0.01"
                      min={0}
                      placeholder="Rate ₹"
                      error={errors.items?.[index]?.rateRupees?.message}
                      {...register(`items.${index}.rateRupees`)}
                    />
                  </div>
                  <div className="col-span-3 sm:col-span-2">
                    <GlassSelect
                      aria-label="GST rate"
                      options={GST_OPTIONS}
                      {...register(`items.${index}.gstRate`)}
                    />
                  </div>
                  <div className="col-span-12 flex items-center justify-end sm:col-span-1">
                    {fields.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => remove(index)}
                        aria-label="Remove item"
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-rosemuted-50 hover:text-rosemuted-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between rounded-glass-sm bg-accent-50/70 px-4 py-2.5 text-xs border border-accent-200/60">
              <span className="font-medium text-accent-900">
                Estimated total ({livePreview.isIntraState ? 'CGST + SGST' : 'IGST'} preview)
              </span>
              <span className="text-sm font-bold text-accent-800 tabular-money">
                {formatINR(livePreview.total)}
              </span>
            </div>
          </div>

          <GlassTextarea
            label="Invoice notes (optional)"
            rows={2}
            placeholder="Payment instructions or retainer reference..."
            {...register('notes')}
          />
        </form>
      </GlassDialog>

      {/* Delete Confirmation */}
      <GlassDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete recurring schedule?"
        description="Existing generated invoices will remain untouched."
        size="sm"
        footer={
          <>
            <GlassButton variant="ghost" onClick={() => setDeleteTarget(null)}>
              Cancel
            </GlassButton>
            <GlassButton
              variant="danger"
              loading={deleteMutation.isPending}
              onClick={() => {
                if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
              }}
            >
              Delete schedule
            </GlassButton>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          Future automated billing for{' '}
          <strong className="font-semibold text-slate-900">
            {deleteTarget?.client?.name ?? 'this client'}
          </strong>{' '}
          will stop immediately.
        </p>
      </GlassDialog>
    </PageTransition>
  );
}
