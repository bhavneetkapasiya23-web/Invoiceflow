import { InvoiceStatus } from '@prisma/client';
import cron from 'node-cron';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { sendOverdueReminderEmail } from '../services/emailService';
import { assertTransition } from '../services/invoiceStateService';

const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

export async function runOverdueJob(now: Date = new Date()): Promise<{
  markedOverdue: number;
  remindersSent: number;
}> {
  // 1. Transition SENT / PARTIALLY_PAID invoices past dueDate to OVERDUE
  const newlyDue = await prisma.invoice.findMany({
    where: {
      status: { in: [InvoiceStatus.SENT, InvoiceStatus.PARTIALLY_PAID] },
      dueDate: { lt: now },
    },
  });

  let markedOverdue = 0;
  for (const inv of newlyDue) {
    assertTransition(inv.status, InvoiceStatus.OVERDUE);
    const result = await prisma.invoice.updateMany({
      where: {
        id: inv.id,
        status: { in: [InvoiceStatus.SENT, InvoiceStatus.PARTIALLY_PAID] },
      },
      data: { status: InvoiceStatus.OVERDUE },
    });
    markedOverdue += result.count;
  }

  // 2. Send reminders for OVERDUE invoices (max once every 3 days)
  const reminderCutoff = new Date(now.getTime() - THREE_DAYS_MS);
  const dueForReminder = await prisma.invoice.findMany({
    where: {
      status: InvoiceStatus.OVERDUE,
      OR: [{ lastReminderAt: null }, { lastReminderAt: { lte: reminderCutoff } }],
    },
    include: {
      client: true,
      user: { select: { name: true, businessName: true } },
    },
  });

  let remindersSent = 0;
  for (const inv of dueForReminder) {
    const balanceDue = Math.max(0, inv.total - inv.amountPaid);
    if (balanceDue <= 0) continue;

    // Optimistic claim so concurrent runs cannot double-send
    const claimed = await prisma.invoice.updateMany({
      where: {
        id: inv.id,
        status: InvoiceStatus.OVERDUE,
        OR: [{ lastReminderAt: null }, { lastReminderAt: { lte: reminderCutoff } }],
      },
      data: { lastReminderAt: now },
    });

    if (claimed.count === 0) continue;

    const publicUrl = `${env.publicAppUrl.replace(/\/$/, '')}/pay/${inv.publicToken}`;
    await sendOverdueReminderEmail({
      to: inv.client.email,
      clientName: inv.client.name,
      businessName: inv.user.businessName || inv.user.name,
      invoiceNumber: inv.number,
      balanceDuePaise: balanceDue,
      dueDate: inv.dueDate,
      publicUrl,
    });
    remindersSent += 1;
  }

  return { markedOverdue, remindersSent };
}

export function scheduleOverdueJob() {
  // Runs daily at 02:00 server time
  return cron.schedule('0 2 * * *', () => {
    runOverdueJob().catch((err) => {
      console.error('[OverdueJob] Failed:', err);
    });
  });
}
