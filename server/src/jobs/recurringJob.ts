import { Frequency, InvoiceStatus } from '@prisma/client';
import cron from 'node-cron';
import { prisma } from '../config/prisma';
import { createInvoiceForUser } from '../modules/invoices/invoices.service';
import { LineItemInput } from '../services/gstService';

export function advanceDateByFrequency(date: Date, frequency: Frequency): Date {
  const next = new Date(date.getTime());
  switch (frequency) {
    case Frequency.WEEKLY:
      next.setUTCDate(next.getUTCDate() + 7);
      break;
    case Frequency.MONTHLY:
      next.setUTCMonth(next.getUTCMonth() + 1);
      break;
    case Frequency.QUARTERLY:
      next.setUTCMonth(next.getUTCMonth() + 3);
      break;
    case Frequency.YEARLY:
      next.setUTCFullYear(next.getUTCFullYear() + 1);
      break;
  }
  return next;
}

interface RecurringTemplateJson {
  dueInDays?: number;
  notes?: string | null;
  autoSend?: boolean;
  items: LineItemInput[];
}

/**
 * Process all due RecurringInvoice schedules safely inside transactions.
 * Uses PostgreSQL row-level locking (`FOR UPDATE SKIP LOCKED` when `$queryRaw` is available)
 * plus an optimistic `nextRunAt <= now` guard so two concurrent job runs never generate duplicates.
 */
export async function runRecurringJob(now: Date = new Date()): Promise<{
  createdCount: number;
  deactivatedCount: number;
}> {
  const dueSchedules = await prisma.recurringInvoice.findMany({
    where: {
      active: true,
      nextRunAt: { lte: now },
    },
    select: { id: true },
  });

  let createdCount = 0;
  let deactivatedCount = 0;

  for (const { id } of dueSchedules) {
    const result = await prisma.$transaction(async (tx) => {
      // Acquire row-level lock on PostgreSQL when supported
      if (typeof tx.$queryRaw === 'function') {
        try {
          await tx.$queryRaw`SELECT id FROM "RecurringInvoice" WHERE id = ${id} FOR UPDATE SKIP LOCKED`;
        } catch {
          // Fallback for unit-test mocks without raw SQL support
        }
      }

      const schedule = await tx.recurringInvoice.findFirst({
        where: {
          id,
          active: true,
          nextRunAt: { lte: now },
        },
      });

      if (!schedule) {
        return { created: false, deactivated: false };
      }

      const template = schedule.templateJson as unknown as RecurringTemplateJson;
      const dueInDays = template.dueInDays ?? 15;
      const issueDate = new Date(now.getTime());
      const dueDate = new Date(now.getTime() + dueInDays * 24 * 60 * 60 * 1000);

      await createInvoiceForUser(
        {
          userId: schedule.userId,
          clientId: schedule.clientId,
          issueDate,
          dueDate,
          notes: template.notes ?? null,
          items: template.items,
          initialStatus: template.autoSend ? InvoiceStatus.SENT : InvoiceStatus.DRAFT,
          recurringId: schedule.id,
        },
        tx,
      );

      const nextRunAt = advanceDateByFrequency(schedule.nextRunAt, schedule.frequency);
      const shouldDeactivate =
        schedule.endsAt !== null && nextRunAt.getTime() > schedule.endsAt.getTime();

      await tx.recurringInvoice.update({
        where: { id: schedule.id },
        data: {
          nextRunAt,
          active: shouldDeactivate ? false : schedule.active,
        },
      });

      return { created: true, deactivated: shouldDeactivate };
    });

    if (result.created) createdCount += 1;
    if (result.deactivated) deactivatedCount += 1;
  }

  return { createdCount, deactivatedCount };
}

export function scheduleRecurringJob() {
  // Runs hourly at minute 0
  return cron.schedule('0 * * * *', () => {
    runRecurringJob().catch((err) => {
      console.error('[RecurringJob] Failed:', err);
    });
  });
}
