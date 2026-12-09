import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  FileText,
  Mail,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  getDashboardSummaryApi,
  getRevenueByMonthApi,
  getTopClientsApi,
} from '../api/dashboard';
import { getApiErrorMessage } from '../api/http';
import { listInvoicesApi } from '../api/invoices';
import {
  GlassButton,
  GlassCard,
  GlassSkeleton,
  GlassTabs,
  InvoiceStatusBadge,
  StatCardSkeletonGrid,
  TableSkeleton,
} from '../components/glass';
import { ReminderDraftModal } from '../components/ReminderDraftModal';
import { AnimatedCurrency, EmptyState, ErrorState, PageTransition } from '../components/StateViews';
import { useAuth } from '../context/AuthContext';
import { DateRangePreset, InvoiceStatus } from '../types';
import { formatDate, formatINR, formatINRCompact, getGreeting } from '../utils/format';

const RANGE_TABS: Array<{ value: DateRangePreset; label: string }> = [
  { value: '7D', label: '7D' },
  { value: '30D', label: '30D' },
  { value: '12M', label: '12M' },
];

const CHART_TYPE_TABS: Array<{ value: 'area' | 'bar'; label: string }> = [
  { value: 'area', label: 'Area' },
  { value: 'bar', label: 'Bar' },
];

const DONUT_COLORS: Record<InvoiceStatus, string> = {
  PAID: '#4B8B73',
  SENT: '#3B4BA8',
  PARTIALLY_PAID: '#C58A2B',
  OVERDUE: '#BA5464',
  DRAFT: '#94A3B8',
  VOID: '#CBD5E1',
};

const STATUS_LABELS: Record<InvoiceStatus, string> = {
  PAID: 'Paid',
  SENT: 'Sent',
  PARTIALLY_PAID: 'Partially paid',
  OVERDUE: 'Overdue',
  DRAFT: 'Draft',
  VOID: 'Void',
};

interface CustomTooltipProps {
  active?: boolean;
  label?: string;
  payload?: Array<{ value?: number; payload?: { invoiceCount?: number } }>;
}

function RevenueGlassTooltip({ active, payload, label }: CustomTooltipProps) {
  if (!active || !payload?.length) return null;
  const value = payload[0].value ?? 0;
  const count = payload[0].payload?.invoiceCount ?? 0;
  return (
    <div className="glass-surface-strong rounded-glass-sm px-3.5 py-2.5 text-xs shadow-glass-elevated">
      <p className="font-semibold text-slate-900">{label}</p>
      <p className="tabular-money mt-1 text-sm font-bold text-accent-700">{formatINR(value)}</p>
      <p className="mt-0.5 text-[11px] text-slate-500">
        {count} {count === 1 ? 'payment' : 'payments'} settled
      </p>
    </div>
  );
}

