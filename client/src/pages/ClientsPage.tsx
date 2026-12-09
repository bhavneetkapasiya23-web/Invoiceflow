import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Building2,
  FileText,
  LayoutGrid,
  List,
  Mail,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  createClientApi,
  deleteClientApi,
  getClientInvoicesApi,
  listClientsApi,
  updateClientApi,
} from '../api/clients';
import { ClientFormValues, ClientModal } from '../components/ClientModal';
import {
  GLASS_SPRING,
  GlassBadge,
  GlassButton,
  GlassCard,
  GlassDialog,
  GlassInput,
  GlassSkeleton,
  GlassTabs,
  InvoiceStatusBadge,
  TableSkeleton,
  useToast,
} from '../components/glass';
import { EmptyState, ErrorState, PageTransition } from '../components/StateViews';
import { Client } from '../types';
import { formatDate, formatINR } from '../utils/format';

type ViewMode = 'list' | 'grid';

export function ClientsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const prefersReducedMotion = useReducedMotion();

  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Client | null>(null);

  const clientsQuery = useQuery({
    queryKey: ['clients', { search }],
    queryFn: () => listClientsApi({ search, limit: 100 }),
  });

  const clients = useMemo(() => clientsQuery.data?.items ?? [], [clientsQuery.data]);

  // Open drawer when arriving from global search (?highlight=<clientId>)
  useEffect(() => {
    const highlightId = searchParams.get('highlight');
    if (highlightId && clients.length > 0) {
      const match = clients.find((c) => c.id === highlightId);
      if (match) {
        setSelectedClient(match);
        const next = new URLSearchParams(searchParams);
        next.delete('highlight');
        setSearchParams(next, { replace: true });
      }
    }
  }, [searchParams, clients, setSearchParams]);

  // Keep selectedClient synced after mutations
  useEffect(() => {
    if (!selectedClient) return;
    const fresh = clients.find((c) => c.id === selectedClient.id);
    if (fresh && fresh !== selectedClient) {
      setSelectedClient(fresh);
    }
  }, [clients, selectedClient]);

  // Close drawer on Escape
  useEffect(() => {
    if (!selectedClient) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedClient(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedClient]);

  const drawerInvoicesQuery = useQuery({
    queryKey: ['client-invoices', selectedClient?.id],
    queryFn: () => getClientInvoicesApi(selectedClient!.id),
    enabled: Boolean(selectedClient),
  });

  const saveMutation = useMutation({
    mutationFn: async (values: ClientFormValues) => {
      if (editingClient) {
        return updateClientApi(editingClient.id, values);
      }
      return createClientApi(values);
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast({
        tone: 'success',
        title: editingClient ? 'Client updated' : 'Client added',
        description: `${saved.name} has been saved to your directory.`,
      });
      setModalOpen(false);
      setEditingClient(null);
      setModalError(null);
      if (selectedClient && selectedClient.id === saved.id) {
        setSelectedClient(saved);
      }
    },
    onError: (err) => {
      setModalError(err instanceof Error ? err.message : 'Unable to save client.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteClientApi(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast({
        tone: 'success',
        title: 'Client removed',
        description: deleteTarget ? `${deleteTarget.name} was deleted.` : undefined,
      });
      if (selectedClient && deleteTarget && selectedClient.id === deleteTarget.id) {
        setSelectedClient(null);
      }
      setDeleteTarget(null);
    },
    onError: (err) => {
      toast({
        tone: 'error',
        title: 'Could not delete client',
        description: err instanceof Error ? err.message : 'Unable to delete client.',
      });
      setDeleteTarget(null);
    },
  });

  const openCreate = () => {
    setEditingClient(null);
    setModalError(null);
    setModalOpen(true);
  };

  const openEdit = (client: Client) => {
    setEditingClient(client);
    setModalError(null);
    setModalOpen(true);
  };

  const drawerOutstanding = selectedClient
    ? Math.max(0, (selectedClient.totalBilled ?? 0) - (selectedClient.totalPaid ?? 0))
    : 0;

  return (
    <PageTransition className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Clients</h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage billing profiles, GSTIN records, and state-wise tax rules.
          </p>
        </div>

        <GlassButton
          variant="primary"
          leftIcon={<Plus className="h-4 w-4" />}
          onClick={openCreate}
        >
          Add client
        </GlassButton>
      </div>

      {/* Controls Bar */}
      <GlassCard variant="glass" padding="sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="w-full sm:max-w-sm">
            <GlassInput
              aria-label="Search clients"
              placeholder="Search by name, email, GSTIN, or state..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              leftSlot={<Search className="h-4 w-4" />}
              rightSlot={
                search ? (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="Clear client search"
                    className="rounded p-1 text-slate-400 hover:text-slate-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : undefined
              }
            />
          </div>

          <div className="flex items-center justify-between gap-3 sm:justify-end">
            <span className="text-xs font-medium text-slate-500">
              {clients.length} {clients.length === 1 ? 'client' : 'clients'}
            </span>
            <GlassTabs<ViewMode>
              layoutId="clients-view-toggle"
              size="sm"
              value={viewMode}
              onChange={setViewMode}
              ariaLabel="Client view mode"
              items={[
                { value: 'list', label: 'List', icon: <List className="h-3.5 w-3.5" /> },
                { value: 'grid', label: 'Grid', icon: <LayoutGrid className="h-3.5 w-3.5" /> },
              ]}
            />
          </div>
        </div>
      </GlassCard>

      {/* Content */}
      {clientsQuery.isLoading ? (
        <GlassCard variant="strong" padding="md">
          <TableSkeleton rows={5} />
        </GlassCard>
      ) : clientsQuery.isError ? (
        <ErrorState
          message={
            clientsQuery.error instanceof Error
              ? clientsQuery.error.message
              : 'Failed to load clients.'
          }
          onRetry={() => clientsQuery.refetch()}
        />
      ) : clients.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title={search ? 'No matching clients' : 'No clients added yet'}
          description={
            search
              ? `No clients matched "${search}". Try searching by a different name, GSTIN, or state.`
              : 'Add your first client to auto-populate GSTIN, billing address, and intra/inter-state GST.'
          }
          action={
            search ? (
              <GlassButton variant="secondary" onClick={() => setSearch('')}>
                Clear search
              </GlassButton>
            ) : (
              <GlassButton
                variant="primary"
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={openCreate}
              >
                Add first client
              </GlassButton>
            )
          }
        />
      ) : viewMode === 'list' ? (
        <>
          {/* Desktop Table */}
          <GlassCard variant="strong" padding="none" className="hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200/70 bg-white/50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <th className="px-5 py-3.5">Client</th>
                    <th className="px-4 py-3.5">GSTIN &amp; State</th>
                    <th className="px-4 py-3.5 text-center">Invoices</th>
                    <th className="px-4 py-3.5 text-right">Total Billed</th>
                    <th className="px-4 py-3.5 text-right">Outstanding</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60">
                  {clients.map((client) => {
                    const billed = client.totalBilled ?? 0;
                    const paid = client.totalPaid ?? 0;
                    const outstanding = Math.max(0, billed - paid);
                    return (
                      <tr
                        key={client.id}
                        onClick={() => setSelectedClient(client)}
                        className="cursor-pointer transition-colors hover:bg-accent-50/40"
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-50 text-xs font-bold text-accent-700 border border-accent-200/70">
                              {client.name.slice(0, 2).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-slate-900">
                                {client.name}
                              </p>
                              <p className="truncate text-xs text-slate-500">{client.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-mono text-xs font-medium text-slate-700">
                            {client.gstin ?? 'Unregistered'}
                          </p>
                          <p className="text-xs text-slate-500">{client.state ?? '—'}</p>
                        </td>
                        <td className="px-4 py-3.5 text-center">
                          <GlassBadge tone="neutral">{client._count?.invoices ?? 0}</GlassBadge>
                        </td>
                        <td className="px-4 py-3.5 text-right font-semibold text-slate-900 tabular-money">
                          {formatINR(billed)}
                        </td>
                        <td className="px-4 py-3.5 text-right tabular-money">
                          <span
                            className={
                              outstanding > 0
                                ? 'font-semibold text-ambermuted-700'
                                : 'text-slate-500'
                            }
                          >
                            {formatINR(outstanding)}
                          </span>
                        </td>
                        <td
                          className="px-5 py-3.5 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1">
                            <GlassButton
                              variant="ghost"
                              size="sm"
                              aria-label={`Edit ${client.name}`}
                              onClick={() => openEdit(client)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </GlassButton>
                            <GlassButton
                              variant="ghost"
                              size="sm"
                              aria-label={`Delete ${client.name}`}
                              onClick={() => setDeleteTarget(client)}
                              className="text-rosemuted-700 hover:text-rosemuted-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </GlassButton>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </GlassCard>

          {/* Mobile Stacked Cards (when in list mode) */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {clients.map((client) => {
              const billed = client.totalBilled ?? 0;
              const outstanding = Math.max(0, billed - (client.totalPaid ?? 0));
              return (
                <GlassCard
                  key={client.id}
                  variant="strong"
                  padding="md"
                  onClick={() => setSelectedClient(client)}
                  className="cursor-pointer transition-transform hover:-translate-y-0.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">{client.name}</p>
                      <p className="truncate text-xs text-slate-500">{client.email}</p>
                    </div>
                    <GlassBadge tone="neutral">
                      {client._count?.invoices ?? 0} inv
                    </GlassBadge>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                    <span className="font-mono">{client.gstin ?? 'Unregistered'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{client.state ?? '—'}</span>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-3">
                    <div>
                      <p className="text-[11px] uppercase tracking-wider text-slate-400">Billed</p>
                      <p className="text-sm font-semibold text-slate-900 tabular-money">
                        {formatINR(billed)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] uppercase tracking-wider text-slate-400">
                        Outstanding
                      </p>
                      <p
                        className={`text-sm font-semibold tabular-money ${
                          outstanding > 0 ? 'text-ambermuted-700' : 'text-slate-600'
                        }`}
                      >
                        {formatINR(outstanding)}
                      </p>
                    </div>
                  </div>
                </GlassCard>
              );
            })}
          </div>
        </>
      ) : (
        /* Grid Mode */
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {clients.map((client, idx) => {
            const billed = client.totalBilled ?? 0;
            const outstanding = Math.max(0, billed - (client.totalPaid ?? 0));
            return (
              <motion.div
                key={client.id}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  ...GLASS_SPRING,
                  delay: prefersReducedMotion ? 0 : Math.min(idx * 0.04, 0.24),
                }}
              >
                <GlassCard
                  variant="glass"
                  padding="md"
                  onClick={() => setSelectedClient(client)}
                  className="flex h-full cursor-pointer flex-col justify-between transition-transform hover:-translate-y-0.5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-glass-sm bg-accent-50 text-xs font-bold text-accent-700 border border-accent-200/70">
                          {client.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <h3 className="truncate text-sm font-semibold text-slate-900">
                            {client.name}
                          </h3>
                          <p className="truncate text-xs text-slate-500">{client.email}</p>
                        </div>
                      </div>
                      <div
                        className="flex shrink-0 items-center gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => openEdit(client)}
                          aria-label={`Edit ${client.name}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-white/80 hover:text-slate-900"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(client)}
                          aria-label={`Delete ${client.name}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-rosemuted-50 hover:text-rosemuted-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-4 space-y-1.5 text-xs text-slate-600">
                      <div className="flex items-center gap-2">
                        <Building2 className="h-3.5 w-3.5 text-slate-400" />
                        <span className="font-mono">{client.gstin ?? 'Unregistered GST'}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <MapPin className="h-3.5 w-3.5 text-slate-400" />
                        <span className="truncate">{client.state ?? 'State not set'}</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-white/70 pt-3.5">
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                        Total billed
                      </p>
                      <p className="text-sm font-bold text-slate-900 tabular-money">
                        {formatINR(billed)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                        Outstanding
                      </p>
                      <p
                        className={`text-sm font-semibold tabular-money ${
                          outstanding > 0 ? 'text-ambermuted-700' : 'text-sage-700'
                        }`}
                      >
                        {outstanding > 0 ? formatINR(outstanding) : 'Settled'}
                      </p>
                    </div>
                  </div>
                </GlassCard>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Slide-over Client Detail Drawer */}
      <AnimatePresence>
        {selectedClient ? (
          <div
            className="fixed inset-0 z-50 flex justify-end"
            role="dialog"
            aria-modal="true"
            aria-labelledby="client-drawer-title"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
              onClick={() => setSelectedClient(null)}
              className="fixed inset-0 bg-slate-900/20 backdrop-blur-[4px]"
            />

            <motion.aside
              initial={prefersReducedMotion ? { opacity: 0 } : { x: '100%' }}
              animate={prefersReducedMotion ? { opacity: 1 } : { x: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { x: '100%' }}
              transition={prefersReducedMotion ? { duration: 0.12 } : { ...GLASS_SPRING, stiffness: 280, damping: 28 }}
              className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-white/80 bg-white/85 backdrop-blur-2xl shadow-glass-lg"
            >
              {/* Drawer Header */}
              <div className="flex items-start justify-between gap-4 border-b border-slate-200/70 px-6 py-5">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-glass-sm bg-accent-600 text-sm font-bold text-white shadow-sm">
                    {selectedClient.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <h2
                      id="client-drawer-title"
                      className="truncate text-lg font-bold text-slate-900"
                    >
                      {selectedClient.name}
                    </h2>
                    <p className="truncate text-xs text-slate-500">
                      Client since {formatDate(selectedClient.createdAt)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedClient(null)}
                  aria-label="Close client details"
                  className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-200/60 hover:text-slate-900"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Drawer Body */}
              <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
                {/* Quick Actions */}
                <div className="flex flex-wrap gap-2">
                  <GlassButton
                    variant="primary"
                    size="sm"
                    leftIcon={<Plus className="h-3.5 w-3.5" />}
                    onClick={() => navigate(`/invoices/new?clientId=${selectedClient.id}`)}
                  >
                    New invoice
                  </GlassButton>
                  <GlassButton
                    variant="secondary"
                    size="sm"
                    leftIcon={<Pencil className="h-3.5 w-3.5" />}
                    onClick={() => openEdit(selectedClient)}
                  >
                    Edit client
                  </GlassButton>
                  <GlassButton
                    variant="ghost"
                    size="sm"
                    leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                    onClick={() => setDeleteTarget(selectedClient)}
                    className="text-rosemuted-700 hover:text-rosemuted-700"
                  >
                    Delete
                  </GlassButton>
                </div>

                {/* Billing Metrics */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-glass-sm border border-white/90 bg-white/75 p-3">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                      Billed
                    </p>
                    <p className="mt-1 text-sm font-bold text-slate-900 tabular-money">
                      {formatINR(selectedClient.totalBilled ?? 0)}
                    </p>
                  </div>
                  <div className="rounded-glass-sm border border-white/90 bg-white/75 p-3">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                      Received
                    </p>
                    <p className="mt-1 text-sm font-bold text-sage-700 tabular-money">
                      {formatINR(selectedClient.totalPaid ?? 0)}
                    </p>
                  </div>
                  <div className="rounded-glass-sm border border-white/90 bg-white/75 p-3">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                      Due
                    </p>
                    <p
                      className={`mt-1 text-sm font-bold tabular-money ${
                        drawerOutstanding > 0 ? 'text-ambermuted-700' : 'text-slate-700'
                      }`}
                    >
                      {formatINR(drawerOutstanding)}
                    </p>
                  </div>
                </div>

                {/* Contact & Tax Details */}
                <div className="rounded-glass border border-white/90 bg-white/70 p-4 space-y-2.5 text-sm">
                  <div className="flex items-start gap-2.5">
                    <Mail className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                    <span className="text-slate-700 break-all">{selectedClient.email}</span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                    <span className="font-mono text-xs text-slate-700">
                      {selectedClient.gstin ? `GSTIN: ${selectedClient.gstin}` : 'Unregistered (no GSTIN)'}
                    </span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                    <span className="text-slate-600">
                      {selectedClient.address ? `${selectedClient.address}, ` : ''}
                      {selectedClient.state ?? 'State not set'}
                    </span>
                  </div>
                </div>

                {/* Client Invoices */}
                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Invoices ({selectedClient._count?.invoices ?? 0})
                    </h3>
                    <Link
                      to={`/invoices?clientId=${selectedClient.id}`}
                      className="text-xs font-medium text-accent-700 hover:text-accent-800"
                    >
                      View in Invoices →
                    </Link>
                  </div>

                  {drawerInvoicesQuery.isLoading ? (
                    <div className="space-y-2.5">
                      <GlassSkeleton className="h-14 w-full" />
                      <GlassSkeleton className="h-14 w-full" />
                    </div>
                  ) : drawerInvoicesQuery.isError ? (
                    <p className="text-xs text-rosemuted-700">
                      Unable to load invoices for this client.
                    </p>
                  ) : (drawerInvoicesQuery.data ?? []).length === 0 ? (
                    <div className="rounded-glass border border-dashed border-slate-300/80 bg-white/50 p-5 text-center">
                      <FileText className="mx-auto h-5 w-5 text-slate-400" />
                      <p className="mt-2 text-xs font-medium text-slate-600">
                        No invoices created for this client yet.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {(drawerInvoicesQuery.data ?? []).map((inv) => (
                        <Link
                          key={inv.id}
                          to={`/invoices/${inv.id}`}
                          className="flex items-center justify-between gap-3 rounded-glass-sm border border-white/90 bg-white/75 px-3.5 py-3 transition-colors hover:border-accent-200 hover:bg-white"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-semibold text-slate-900">
                                {inv.number}
                              </span>
                              <InvoiceStatusBadge status={inv.status} />
                            </div>
                            <p className="mt-1 text-xs text-slate-500">
                              Issued {formatDate(inv.issueDate)} · Due {formatDate(inv.dueDate)}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-sm font-semibold text-slate-900 tabular-money">
                              {formatINR(inv.total)}
                            </p>
                            {inv.total - inv.amountPaid > 0 && inv.status !== 'VOID' ? (
                              <p className="text-[11px] text-ambermuted-700 tabular-money">
                                Due {formatINR(inv.total - inv.amountPaid)}
                              </p>
                            ) : null}
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </motion.aside>
          </div>
        ) : null}
      </AnimatePresence>

      {/* Add / Edit Client Dialog */}
      <ClientModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingClient(null);
          setModalError(null);
        }}
        initial={editingClient}
        onSubmit={async (values) => {
          await saveMutation.mutateAsync(values);
        }}
        isSaving={saveMutation.isPending}
        error={modalError}
      />

      {/* Delete Confirmation Dialog */}
      <GlassDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete client?"
        description={
          deleteTarget
            ? `Are you sure you want to permanently remove ${deleteTarget.name}? Clients with existing invoices cannot be deleted.`
            : undefined
        }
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
              Delete client
            </GlassButton>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          This removes the client&apos;s billing profile and GSTIN record from your directory.
        </p>
      </GlassDialog>
    </PageTransition>
  );
}
