import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Ban,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  FileText,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Send,
  X,
} from 'lucide-react';
import { listClientsApi } from '../api/clients';
import { getApiErrorMessage } from '../api/http';
import {
  bulkSendInvoicesApi,
  bulkVoidInvoicesApi,
  InvoiceSortField,
  listInvoicesApi,
  sendInvoiceApi,
  SortDirection,
  voidInvoiceApi,
} from '../api/invoices';
import {
  GLASS_SPRING,
  GlassButton,
  GlassCard,
  GlassCheckbox,
  GlassDialog,
  GlassDropdown,
  GlassInput,
  GlassSelect,
  GlassTabs,
  InvoiceStatusBadge,
  TableSkeleton,
  useToast,
} from '../components/glass';
import { EmptyState, ErrorState, PageTransition } from '../components/StateViews';
import { Invoice, InvoiceStatus } from '../types';
import { formatDate, formatINR } from '../utils/format';

type StatusTabValue = 'ALL' | InvoiceStatus;

export function InvoicesPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const prefersReducedMotion = useReducedMotion();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialStatus = (searchParams.get('status') as StatusTabValue | null) || 'ALL';

  const [statusTab, setStatusTab] = useState<StatusTabValue>(initialStatus);
  const [search, setSearch] = useState('');
  const [clientId, setClientId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sortBy, setSortBy] = useState<InvoiceSortField>('issueDate');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [voidTarget, setVoidTarget] = useState<Invoice | null>(null);

  const clientsQuery = useQuery({
    queryKey: ['clients', 'filter-options'],
    queryFn: () => listClientsApi({ limit: 100 }),
  });

  const invoicesQuery = useQuery({
    queryKey: [
      'invoices',
      { statusTab, search, clientId, fromDate, toDate, sortBy, sortDir, page },
    ],
    queryFn: () =>
      listInvoicesApi({
        status: statusTab === 'ALL' ? '' : statusTab,
        search,
        clientId,
        from: fromDate || undefined,
        to: toDate || undefined,
        sortBy,
        sortDir,
        page,
        limit: 8,
      }),
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['invoices'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const sendMutation = useMutation({
    mutationFn: sendInvoiceApi,
    onSuccess: (res) => {
      toast({
        title: `Invoice ${res.invoice.number} sent`,
        description: `Delivered to ${res.invoice.client?.email ?? 'client'}.`,
      });
      invalidateAll();
    },
    onError: (err) => toast({ title: getApiErrorMessage(err), tone: 'error' }),
  });

  const voidMutation = useMutation({
    mutationFn: voidInvoiceApi,
    onSuccess: (inv) => {
      setVoidTarget(null);
      toast({ title: `Invoice ${inv.number} voided`, tone: 'info' });
      invalidateAll();
    },
    onError: (err) => toast({ title: getApiErrorMessage(err), tone: 'error' }),
  });

  const bulkSendMutation = useMutation({
    mutationFn: bulkSendInvoicesApi,
    onSuccess: ({ sentCount }) => {
      setSelectedIds([]);
      toast({
        title: sentCount > 0 ? `Sent ${sentCount} draft invoice${sentCount > 1 ? 's' : ''}` : 'No drafts in selection',
        tone: sentCount > 0 ? 'success' : 'info',
      });
      invalidateAll();
    },
  });

  const bulkVoidMutation = useMutation({
    mutationFn: bulkVoidInvoicesApi,
    onSuccess: ({ voidedCount }) => {
      setSelectedIds([]);
      toast({
        title: voidedCount > 0 ? `Voided ${voidedCount} invoice${voidedCount > 1 ? 's' : ''}` : 'No eligible invoices to void',
        tone: 'info',
      });
      invalidateAll();
    },
  });

  const counts = invoicesQuery.data?.countsByStatus;
  const items = useMemo(() => invoicesQuery.data?.items ?? [], [invoicesQuery.data?.items]);
  const pagination = invoicesQuery.data?.pagination;

  const statusTabs: Array<{ value: StatusTabValue; label: string; count?: number }> = useMemo(
    () => [
      { value: 'ALL', label: 'All', count: counts?.ALL },
      { value: 'DRAFT', label: 'Draft', count: counts?.DRAFT },
      { value: 'SENT', label: 'Sent', count: counts?.SENT },
      { value: 'PARTIALLY_PAID', label: 'Partially paid', count: counts?.PARTIALLY_PAID },
      { value: 'PAID', label: 'Paid', count: counts?.PAID },
      { value: 'OVERDUE', label: 'Overdue', count: counts?.OVERDUE },
      { value: 'VOID', label: 'Void', count: counts?.VOID },
    ],
    [counts],
  );

  const clientOptions = useMemo(
    () =>
      (clientsQuery.data?.items ?? []).map((c) => ({
        value: c.id,
        label: `${c.name}${c.state ? ` (${c.state})` : ''}`,
      })),
    [clientsQuery.data?.items],
  );

  const toggleSort = (field: InvoiceSortField) => {
    if (sortBy === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortDir('desc');
    }
    setPage(1);
  };

  const renderSortIcon = (field: InvoiceSortField) => {
    if (sortBy !== field) return <ArrowUpDown className="h-3.5 w-3.5 opacity-45" />;
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3.5 w-3.5 text-accent-600" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 text-accent-600" />
    );
  };

  const allOnPageSelected = items.length > 0 && items.every((i) => selectedIds.includes(i.id));
  const someOnPageSelected = items.some((i) => selectedIds.includes(i.id)) && !allOnPageSelected;

  const toggleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(Array.from(new Set([...selectedIds, ...items.map((i) => i.id)])));
    } else {
      const pageIds = new Set(items.map((i) => i.id));
      setSelectedIds((prev) => prev.filter((id) => !pageIds.has(id)));
    }
  };

  const toggleRow = (id: string, checked: boolean) => {
    setSelectedIds((prev) =>
      checked ? (prev.includes(id) ? prev : [...prev, id]) : prev.filter((x) => x !== id),
    );
  };

  const handleStatusChange = (val: StatusTabValue) => {
    setStatusTab(val);
    setPage(1);
    setSelectedIds([]);
    if (val === 'ALL') {
      searchParams.delete('status');
    } else {
      searchParams.set('status', val);
    }
    setSearchParams(searchParams, { replace: true });
  };

  const hasFilters = Boolean(search || clientId || fromDate || toDate || statusTab !== 'ALL');

  const clearFilters = () => {
    setSearch('');
    setClientId('');
    setFromDate('');
    setToDate('');
    handleStatusChange('ALL');
  };

  const copyPublicLink = async (inv: Invoice) => {
    const url = `${window.location.origin}/pay/${inv.publicToken}`;
    await navigator.clipboard.writeText(url);
    toast({ title: 'Public link copied', description: `Share with ${inv.client?.name}` });
  };

  return (
    <PageTransition className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Invoices</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track GST invoices from draft to settlement across all states.
          </p>
        </div>
        <GlassButton
          variant="primary"
          leftIcon={<Plus className="h-4 w-4" />}
          onClick={() => navigate('/invoices/new')}
        >
          New invoice
        </GlassButton>
      </div>

      {/* Status Tabs */}
      <GlassTabs
        items={statusTabs}
        value={statusTab}
        onChange={handleStatusChange}
        layoutId="invoices-status-tabs"
        ariaLabel="Filter invoices by status"
        size="sm"
      />

      {/* Filter Bar */}
      <GlassCard variant="glass" padding="sm">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="md:col-span-4">
            <GlassInput
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search invoice # or client…"
              aria-label="Search invoices"
              leftSlot={<Search className="h-4 w-4" />}
            />
          </div>
          <div className="md:col-span-3">
            <GlassSelect
              value={clientId}
              onChange={(e) => {
                setClientId(e.target.value);
                setPage(1);
              }}
              options={clientOptions}
              placeholder="All clients"
              aria-label="Filter by client"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5 md:col-span-4">
            <GlassInput
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(1);
              }}
              aria-label="From issue date"
            />
            <GlassInput
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(1);
              }}
              aria-label="To issue date"
            />
          </div>
          <div className="flex items-center justify-end md:col-span-1">
            {hasFilters ? (
              <GlassButton variant="ghost" size="sm" onClick={clearFilters}>
                Reset
              </GlassButton>
            ) : null}
          </div>
        </div>
      </GlassCard>

      {/* Bulk Select Bar */}
      <AnimatePresence>
        {selectedIds.length > 0 ? (
          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={GLASS_SPRING}
            className="glass-surface-strong flex flex-wrap items-center justify-between gap-3 rounded-glass px-4 py-3"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <span className="tabular-money">{selectedIds.length}</span>
              <span>{selectedIds.length === 1 ? 'invoice selected' : 'invoices selected'}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <GlassButton
                variant="secondary"
                size="sm"
                leftIcon={<Send className="h-3.5 w-3.5" />}
                loading={bulkSendMutation.isPending}
                onClick={() => bulkSendMutation.mutate(selectedIds)}
              >
                Send drafts
              </GlassButton>
              <GlassButton
                variant="danger"
                size="sm"
                leftIcon={<Ban className="h-3.5 w-3.5" />}
                loading={bulkVoidMutation.isPending}
                onClick={() => bulkVoidMutation.mutate(selectedIds)}
              >
                Void selected
              </GlassButton>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                aria-label="Clear selection"
                className="flex h-9 w-9 items-center justify-center rounded-glass-sm text-slate-500 hover:bg-white/75 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Main List */}
      {invoicesQuery.isLoading ? (
        <TableSkeleton rows={7} />
      ) : invoicesQuery.isError ? (
        <ErrorState
          message={getApiErrorMessage(invoicesQuery.error)}
          onRetry={() => invoicesQuery.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-5 w-5" />}
          title={hasFilters ? 'No invoices match these filters' : 'No invoices yet'}
          description={
            hasFilters
              ? 'Try clearing a filter or broadening your date range.'
              : 'Create your first GST invoice with automatic CGST, SGST, or IGST calculation.'
          }
          action={
            hasFilters ? (
              <GlassButton variant="secondary" onClick={clearFilters}>
                Clear filters
              </GlassButton>
            ) : (
              <GlassButton variant="primary" onClick={() => navigate('/invoices/new')}>
                New invoice
              </GlassButton>
            )
          }
        />
      ) : (
        <GlassCard variant="strong" padding="none" className="overflow-hidden">
          {/* Desktop Table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200/70 bg-white/55 text-xs font-medium text-slate-500">
                <tr>
                  <th className="w-12 py-3 pl-4 pr-1">
                    <GlassCheckbox
                      checked={allOnPageSelected}
                      indeterminate={someOnPageSelected}
                      onChange={toggleSelectAll}
                      ariaLabel="Select all invoices on page"
                    />
                  </th>
                  <th className="px-3 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('number')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Invoice # {renderSortIcon('number')}
                    </button>
                  </th>
                  <th className="px-3 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('client')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Client {renderSortIcon('client')}
                    </button>
                  </th>
                  <th className="px-3 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('issueDate')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Issued {renderSortIcon('issueDate')}
                    </button>
                  </th>
                  <th className="px-3 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('dueDate')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Due {renderSortIcon('dueDate')}
                    </button>
                  </th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('total')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Total {renderSortIcon('total')}
                    </button>
                  </th>
                  <th className="w-14 py-3 pl-2 pr-4 text-right">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60">
                {items.map((inv) => {
                  const selected = selectedIds.includes(inv.id);
                  const balance = Math.max(0, inv.total - inv.amountPaid);
                  return (
                    <tr
                      key={inv.id}
                      className={`transition-colors hover:bg-white/80 ${
                        selected ? 'bg-accent-50/40' : ''
                      }`}
                    >
                      <td className="py-3 pl-4 pr-1">
                        <GlassCheckbox
                          checked={selected}
                          onChange={(c) => toggleRow(inv.id, c)}
                          ariaLabel={`Select invoice ${inv.number}`}
                        />
                      </td>
                      <td className="px-3 py-3.5">
                        <Link
                          to={`/invoices/${inv.id}`}
                          className="font-mono text-xs font-semibold text-slate-900 hover:text-accent-600"
                        >
                          {inv.number}
                        </Link>
                      </td>
                      <td className="px-3 py-3.5">
                        <Link to={`/invoices/${inv.id}`} className="block min-w-0">
                          <span className="block max-w-[210px] truncate font-medium text-slate-900">
                            {inv.client?.name}
                          </span>
                          <span className="text-xs text-slate-500">
                            {inv.client?.state || '—'} · {inv.igst > 0 ? 'IGST' : 'CGST+SGST'}
                          </span>
                        </Link>
                      </td>
                      <td className="px-3 py-3.5 text-xs text-slate-600 tabular-money">
                        {formatDate(inv.issueDate)}
                      </td>
                      <td className="px-3 py-3.5 text-xs text-slate-600 tabular-money">
                        {formatDate(inv.dueDate)}
                      </td>
                      <td className="px-3 py-3.5">
                        <InvoiceStatusBadge status={inv.status} />
                      </td>
                      <td className="px-3 py-3.5 text-right tabular-money">
                        <span className="block font-semibold text-slate-900">
                          {formatINR(inv.total)}
                        </span>
                        {inv.status === 'PARTIALLY_PAID' ? (
                          <span className="text-[11px] text-ambermuted-700">
                            {formatINR(balance)} due
                          </span>
                        ) : null}
                      </td>
                      <td className="py-3 pl-2 pr-4 text-right">
                        <GlassDropdown
                          trigger={({ toggle, ariaProps }) => (
                            <button
                              type="button"
                              onClick={toggle}
                              aria-label={`Actions for ${inv.number}`}
                              {...ariaProps}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-glass-sm text-slate-500 hover:bg-white hover:text-slate-900"
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </button>
                          )}
                          items={[
                            {
                              id: 'view',
                              label: 'View invoice',
                              icon: <Eye className="h-4 w-4" />,
                              onSelect: () => navigate(`/invoices/${inv.id}`),
                            },
                            ...(inv.status === 'DRAFT'
                              ? [
                                  {
                                    id: 'edit',
                                    label: 'Edit draft',
                                    icon: <Pencil className="h-4 w-4" />,
                                    onSelect: () => navigate(`/invoices/${inv.id}/edit`),
                                  },
                                  {
                                    id: 'send',
                                    label: 'Send to client',
                                    icon: <Send className="h-4 w-4" />,
                                    onSelect: () => sendMutation.mutate(inv.id),
                                  },
                                ]
                              : [
                                  {
                                    id: 'copy-link',
                                    label: 'Copy public link',
                                    icon: <Copy className="h-4 w-4" />,
                                    onSelect: () => copyPublicLink(inv),
                                  },
                                ]),
                            ...(inv.status !== 'PAID' && inv.status !== 'VOID'
                              ? [
                                  {
                                    id: 'void',
                                    label: 'Void invoice',
                                    icon: <Ban className="h-4 w-4" />,
                                    danger: true,
                                    onSelect: () => setVoidTarget(inv),
                                  },
                                ]
                              : []),
                          ]}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Stacked Cards */}
          <div className="divide-y divide-slate-200/60 md:hidden">
            {items.map((inv) => {
              const selected = selectedIds.includes(inv.id);
              return (
                <div key={inv.id} className="flex items-start gap-2.5 p-4">
                  <GlassCheckbox
                    checked={selected}
                    onChange={(c) => toggleRow(inv.id, c)}
                    ariaLabel={`Select ${inv.number}`}
                  />
                  <button
                    type="button"
                    onClick={() => navigate(`/invoices/${inv.id}`)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-900">
                        {inv.number}
                      </span>
                      <InvoiceStatusBadge status={inv.status} />
                    </div>
                    <p className="mt-1 truncate text-sm font-semibold text-slate-900">
                      {inv.client?.name}
                    </p>
                    <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500">
                      <span>Due {formatDate(inv.dueDate)}</span>
                      <span className="tabular-money text-sm font-bold text-slate-900">
                        {formatINR(inv.total)}
                      </span>
                    </div>
                  </button>
                </div>
              );
            })}
          </div>

          {/* Pagination */}
          {pagination ? (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 bg-white/45 px-5 py-3 text-xs text-slate-600">
              <span>
                Showing page <strong className="text-slate-900">{pagination.page}</strong> of{' '}
                <strong className="text-slate-900">{pagination.totalPages}</strong> ·{' '}
                <span className="tabular-money">{pagination.total}</span> invoices
              </span>
              <div className="flex items-center gap-2">
                <GlassButton
                  variant="secondary"
                  size="sm"
                  disabled={pagination.page <= 1}
                  leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </GlassButton>
                <GlassButton
                  variant="secondary"
                  size="sm"
                  disabled={pagination.page >= pagination.totalPages}
                  rightIcon={<ChevronRight className="h-3.5 w-3.5" />}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </GlassButton>
              </div>
            </div>
          ) : null}
        </GlassCard>
      )}

      {/* Confirm Void Dialog */}
      <GlassDialog
        open={Boolean(voidTarget)}
        onClose={() => setVoidTarget(null)}
        title={`Void invoice ${voidTarget?.number ?? ''}?`}
        description="Voided invoices cannot be edited or paid. This action keeps the sequential number in your GST audit trail."
        size="sm"
        footer={
          <>
            <GlassButton variant="ghost" onClick={() => setVoidTarget(null)}>
              Cancel
            </GlassButton>
            <GlassButton
              variant="danger"
              loading={voidMutation.isPending}
              onClick={() => voidTarget && voidMutation.mutate(voidTarget.id)}
            >
              Void invoice
            </GlassButton>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          Client: <strong className="text-slate-900">{voidTarget?.client?.name}</strong> · Total:{' '}
          <strong className="tabular-money text-slate-900">
            {voidTarget ? formatINR(voidTarget.total) : '—'}
          </strong>
        </p>
      </GlassDialog>
    </PageTransition>
  );
}