export function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [range, setRange] = useState<DateRangePreset>('12M');
  const [chartType, setChartType] = useState<'area' | 'bar'>('area');
  const [reminderTarget, setReminderTarget] = useState<{ id: string; number: string } | null>(null);

  const summaryQuery = useQuery({
    queryKey: ['dashboard', 'summary', range],
    queryFn: () => getDashboardSummaryApi(range),
  });

  const revenueQuery = useQuery({
    queryKey: ['dashboard', 'revenue', range],
    queryFn: () => getRevenueByMonthApi(range),
  });

  const topClientsQuery = useQuery({
    queryKey: ['dashboard', 'top-clients'],
    queryFn: () => getTopClientsApi(5),
  });

  const recentInvoicesQuery = useQuery({
    queryKey: ['invoices', 'recent'],
    queryFn: () => listInvoicesApi({ page: 1, limit: 6, sortBy: 'issueDate', sortDir: 'desc' }),
  });

  const overdueInvoicesQuery = useQuery({
    queryKey: ['invoices', 'overdue-strip'],
    queryFn: () => listInvoicesApi({ status: 'OVERDUE', limit: 5 }),
  });

  const summary = summaryQuery.data;
  const donutData = useMemo(() => {
    if (!summary) return [];
    const statuses: InvoiceStatus[] = ['PAID', 'SENT', 'PARTIALLY_PAID', 'OVERDUE', 'DRAFT', 'VOID'];
    return statuses
      .map((st) => ({
        status: st,
        name: STATUS_LABELS[st],
        value: summary.countsByStatus[st],
        color: DONUT_COLORS[st],
      }))
      .filter((d) => d.value > 0);
  }, [summary]);

  const firstName = (user?.name || 'there').split(/\s+/)[0];
  const overdueList = overdueInvoicesQuery.data?.items ?? [];

  if (summaryQuery.isError) {
    return (
      <ErrorState
        message={getApiErrorMessage(summaryQuery.error)}
        onRetry={() => {
          summaryQuery.refetch();
          revenueQuery.refetch();
        }}
      />
    );
  }

  return (
    <PageTransition className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {getGreeting()}, {firstName}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {user?.businessName || 'Your studio'} · GST billing &amp; collections overview
          </p>
        </div>

        <GlassTabs
          items={RANGE_TABS}
          value={range}
          onChange={setRange}
          layoutId="dashboard-range-tabs"
          ariaLabel="Dashboard date range"
          size="sm"
        />
      </div>

      {/* Stat Cards */}
      {summaryQuery.isLoading ? (
        <StatCardSkeletonGrid />
      ) : summary ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <GlassCard animateEntrance entranceDelay={0} padding="md">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-600">Total revenue</span>
              <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-sage-700">
                <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                +{summary.trends.revenuePct}%
              </span>
            </div>
            <p className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900">
              <AnimatedCurrency paise={summary.totalRevenue} />
            </p>
            <p className="mt-1.5 text-xs text-slate-400">Settled payments ({range})</p>
          </GlassCard>

          <GlassCard animateEntrance entranceDelay={0.05} padding="md">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-600">Outstanding</span>
              <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-accent-700">
                <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />
                {summary.trends.outstandingPct}%
              </span>
            </div>
            <p className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900">
              <AnimatedCurrency paise={summary.outstandingAmount} />
            </p>
            <p className="mt-1.5 text-xs text-slate-400">Open receivables across clients</p>
          </GlassCard>

          <GlassCard animateEntrance entranceDelay={0.1} padding="md">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-600">Overdue</span>
              <span className="text-xs font-semibold text-rosemuted-700">
                {summary.trends.overdueCount}{' '}
                {summary.trends.overdueCount === 1 ? 'invoice' : 'invoices'}
              </span>
            </div>
            <p className="mt-2.5 text-2xl font-bold tracking-tight text-rosemuted-700">
              <AnimatedCurrency paise={summary.overdueAmount} />
            </p>
            <p className="mt-1.5 text-xs text-slate-400">Past due date</p>
          </GlassCard>

          <GlassCard animateEntrance entranceDelay={0.15} padding="md">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-600">Paid this month</span>
              <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-sage-700">
                <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                +{summary.trends.paidMonthPct}%
              </span>
            </div>
            <p className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900">
              <AnimatedCurrency paise={summary.paidThisMonth} />
            </p>
            <p className="mt-1.5 text-xs text-slate-400">Collected in current month</p>
          </GlassCard>
        </div>
      ) : null}

      {/* Overdue, Needs Attention Strip */}
      {overdueList.length > 0 ? (
        <GlassCard variant="strong" padding="md">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-glass-sm bg-rosemuted-50 text-rosemuted-700 border border-rosemuted-200">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Overdue, needs attention</h2>
                <p className="text-xs text-slate-600">
                  {overdueList.length} {overdueList.length === 1 ? 'invoice has' : 'invoices have'}{' '}
                  passed due date — send a quick reminder to speed up settlement.
                </p>
              </div>
            </div>
            <Link
              to="/invoices?status=OVERDUE"
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent-600 hover:text-accent-700 whitespace-nowrap"
            >
              View all overdue <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-4 divide-y divide-slate-200/70 border-t border-slate-200/70">
            {overdueList.map((inv) => {
              const balance = Math.max(0, inv.total - inv.amountPaid);
              return (
                <div
                  key={inv.id}
                  className="flex flex-col gap-2.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                      <Link
                        to={`/invoices/${inv.id}`}
                        className="font-mono font-semibold text-slate-900 hover:text-accent-600"
                      >
                        {inv.number}
                      </Link>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="truncate font-medium text-slate-700">
                        {inv.client?.name}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-xs text-rosemuted-700">
                        Due {formatDate(inv.dueDate)}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-3 sm:justify-end">
                    <span className="tabular-money text-sm font-bold text-slate-900">
                      {formatINR(balance)}
                    </span>
                    <GlassButton
                      variant="secondary"
                      size="sm"
                      leftIcon={<Mail className="h-3.5 w-3.5" />}
                      onClick={() => setReminderTarget({ id: inv.id, number: inv.number })}
                    >
                      Draft reminder
                    </GlassButton>
                  </div>
                </div>
              );
            })}
          </div>
        </GlassCard>
      ) : null}

      {/* Charts Row: Revenue Area/Bar + Status Donut */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <GlassCard variant="strong" padding="md" className="lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Monthly revenue</h2>
              <p className="text-xs text-slate-500">Settled INR collections across invoices</p>
            </div>
            <GlassTabs
              items={CHART_TYPE_TABS}
              value={chartType}
              onChange={setChartType}
              layoutId="revenue-chart-type"
              ariaLabel="Chart type"
              size="sm"
            />
          </div>

          <div className="mt-5 h-72 w-full">
            {revenueQuery.isLoading ? (
              <GlassSkeleton className="h-full w-full" />
            ) : (revenueQuery.data ?? []).length === 0 ? (
              <EmptyState
                icon={<BarChart3 className="h-5 w-5" />}
                title="No revenue recorded yet"
                description="Once clients settle invoices, your monthly cash-flow curve will appear here."
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                {chartType === 'area' ? (
                  <AreaChart
                    data={revenueQuery.data ?? []}
                    margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="invoiceflowRevenueGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3B4BA8" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#3B4BA8" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 12, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tickFormatter={(v: number) => formatINRCompact(v)}
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                      width={68}
                    />
                    <Tooltip content={<RevenueGlassTooltip />} />
                    <Area
                      type="monotone"
                      dataKey="revenue"
                      stroke="#3B4BA8"
                      strokeWidth={2.5}
                      fill="url(#invoiceflowRevenueGrad)"
                      animationDuration={650}
                    />
                  </AreaChart>
                ) : (
                  <BarChart
                    data={revenueQuery.data ?? []}
                    margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 12, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tickFormatter={(v: number) => formatINRCompact(v)}
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                      width={68}
                    />
                    <Tooltip content={<RevenueGlassTooltip />} cursor={{ fill: 'rgba(59,75,168,0.06)' }} />
                    <Bar
                      dataKey="revenue"
                      fill="#3B4BA8"
                      radius={[8, 8, 2, 2]}
                      maxBarSize={36}
                      animationDuration={650}
                    />
                  </BarChart>
                )}
              </ResponsiveContainer>
            )}
          </div>
        </GlassCard>

        {/* Invoice Status Donut */}
        <GlassCard variant="strong" padding="md" className="lg:col-span-4 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Invoice status</h2>
            <p className="text-xs text-slate-500">Distribution in selected period ({range})</p>
          </div>

          {summaryQuery.isLoading ? (
            <GlassSkeleton className="my-6 h-48 w-full" />
          ) : donutData.length === 0 ? (
            <p className="my-12 text-center text-sm text-slate-500">No invoices in this period.</p>
          ) : (
            <>
              <div className="my-2 h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={78}
                      paddingAngle={3}
                      animationDuration={600}
                    >
                      {donutData.map((entry) => (
                        <Cell key={entry.status} fill={entry.color} stroke="rgba(255,255,255,0.8)" strokeWidth={2} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: number, name: string) => [`${val} invoices`, name]}
                      contentStyle={{
                        background: 'rgba(255,255,255,0.88)',
                        borderRadius: '12px',
                        border: '1px solid rgba(255,255,255,0.9)',
                        boxShadow: '0 8px 24px rgba(30,41,59,0.1)',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-slate-200/70 pt-3">
                {donutData.map((entry) => (
                  <div key={entry.status} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 text-slate-600 truncate">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: entry.color }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{entry.name}</span>
                    </span>
                    <span className="tabular-money font-semibold text-slate-900">{entry.value}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </GlassCard>
      </div>

      {/* Bottom Row: Recent Invoices + Top Clients */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Recent Invoices */}
        <div className="lg:col-span-8">
          {recentInvoicesQuery.isLoading ? (
            <TableSkeleton rows={5} />
          ) : (recentInvoicesQuery.data?.items.length ?? 0) === 0 ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="No invoices yet"
              description="Create your first GST-ready invoice to start tracking receivables."
              action={
                <GlassButton variant="primary" onClick={() => navigate('/invoices/new')}>
                  Create invoice
                </GlassButton>
              }
            />
          ) : (
            <GlassCard variant="strong" padding="none" className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-200/70 px-5 py-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Recent invoices</h2>
                  <p className="text-xs text-slate-500">Latest billing activity</p>
                </div>
                <Link
                  to="/invoices"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-accent-600 hover:text-accent-700"
                >
                  All invoices <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              {/* Desktop Table */}
              <div className="hidden overflow-x-auto sm:block">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200/70 bg-white/50 text-xs font-medium text-slate-500">
                    <tr>
                      <th className="py-3 pl-5 pr-3">Invoice</th>
                      <th className="px-3 py-3">Client</th>
                      <th className="px-3 py-3">Due date</th>
                      <th className="px-3 py-3">Status</th>
                      <th className="py-3 pl-3 pr-5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60">
                    {recentInvoicesQuery.data?.items.map((inv) => (
                      <tr
                        key={inv.id}
                        onClick={() => navigate(`/invoices/${inv.id}`)}
                        className="cursor-pointer transition-colors hover:bg-white/75"
                      >
                        <td className="py-3.5 pl-5 pr-3 font-mono text-xs font-semibold text-slate-900">
                          {inv.number}
                        </td>
                        <td className="px-3 py-3.5 text-slate-700">
                          <span className="block max-w-[190px] truncate font-medium">
                            {inv.client?.name}
                          </span>
                        </td>
                        <td className="px-3 py-3.5 text-xs text-slate-500 tabular-money">
                          {formatDate(inv.dueDate)}
                        </td>
                        <td className="px-3 py-3.5">
                          <InvoiceStatusBadge status={inv.status} />
                        </td>
                        <td className="py-3.5 pl-3 pr-5 text-right font-semibold text-slate-900 tabular-money">
                          {formatINR(inv.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Stacked Cards */}
              <div className="divide-y divide-slate-200/60 sm:hidden">
                {recentInvoicesQuery.data?.items.map((inv) => (
                  <button
                    key={inv.id}
                    type="button"
                    onClick={() => navigate(`/invoices/${inv.id}`)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-white/75"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-semibold text-slate-900">{inv.number}</p>
                      <p className="truncate text-sm font-medium text-slate-700">
                        {inv.client?.name}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">Due {formatDate(inv.dueDate)}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <span className="tabular-money text-sm font-bold text-slate-900">
                        {formatINR(inv.total)}
                      </span>
                      <InvoiceStatusBadge status={inv.status} />
                    </div>
                  </button>
                ))}
              </div>
            </GlassCard>
          )}
        </div>

        {/* Top Clients */}
        <GlassCard variant="strong" padding="md" className="lg:col-span-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Top clients</h2>
              <p className="text-xs text-slate-500">By settled billing</p>
            </div>
            <Link
              to="/clients"
              className="text-xs font-semibold text-accent-600 hover:text-accent-700"
            >
              Manage
            </Link>
          </div>

          {topClientsQuery.isLoading ? (
            <div className="mt-4 space-y-3">
              {[0, 1, 2, 3].map((i) => (
                <GlassSkeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : (
            <div className="mt-4 divide-y divide-slate-200/60">
              {(topClientsQuery.data ?? []).map((client) => (
                <div
                  key={client.clientId}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">{client.name}</p>
                    <p className="text-xs text-slate-500">
                      {client.state} · {client.invoiceCount}{' '}
                      {client.invoiceCount === 1 ? 'invoice' : 'invoices'}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="tabular-money text-sm font-bold text-slate-900">
                      {formatINR(client.totalPaid)}
                    </p>
                    {client.outstanding > 0 ? (
                      <p className="tabular-money text-[11px] text-ambermuted-700">
                        {formatINR(client.outstanding)} due
                      </p>
                    ) : (
                      <p className="text-[11px] text-sage-700">Settled</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </GlassCard>
      </div>

      <ReminderDraftModal
        open={Boolean(reminderTarget)}
        onClose={() => setReminderTarget(null)}
        invoiceId={reminderTarget?.id ?? null}
        invoiceNumber={reminderTarget?.number}
      />
    </PageTransition>
  );
}
