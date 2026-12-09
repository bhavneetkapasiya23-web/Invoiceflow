import { InvoiceStatus, Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';

export interface DateRangeFilter {
  from?: Date;
  to?: Date;
}

export async function getDashboardSummary(userId: string, range: DateRangeFilter) {
  const issueDateFilter =
    range.from || range.to
      ? {
          issueDate: {
            ...(range.from ? { gte: range.from } : {}),
            ...(range.to ? { lte: range.to } : {}),
          },
        }
      : {};

  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const nextMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));

  const [statusGroups, paidThisMonthAgg, overdueAgg] = await Promise.all([
    prisma.invoice.groupBy({
      by: ['status'],
      where: { userId, ...issueDateFilter },
      _count: { _all: true },
      _sum: { total: true, amountPaid: true },
    }),
    prisma.payment.aggregate({
      where: {
        invoice: { userId },
        paidAt: { gte: monthStart, lt: nextMonthStart },
      },
      _sum: { amount: true },
    }),
    prisma.invoice.aggregate({
      where: {
        userId,
        status: InvoiceStatus.OVERDUE,
        ...issueDateFilter,
      },
      _sum: { total: true, amountPaid: true },
    }),
  ]);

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

  for (const row of statusGroups) {
    countsByStatus[row.status] = row._count._all;
    const sumTotal = row._sum.total ?? 0;
    const sumPaid = row._sum.amountPaid ?? 0;

    if (row.status !== InvoiceStatus.VOID && row.status !== InvoiceStatus.DRAFT) {
      totalRevenue += sumPaid;
    }
    if (
      row.status === InvoiceStatus.SENT ||
      row.status === InvoiceStatus.PARTIALLY_PAID ||
      row.status === InvoiceStatus.OVERDUE
    ) {
      outstandingAmount += Math.max(0, sumTotal - sumPaid);
    }
  }

  const overdueAmount = Math.max(
    0,
    (overdueAgg._sum.total ?? 0) - (overdueAgg._sum.amountPaid ?? 0),
  );

  return {
    totalRevenue,
    outstandingAmount,
    overdueAmount,
    paidThisMonth: paidThisMonthAgg._sum.amount ?? 0,
    countsByStatus,
  };
}

export async function getRevenueByMonth(userId: string, range: DateRangeFilter) {
  const now = new Date();
  const defaultFrom = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
  const from = range.from ?? defaultFrom;
  const to = range.to ?? now;

  // SQL aggregation over Payments joined with user's non-VOID Invoices
  const rows = await prisma.$queryRaw<
    Array<{ month: string; revenue: bigint | number }>
  >(Prisma.sql`
    SELECT
      TO_CHAR(DATE_TRUNC('month', p."paidAt"), 'YYYY-MM') AS month,
      COALESCE(SUM(p."amount"), 0) AS revenue
    FROM "Payment" p
    INNER JOIN "Invoice" i ON i."id" = p."invoiceId"
    WHERE i."userId" = ${userId}
      AND i."status" != 'VOID'
      AND p."paidAt" >= ${from}
      AND p."paidAt" <= ${to}
    GROUP BY DATE_TRUNC('month', p."paidAt")
    ORDER BY DATE_TRUNC('month', p."paidAt") ASC
  `);

  const byMonthMap = new Map<string, number>();
  for (const r of rows) {
    byMonthMap.set(r.month, Number(r.revenue));
  }

  // Zero-fill months in the window for smooth Recharts display
  const series: Array<{ month: string; label: string; revenue: number }> = [];
  const cursor = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), 1));
  const endMonth = new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), 1));

  while (cursor <= endMonth && series.length < 24) {
    const ym = `${cursor.getUTCFullYear()}-${String(cursor.getUTCMonth() + 1).padStart(2, '0')}`;
    const label = new Intl.DateTimeFormat('en-IN', {
      month: 'short',
      year: '2-digit',
      timeZone: 'UTC',
    }).format(cursor);
    series.push({
      month: ym,
      label,
      revenue: byMonthMap.get(ym) ?? 0,
    });
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }

  return series;
}

export async function getTopClients(userId: string, range: DateRangeFilter, limit = 5) {
  const grouped = await prisma.invoice.groupBy({
    by: ['clientId'],
    where: {
      userId,
      status: { notIn: [InvoiceStatus.DRAFT, InvoiceStatus.VOID] },
      ...(range.from || range.to
        ? {
            issueDate: {
              ...(range.from ? { gte: range.from } : {}),
              ...(range.to ? { lte: range.to } : {}),
            },
          }
        : {}),
    },
    _sum: { amountPaid: true, total: true },
    _count: { _all: true },
    orderBy: { _sum: { amountPaid: 'desc' } },
    take: limit,
  });

  if (grouped.length === 0) return [];

  const clients = await prisma.client.findMany({
    where: { userId, id: { in: grouped.map((g) => g.clientId) } },
    select: { id: true, name: true, email: true, state: true },
  });
  const clientMap = new Map(clients.map((c) => [c.id, c]));

  return grouped.map((g) => {
    const client = clientMap.get(g.clientId);
    const totalBilled = g._sum.total ?? 0;
    const totalPaid = g._sum.amountPaid ?? 0;
    return {
      clientId: g.clientId,
      name: client?.name ?? 'Unknown Client',
      email: client?.email ?? '',
      state: client?.state ?? null,
      invoiceCount: g._count._all,
      totalBilled,
      totalPaid,
      outstanding: Math.max(0, totalBilled - totalPaid),
    };
  });
}
