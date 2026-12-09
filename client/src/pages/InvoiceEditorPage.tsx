import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  GripVertical,
  Plus,
  Save,
  Send,
  Sparkles,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { z } from 'zod';
import { generateAiInvoiceDraftApi } from '../api/ai';
import { createClientApi, listClientsApi } from '../api/clients';
import { getApiErrorMessage } from '../api/http';
import { createInvoiceApi, getInvoiceApi, updateInvoiceApi } from '../api/invoices';
import { ClientFormValues, ClientModal } from '../components/ClientModal';
import {
  GlassBadge,
  GlassButton,
  GlassCard,
  GlassInput,
  GlassSelect,
  GlassSkeleton,
  GlassTextarea,
  useToast,
} from '../components/glass';
import { ErrorState, PageTransition } from '../components/StateViews';
import { useAuth } from '../context/AuthContext';
import {
  formatINR,
  GST_RATES,
  paiseToRupees,
  previewGst,
  rupeesToPaise,
  toDateInputValue,
} from '../utils/format';

const lineItemSchema = z.object({
  description: z.string().trim().min(1, 'Description is required'),
  quantity: z.coerce.number().int().min(1, 'Qty ≥ 1'),
  rateRupees: z.coerce.number().min(0, 'Rate ≥ 0'),
  discountRupees: z.coerce.number().min(0, 'Discount ≥ 0').default(0),
  gstRate: z.coerce.number().refine((v) => [0, 5, 12, 18, 28].includes(v), {
    message: 'Select a valid GST rate',
  }),
});

const editorSchema = z
  .object({
    clientId: z.string().min(1, 'Select a client'),
    issueDate: z.string().min(1, 'Issue date is required'),
    dueDate: z.string().min(1, 'Due date is required'),
    notes: z.string().max(1500).optional(),
    items: z.array(lineItemSchema).min(1, 'Add at least one line item'),
  })
  .refine((data) => new Date(data.dueDate) >= new Date(data.issueDate), {
    message: 'Due date must be on or after the issue date',
    path: ['dueDate'],
  });

type EditorValues = z.infer<typeof editorSchema>;

const GST_OPTIONS = GST_RATES.map((rate) => ({
  value: String(rate),
  label: `${rate}% GST`,
}));

const AI_PROMPTS = [
  'Invoice Aarav Retail for 5 hours of design at 1000 per hour',
  'Bill Verma FinTech for 12 hours of architecture consulting at 3500 with 18% GST due in 10 days',
];

