import {
  DashboardSummary,
  DateRangePreset,
  InvoiceStatus,
  NotificationItem,
  RevenueMonthPoint,
  TopClient,
} from '../types';
import { mockDb, mockDelay } from './mockDb';

function getWindowStart(preset: DateRangePreset): Date {
  const now = new Date();
  if (preset === '7D') {
    return new Date(now.getTime() - 7 * 86_400_000);
  }
  if (preset === '30D') {
    return new Date(now.getTime() - 30 * 86_400_000);
  }
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
}

export async function getDashboardSummaryApi(
  preset: DateRangePreset = '12M',
): Promise<DashboardSummary> {
  await mockDelay(180);
  const start = getWindowStart(preset);
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

  const countsByStatus: Record<InvoiceStatus, number> = {
    DRAFT: 0,
    SENT: 0,
    PARTIALLY_PAID: 0,
    PAID: 0,
    OVERDUE: 0,
    VOID: 0,
  };

  let totalRevenue = 0;
  let outstandingAmount = 0;
  let overdueAmount = 0;
  let paidThisMonth = 0;

  for (const inv of mockDb.invoices) {
    const issueDate = new Date(inv.issueDate);
    if (issueDate >= start) {
      countsByStatus[inv.status] += 1;
      if (inv.status !== 'DRAFT' && inv.status !== 'VOID') {
        totalRevenue += inv.amountPaid;
      }
    }

    if (inv.status === 'SENT' || inv.status === 'PARTIALLY_PAID' || inv.status === 'OVERDUE') {
      const due = Math.max(0, inv.total - inv.amountPaid);
      outstandingAmount += due;
      if (inv.status === 'OVERDUE') {
        overdueAmount += due;
      }
    }

    for (const pay of inv.payments ?? []) {
      if (new Date(pay.paidAt) >= monthStart) {
        paidThisMonth += pay.amount;
      }
    }
  }

  const overdueCount = mockDb.invoices.filter((i) => i.status === 'OVERDUE').length;

  return {
    totalRevenue,
    outstandingAmount,
    overdueAmount,
    paidThisMonth,
    trends: {
      revenuePct: preset === '7D' ? 8.4 : preset === '30D' ? 14.2 : 22.6,
      outstandingPct: preset === '7D' ? -3.1 : -6.5,
      overdueCount,
      paidMonthPct: 11.8,
    },
    countsByStatus,
  };
}

export async function getRevenueByMonthApi(
  preset: DateRangePreset = '12M',
): Promise<RevenueMonthPoint[]> {
  await mockDelay(210);
  const now = new Date();
  const monthsCount = preset === '7D' ? 6 : preset === '30D' ? 6 : 12;
  const startMonth = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (monthsCount - 1), 1),
  );

  const monthMap = new Map<string, { revenue: number; count: number }>();

  for (const inv of mockDb.invoices) {
    if (inv.status === 'VOID') continue;
    for (const p of inv.payments ?? []) {
      const d = new Date(p.paidAt);
      const ym = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
      const existing = monthMap.get(ym) ?? { revenue: 0, count: 0 };
      existing.revenue += p.amount;
      existing.count += 1;
      monthMap.set(ym, existing);
    }
  }

  const series: RevenueMonthPoint[] = [];
  const cursor = new Date(startMonth.getTime());
  const endMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

  while (cursor <= endMonth) {
    const ym = `${cursor.getUTCFullYear()}-${String(cursor.getUTCMonth() + 1).padStart(2, '0')}`;
    const label = new Intl.DateTimeFormat('en-IN', {
      month: 'short',
      year: '2-digit',
      timeZone: 'UTC',
    }).format(cursor);
    const entry = monthMap.get(ym);
    series.push({
      month: ym,
      label,
      revenue: entry?.revenue ?? 0,
      invoiceCount: entry?.count ?? 0,
    });
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }

  return series;
}

export async function getTopClientsApi(limit = 5): Promise<TopClient[]> {
  await mockDelay(190);
  const map = new Map<string, TopClient>();

  for (const inv of mockDb.invoices) {
    if (inv.status === 'DRAFT' || inv.status === 'VOID') continue;
    const client = mockDb.clients.find((c) => c.id === inv.clientId);
    if (!client) continue;
    const entry = map.get(client.id) ?? {
      clientId: client.id,
      name: client.name,
      email: client.email,
      state: client.state,
      invoiceCount: 0,
      totalBilled: 0,
      totalPaid: 0,
      outstanding: 0,
    };
    entry.invoiceCount += 1;
    entry.totalBilled += inv.total;
    entry.totalPaid += inv.amountPaid;
    entry.outstanding += Math.max(0, inv.total - inv.amountPaid);
    map.set(client.id, entry);
  }

  return Array.from(map.values())
    .sort((a, b) => b.totalPaid - a.totalPaid)
    .slice(0, limit);
}

export async function getNotificationsApi(): Promise<NotificationItem[]> {
  await mockDelay(120);
  return mockDb.notifications.map((n) => ({ ...n }));
}

export async function markNotificationsReadApi(): Promise<void> {
  await mockDelay(100);
  for (const n of mockDb.notifications) {
    n.read = true;
  }
}
