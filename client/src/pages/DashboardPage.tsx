import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, ArrowUpRight, CheckCircle2, Clock, IndianRupee } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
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
import { listInvoicesApi } from '../api/invoices';
import { CardSkeleton, TableSkeleton } from '../components/Skeletons';
import { StatusBadge } from '../components/StatusBadge';
import { formatDate, formatINR } from '../utils/format';

type RangePreset = 'all' | '30d' | '90d' | '12m';

function getRangeDates(preset: RangePreset): { from?: string; to?: string } {
  if (preset === 'all') return {};
  const now = new Date();
  const from = new Date(now);
  if (preset === '30d') from.setDate(now.getDate() - 30);
  if (preset === '90d') from.setDate(now.getDate() - 90);
  if (preset === '12m') from.setFullYear(now.getFullYear() - 1);
  return {
    from: from.toISOString(),
    to: now.toISOString(),
  };
}

export function DashboardPage() {
  const [preset, setPreset] = useState<RangePreset>('12m');
  const range = getRangeDates(preset);

  const summaryQuery = useQuery({
    queryKey: ['dashboard', 'summary', preset],
    queryFn: () => getDashboardSummaryApi(range),
  });

  const revenueQuery = useQuery({
    queryKey: ['dashboard', 'revenue', preset],
    queryFn: () => getRevenueByMonthApi(range),
  });

  const topClientsQuery = useQuery({
    queryKey: ['dashboard', 'top-clients', preset],
    queryFn: () => getTopClientsApi(range),
  });

  const recentInvoicesQuery = useQuery({
    queryKey: ['invoices', 'recent'],
    queryFn: () => listInvoicesApi({ page: 1, limit: 5 }),
  });

  const summary = summaryQuery.data;

  const statCards = [
    {
      label: 'Total Revenue',
      value: summary ? formatINR(summary.totalRevenue) : '₹0.00',
      sub: `${summary?.countsByStatus.PAID ?? 0} paid invoices`,
      icon: IndianRupee,
      tone: 'bg-indigo-50 text-indigo-600',
    },
    {
      label: 'Outstanding',
      value: summary ? formatINR(summary.outstandingAmount) : '₹0.00',
      sub: `${(summary?.countsByStatus.SENT ?? 0) + (summary?.countsByStatus.PARTIALLY_PAID ?? 0)} open`,
      icon: Clock,
      tone: 'bg-amber-50 text-amber-600',
    },
    {
      label: 'Overdue',
      value: summary ? formatINR(summary.overdueAmount) : '₹0.00',
      sub: `${summary?.countsByStatus.OVERDUE ?? 0} overdue`,
      icon: AlertCircle,
      tone: 'bg-rose-50 text-rose-600',
    },
    {
      label: 'Paid This Month',
      value: summary ? formatINR(summary.paidThisMonth) : '₹0.00',
      sub: 'Collected payments',
      icon: CheckCircle2,
      tone: 'bg-emerald-50 text-emerald-600',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Dashboard</h1>
          <p className="text-sm text-slate-500">Revenue overview, GST collections &amp; pending receivables</p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
          {(
            [
              ['30d', '30 Days'],
              ['90d', '90 Days'],
              ['12m', '12 Months'],
              ['all', 'All Time'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setPreset(key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                preset === key
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {summaryQuery.isLoading
          ? Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />)
          : statCards.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.label}
                  className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
                      {card.label}
                    </span>
                    <div className={`rounded-lg p-2 ${card.tone}`}>
                      <Icon className="h-4 w-4" />
                    </div>
                  </div>
                  <p className="mt-3 text-2xl font-bold text-slate-900">{card.value}</p>
                  <p className="mt-1 text-xs text-slate-500">{card.sub}</p>
                </div>
              );
            })}
      </div>

      {/* Chart + Top Clients */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Monthly Revenue</h2>
              <p className="text-xs text-slate-500">Collected payments by month (INR)</p>
            </div>
          </div>

          <div className="h-72 w-full">
            {revenueQuery.isLoading ? (
              <div className="h-full animate-pulse rounded-lg bg-slate-100" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={(revenueQuery.data ?? []).map((pt) => ({
                    ...pt,
                    revenueRupees: Math.round(pt.revenue / 100),
                  }))}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} />
                  <YAxis
                    tick={{ fontSize: 12, fill: '#64748b' }}
                    tickFormatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`}
                  />
                  <Tooltip
                    formatter={(val) => [`₹${Number(val).toLocaleString('en-IN')}`, 'Revenue']}
                    contentStyle={{
                      borderRadius: '0.75rem',
                      borderColor: '#e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="revenueRupees" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Top Clients</h2>
            <Link to="/clients" className="text-xs font-medium text-indigo-600 hover:text-indigo-500">
              View all
            </Link>
          </div>

          {topClientsQuery.isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-12 animate-pulse rounded-lg bg-slate-100" />
              ))}
            </div>
          ) : (topClientsQuery.data ?? []).length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">No billed clients yet.</p>
          ) : (
            <div className="space-y-3">
              {(topClientsQuery.data ?? []).map((client) => (
                <div
                  key={client.clientId}
                  className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">{client.name}</p>
                    <p className="text-xs text-slate-500">
                      {client.invoiceCount} invoice{client.invoiceCount === 1 ? '' : 's'}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-slate-900">
                      {formatINR(client.totalPaid)}
                    </p>
                    {client.outstanding > 0 ? (
                      <p className="text-[11px] text-amber-600">
                        Due {formatINR(client.outstanding)}
                      </p>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Invoices */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">Recent Invoices</h2>
          <Link
            to="/invoices"
            className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-500"
          >
            All invoices <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {recentInvoicesQuery.isLoading ? (
          <TableSkeleton rows={4} cols={5} />
        ) : (recentInvoicesQuery.data?.items ?? []).length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No invoices created yet.{' '}
            <Link to="/invoices/new" className="font-medium text-indigo-600">
              Create your first invoice
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-6 py-3">Invoice</th>
                  <th className="px-6 py-3">Client</th>
                  <th className="px-6 py-3">Due Date</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(recentInvoicesQuery.data?.items ?? []).map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50">
                    <td className="px-6 py-3.5 font-medium text-indigo-600">
                      <Link to={`/invoices/${inv.id}`}>{inv.number}</Link>
                    </td>
                    <td className="px-6 py-3.5 text-slate-700">{inv.client?.name}</td>
                    <td className="px-6 py-3.5 text-slate-500">{formatDate(inv.dueDate)}</td>
                    <td className="px-6 py-3.5">
                      <StatusBadge status={inv.status} />
                    </td>
                    <td className="px-6 py-3.5 text-right font-semibold text-slate-900">
                      {formatINR(inv.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