export function InvoiceEditorPage() {
  const { id } = useParams<{ id: string }>();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { toast } = useToast();

  const [aiPrompt, setAiPrompt] = useState('');
  const [aiHint, setAiHint] = useState<string | null>(null);
  const [shimmerActive, setShimmerActive] = useState(false);
  const [clientModalOpen, setClientModalOpen] = useState(false);
  const [clientModalError, setClientModalError] = useState<string | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [submitMode, setSubmitMode] = useState<'draft' | 'send'>('draft');

  const clientsQuery = useQuery({
    queryKey: ['clients', 'editor'],
    queryFn: () => listClientsApi({ limit: 100 }),
  });

  const invoiceQuery = useQuery({
    queryKey: ['invoice', id],
    queryFn: () => getInvoiceApi(id!),
    enabled: isEditing,
  });

  const defaultDue = useMemo(() => {
    const days = user?.defaultDueDays ?? 15;
    return toDateInputValue(new Date(Date.now() + days * 86_400_000));
  }, [user?.defaultDueDays]);

  const {
    register,
    control,
    watch,
    reset,
    setValue,
    handleSubmit,
    formState: { errors },
  } = useForm<EditorValues>({
    resolver: zodResolver(editorSchema),
    defaultValues: {
      clientId: '',
      issueDate: toDateInputValue(new Date()),
      dueDate: defaultDue,
      notes: user?.defaultNotes ?? '',
      items: [
        {
          description: '',
          quantity: 1,
          rateRupees: 0,
          discountRupees: 0,
          gstRate: 18,
        },
      ],
    },
  });

  const { fields, append, remove, move } = useFieldArray({
    control,
    name: 'items',
  });

  useEffect(() => {
    if (isEditing && invoiceQuery.data) {
      const inv = invoiceQuery.data;
      reset({
        clientId: inv.clientId,
        issueDate: toDateInputValue(inv.issueDate),
        dueDate: toDateInputValue(inv.dueDate),
        notes: inv.notes ?? '',
        items: (inv.items ?? []).map((it) => ({
          description: it.description,
          quantity: it.quantity,
          rateRupees: paiseToRupees(it.rate),
          discountRupees: paiseToRupees(it.discount),
          gstRate: it.gstRate,
        })),
      });
    }
  }, [isEditing, invoiceQuery.data, reset]);

  const watchedClientId = watch('clientId');
  const watchedItems = watch('items');

  const clients = useMemo(() => clientsQuery.data?.items ?? [], [clientsQuery.data?.items]);
  const selectedClient = useMemo(
    () => clients.find((c) => c.id === watchedClientId) ?? null,
    [clients, watchedClientId],
  );

  const clientOptions = useMemo(
    () =>
      clients.map((c) => ({
        value: c.id,
        label: `${c.name}${c.state ? ` · ${c.state}` : ''}`,
      })),
    [clients],
  );

  const liveTotals = useMemo(
    () =>
      previewGst(
        user?.state,
        selectedClient?.state,
        (watchedItems ?? []).map((it) => ({
          quantity: Number(it.quantity) || 0,
          ratePaise: rupeesToPaise(Number(it.rateRupees) || 0),
          discountPaise: rupeesToPaise(Number(it.discountRupees) || 0),
          gstRate: Number(it.gstRate) || 0,
        })),
      ),
    [user?.state, selectedClient?.state, watchedItems],
  );

  const aiMutation = useMutation({
    mutationFn: (prompt: string) => generateAiInvoiceDraftApi(prompt),
    onSuccess: (res) => {
      setShimmerActive(true);
      const issue = new Date();
      const due = new Date(issue.getTime() + res.draft.dueInDays * 86_400_000);

      setValue('issueDate', toDateInputValue(issue), { shouldValidate: true });
      setValue('dueDate', toDateInputValue(due), { shouldValidate: true });
      setValue('notes', res.draft.notes, { shouldValidate: true });
      setValue(
        'items',
        res.draft.items.map((it) => ({
          description: it.description,
          quantity: it.quantity,
          rateRupees: paiseToRupees(it.rate),
          discountRupees: 0,
          gstRate: it.gstRate,
        })),
        { shouldValidate: true },
      );

      if (res.matchedClientId) {
        setValue('clientId', res.matchedClientId, { shouldValidate: true });
        setAiHint(`Matched client automatically and filled ${res.draft.items.length} line item.`);
      } else {
        setAiHint(
          `Filled line items for “${res.draft.clientName}”. Select an existing client or add them below.`,
        );
      }

      toast({ title: 'Draft pre-filled from your prompt' });
      window.setTimeout(() => setShimmerActive(false), 950);
    },
    onError: (err) => toast({ title: getApiErrorMessage(err), tone: 'error' }),
  });

  const addClientMutation = useMutation({
    mutationFn: (values: ClientFormValues) => createClientApi(values),
    onSuccess: (created) => {
      setClientModalError(null);
      setClientModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      setValue('clientId', created.id, { shouldValidate: true });
      toast({ title: `Added ${created.name}` });
    },
    onError: (err) => setClientModalError(getApiErrorMessage(err)),
  });

  const saveMutation = useMutation({
    mutationFn: async (vars: { values: EditorValues; mode: 'draft' | 'send' }) => {
      const payload = {
        clientId: vars.values.clientId,
        issueDate: vars.values.issueDate,
        dueDate: vars.values.dueDate,
        notes: vars.values.notes || null,
        items: vars.values.items.map((it) => ({
          description: it.description,
          quantity: Number(it.quantity),
          rate: rupeesToPaise(Number(it.rateRupees)),
          discount: rupeesToPaise(Number(it.discountRupees) || 0),
          gstRate: Number(it.gstRate),
        })),
      };

      if (isEditing && id) {
        const updated = await updateInvoiceApi(id, payload);
        if (vars.mode === 'send') {
          const { sendInvoiceApi } = await import('../api/invoices');
          await sendInvoiceApi(updated.id);
        }
        return updated;
      }

      return createInvoiceApi(payload, { sendImmediately: vars.mode === 'send' });
    },
    onSuccess: (inv, vars) => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast({
        title: vars.mode === 'send' ? `Invoice ${inv.number} sent` : `Draft ${inv.number} saved`,
      });
      navigate(`/invoices/${inv.id}`);
    },
    onError: (err) => toast({ title: getApiErrorMessage(err), tone: 'error' }),
  });

  const onSubmit = (values: EditorValues) => {
    saveMutation.mutate({ values, mode: submitMode });
  };

  const handleDragStart = (index: number) => {
    setDragIndex(index);
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    setDragOverIndex(index);
  };

  const handleDrop = (targetIndex: number) => {
    if (dragIndex !== null && dragIndex !== targetIndex) {
      move(dragIndex, targetIndex);
    }
    setDragIndex(null);
    setDragOverIndex(null);
  };

  if (isEditing && invoiceQuery.isLoading) {
    return (
      <div className="space-y-4">
        <GlassSkeleton className="h-10 w-56" />
        <GlassSkeleton className="h-96 w-full" />
      </div>
    );
  }

  if (isEditing && invoiceQuery.isError) {
    return (
      <ErrorState
        message={getApiErrorMessage(invoiceQuery.error)}
        onRetry={() => invoiceQuery.refetch()}
      />
    );
  }

  return (
    <PageTransition className="space-y-6 pb-24">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <GlassButton
            variant="secondary"
            size="sm"
            aria-label="Back to invoices"
            onClick={() => navigate(-1)}
          >
            <ArrowLeft className="h-4 w-4" />
          </GlassButton>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {isEditing ? `Edit ${invoiceQuery.data?.number}` : 'New invoice'}
            </h1>
            <p className="text-xs text-slate-600">
              Your business state: <strong className="text-slate-800">{user?.state || 'Uttar Pradesh'}</strong>
            </p>
          </div>
        </div>
      </div>

      {/* Create with AI Glass Box */}
      {!isEditing ? (
        <GlassCard variant="glass" refract padding="md">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Sparkles className="h-4 w-4 text-accent-600" aria-hidden="true" />
            <span>Create with AI</span>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Describe the bill in plain English and the editor will pre-fill client, line items, GST
            slab, and due date.
          </p>

          <div className="mt-3 flex flex-col gap-2.5 sm:flex-row">
            <div className="flex-1">
              <GlassInput
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && aiPrompt.trim()) {
                    e.preventDefault();
                    aiMutation.mutate(aiPrompt);
                  }
                }}
                placeholder='e.g. "Invoice Rahul for 5 hours of design at 1000 per hour"'
                aria-label="AI invoice prompt"
              />
            </div>
            <GlassButton
              variant="primary"
              loading={aiMutation.isPending}
              disabled={!aiPrompt.trim()}
              leftIcon={<Sparkles className="h-4 w-4" />}
              onClick={() => aiMutation.mutate(aiPrompt)}
            >
              Pre-fill editor
            </GlassButton>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
            <span>Try:</span>
            {AI_PROMPTS.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => {
                  setAiPrompt(sample);
                  aiMutation.mutate(sample);
                }}
                className="text-left text-accent-600 underline decoration-accent-200 underline-offset-2 hover:text-accent-700"
              >
                “{sample}”
              </button>
            ))}
          </div>

          {aiHint ? (
            <p className="mt-2.5 text-xs font-medium text-sage-700">{aiHint}</p>
          ) : null}
        </GlassCard>
      ) : null}

      <form id="invoice-editor-form" onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Client, Dates, Line Items, Notes */}
        <div
          className={`space-y-6 lg:col-span-8 transition-opacity ${
            shimmerActive ? 'animate-glass-shimmer rounded-glass' : ''
          }`}
        >
          {/* Client & Dates */}
          <GlassCard variant="strong" padding="md">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
              <div className="sm:col-span-6">
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <GlassSelect
                      label="Client"
                      options={clientOptions}
                      placeholder="Select a client"
                      error={errors.clientId?.message}
                      {...register('clientId')}
                    />
                  </div>
                  <GlassButton
                    variant="secondary"
                    size="md"
                    aria-label="Add new client"
                    leftIcon={<UserPlus className="h-4 w-4" />}
                    onClick={() => {
                      setClientModalError(null);
                      setClientModalOpen(true);
                    }}
                  >
                    New
                  </GlassButton>
                </div>
                {selectedClient ? (
                  <p className="mt-1.5 text-xs text-slate-500">
                    {selectedClient.email}
                    {selectedClient.gstin ? ` · GSTIN ${selectedClient.gstin}` : ''}
                  </p>
                ) : null}
              </div>

              <div className="sm:col-span-3">
                <GlassInput
                  label="Issue date"
                  type="date"
                  error={errors.issueDate?.message}
                  {...register('issueDate')}
                />
              </div>

              <div className="sm:col-span-3">
                <GlassInput
                  label="Due date"
                  type="date"
                  error={errors.dueDate?.message}
                  {...register('dueDate')}
                />
              </div>
            </div>
          </GlassCard>

          {/* Line Items Grid (Opaque glass-surface-strong for legibility) */}
          <GlassCard variant="strong" padding="md">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200/70">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Line items</h2>
                <p className="text-xs text-slate-500">
                  Drag rows to reorder · Enter rates and discounts in ₹
                </p>
              </div>
              <GlassButton
                variant="secondary"
                size="sm"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={() =>
                  append({
                    description: '',
                    quantity: 1,
                    rateRupees: 0,
                    discountRupees: 0,
                    gstRate: 18,
                  })
                }
              >
                Add item
              </GlassButton>
            </div>

            {errors.items?.root?.message ? (
              <p role="alert" className="mt-3 text-xs font-medium text-rosemuted-700">
                {errors.items.root.message}
              </p>
            ) : null}

            <div className="mt-4 space-y-3">
              {fields.map((field, idx) => {
                const row = watchedItems?.[idx];
                const qty = Number(row?.quantity) || 0;
                const rateP = rupeesToPaise(Number(row?.rateRupees) || 0);
                const discP = rupeesToPaise(Number(row?.discountRupees) || 0);
                const taxable = Math.max(0, qty * rateP - discP);
                const tax = Math.round((taxable * (Number(row?.gstRate) || 0)) / 100);
                const lineTotal = taxable + tax;

                return (
                  <div
                    key={field.id}
                    draggable
                    onDragStart={() => handleDragStart(idx)}
                    onDragOver={(e) => handleDragOver(e, idx)}
                    onDrop={() => handleDrop(idx)}
                    onDragEnd={() => {
                      setDragIndex(null);
                      setDragOverIndex(null);
                    }}
                    className={`rounded-glass-sm border bg-white/80 p-3.5 transition-colors ${
                      dragOverIndex === idx
                        ? 'border-accent-500 bg-accent-50/40'
                        : 'border-slate-200/80'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <div className="flex flex-col items-center gap-0.5 pt-2 text-slate-400">
                        <span
                          title="Drag to reorder"
                          className="cursor-grab p-1 hover:text-slate-700 active:cursor-grabbing"
                        >
                          <GripVertical className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div className="flex flex-col">
                          <button
                            type="button"
                            disabled={idx === 0}
                            aria-label="Move item up"
                            onClick={() => move(idx, idx - 1)}
                            className="p-0.5 hover:text-slate-700 disabled:opacity-25"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === fields.length - 1}
                            aria-label="Move item down"
                            onClick={() => move(idx, idx + 1)}
                            className="p-0.5 hover:text-slate-700 disabled:opacity-25"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                        </div>
                      </div>

                      <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-12">
                        <div className="sm:col-span-12">
                          <GlassInput
                            label={idx === 0 ? 'Description' : undefined}
                            aria-label={`Line item ${idx + 1} description`}
                            placeholder="e.g. UI/UX Design Sprint"
                            error={errors.items?.[idx]?.description?.message}
                            {...register(`items.${idx}.description`)}
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-3 sm:col-span-12 sm:grid-cols-12">
                          <div className="sm:col-span-2">
                            <GlassInput
                              label="Qty"
                              type="number"
                              min={1}
                              className="tabular-money"
                              error={errors.items?.[idx]?.quantity?.message}
                              {...register(`items.${idx}.quantity`)}
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <GlassInput
                              label="Rate (₹)"
                              type="number"
                              min={0}
                              step="0.01"
                              className="tabular-money"
                              error={errors.items?.[idx]?.rateRupees?.message}
                              {...register(`items.${idx}.rateRupees`)}
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <GlassInput
                              label="Discount (₹)"
                              type="number"
                              min={0}
                              step="0.01"
                              className="tabular-money"
                              error={errors.items?.[idx]?.discountRupees?.message}
                              {...register(`items.${idx}.discountRupees`)}
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <GlassSelect
                              label="GST %"
                              options={GST_OPTIONS}
                              error={errors.items?.[idx]?.gstRate?.message}
                              {...register(`items.${idx}.gstRate`)}
                            />
                          </div>
                          <div className="col-span-2 flex items-end justify-between sm:col-span-2 sm:flex-col sm:items-end sm:justify-end">
                            <span className="text-[11px] font-medium text-slate-400">Line total</span>
                            <span className="tabular-money text-sm font-bold text-slate-900 py-2">
                              {formatINR(lineTotal)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={fields.length <= 1}
                        onClick={() => remove(idx)}
                        aria-label={`Remove line item ${idx + 1}`}
                        className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-glass-sm text-slate-400 transition-colors hover:bg-rosemuted-50 hover:text-rosemuted-700 disabled:pointer-events-none disabled:opacity-30"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </GlassCard>

          {/* Notes & Terms */}
          <GlassCard variant="strong" padding="md">
            <GlassTextarea
              label="Notes & payment terms"
              rows={3}
              placeholder="Bank details, UPI ID, or payment terms shown on the invoice footer…"
              error={errors.notes?.message}
              {...register('notes')}
            />
          </GlassCard>
        </div>

        {/* Right: Live GST Preview Panel */}
        <div className="lg:col-span-4">
          <div className="lg:sticky lg:top-24 space-y-4">
            <GlassCard variant="strong" padding="md">
              <div className="flex items-start justify-between gap-2 border-b border-slate-200/70 pb-3.5">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Totals preview</h2>
                  <p className="text-xs text-slate-500">Live estimate · calculated automatically</p>
                </div>
                <GlassBadge tone={liveTotals.isIntraState ? 'sage' : 'accent'}>
                  {liveTotals.isIntraState ? 'Intra-state' : 'Inter-state'}
                </GlassBadge>
              </div>

              <div className="mt-3 rounded-glass-sm bg-white/65 px-3 py-2 text-xs text-slate-600 border border-slate-200/60">
                {selectedClient ? (
                  <>
                    Supply: <strong className="text-slate-800">{user?.state || 'Uttar Pradesh'}</strong>{' '}
                    → <strong className="text-slate-800">{selectedClient.state || 'Unset'}</strong> ·{' '}
                    {liveTotals.isIntraState ? 'CGST + SGST split' : 'IGST applies'}
                  </>
                ) : (
                  'Select a client to confirm Intra-state (CGST + SGST) vs Inter-state (IGST).'
                )}
              </div>

              <dl className="mt-4 space-y-2.5 text-sm">
                <div className="flex items-center justify-between text-slate-600">
                  <dt>Subtotal</dt>
                  <dd className="tabular-money font-medium text-slate-900">
                    {formatINR(liveTotals.subtotal)}
                  </dd>
                </div>
                {liveTotals.discountTotal > 0 ? (
                  <div className="flex items-center justify-between text-slate-600">
                    <dt>Discount</dt>
                    <dd className="tabular-money font-medium text-rosemuted-700">
                      -{formatINR(liveTotals.discountTotal)}
                    </dd>
                  </div>
                ) : null}
                <div className="flex items-center justify-between text-slate-600">
                  <dt>Taxable value</dt>
                  <dd className="tabular-money font-medium text-slate-900">
                    {formatINR(liveTotals.taxableTotal)}
                  </dd>
                </div>

                {liveTotals.isIntraState ? (
                  <>
                    <div className="flex items-center justify-between text-slate-600">
                      <dt>CGST</dt>
                      <dd className="tabular-money font-medium text-slate-900">
                        {formatINR(liveTotals.cgst)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between text-slate-600">
                      <dt>SGST</dt>
                      <dd className="tabular-money font-medium text-slate-900">
                        {formatINR(liveTotals.sgst)}
                      </dd>
                    </div>
                  </>
                ) : (
                  <div className="flex items-center justify-between text-slate-600">
                    <dt>IGST</dt>
                    <dd className="tabular-money font-medium text-slate-900">
                      {formatINR(liveTotals.igst)}
                    </dd>
                  </div>
                )}

                <div className="flex items-baseline justify-between border-t border-slate-200/80 pt-3.5 text-base font-bold text-slate-900">
                  <dt>Grand total</dt>
                  <dd className="tabular-money text-lg text-accent-700">
                    {formatINR(liveTotals.total)}
                  </dd>
                </div>
              </dl>

              <p className="mt-4 text-[11px] leading-relaxed text-slate-400">
                Preview totals use integer paise rounding and Indian digit grouping. Final tax
                values are locked once the invoice is sent.
              </p>
            </GlassCard>
          </div>
        </div>
      </form>

      {/* Sticky Bottom Glass Action Bar */}
      <div className="no-print fixed bottom-[76px] left-4 right-4 z-20 md:bottom-5 md:left-[108px] md:right-6 lg:left-[280px]">
        <div className="glass-surface-strong mx-auto flex max-w-[1312px] flex-wrap items-center justify-between gap-3 rounded-glass px-4 py-3 shadow-glass-elevated">
          <div className="hidden sm:block text-xs text-slate-600">
            Preview total:{' '}
            <strong className="tabular-money text-sm font-bold text-slate-900">
              {formatINR(liveTotals.total)}
            </strong>
          </div>
          <div className="flex flex-1 items-center justify-end gap-2.5 sm:flex-initial">
            <GlassButton variant="ghost" size="md" onClick={() => navigate('/invoices')}>
              Cancel
            </GlassButton>
            <GlassButton
              variant="secondary"
              size="md"
              type="submit"
              form="invoice-editor-form"
              leftIcon={<Save className="h-4 w-4" />}
              loading={saveMutation.isPending && submitMode === 'draft'}
              onClick={() => setSubmitMode('draft')}
            >
              Save draft
            </GlassButton>
            <GlassButton
              variant="primary"
              size="md"
              type="submit"
              form="invoice-editor-form"
              leftIcon={<Send className="h-4 w-4" />}
              loading={saveMutation.isPending && submitMode === 'send'}
              onClick={() => setSubmitMode('send')}
            >
              Send invoice
            </GlassButton>
          </div>
        </div>
      </div>

      {/* Quick Add New Client Dialog */}
      <ClientModal
        open={clientModalOpen}
        onClose={() => setClientModalOpen(false)}
        onSubmit={async (values) => {
          await addClientMutation.mutateAsync(values);
        }}
        isSaving={addClientMutation.isPending}
        error={clientModalError}
      />
    </PageTransition>
  );
}
