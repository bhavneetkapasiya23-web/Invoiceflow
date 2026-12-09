import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Frequency, InvoiceStatus } from '@prisma/client';

const { sendOverdueReminderEmailMock } = vi.hoisted(() => ({
  sendOverdueReminderEmailMock: vi.fn(async () => ({ messageId: 'rem-1' })),
}));

vi.mock('../src/config/prisma', async () => {
  const { createMockPrisma } = await import('./helpers/mockPrisma');
  return { prisma: createMockPrisma() };
});

vi.mock('../src/services/emailService', () => ({
  sendInvoiceEmail: vi.fn(async () => ({ messageId: 'inv-1' })),
  sendOverdueReminderEmail: sendOverdueReminderEmailMock,
}));

import { prisma } from '../src/config/prisma';
import { runOverdueJob } from '../src/jobs/overdueJob';
import { advanceDateByFrequency, runRecurringJob } from '../src/jobs/recurringJob';

const prismaInstance = prisma as any;

describe('Scheduled Jobs (overdueJob & recurringJob)', () => {
  beforeEach(() => {
    prismaInstance.reset();
    sendOverdueReminderEmailMock.mockClear();
  });

  it('marks past-due SENT invoices OVERDUE and throttles reminders to once per 3 days', async () => {
    const user = await prismaInstance.user.create({
      data: {
        email: 'u@test.in',
        passwordHash: 'x',
        name: 'Owner',
        businessName: 'Studio',
        state: 'Delhi',
      },
    });
    const client = await prismaInstance.client.create({
      data: {
        userId: user.id,
        name: 'Client X',
        email: 'x@client.in',
        state: 'Delhi',
      },
    });

    const now = new Date('2026-06-15T10:00:00.000Z');
    const pastDue = new Date('2026-06-10T10:00:00.000Z');

    const inv = await prismaInstance.invoice.create({
      data: {
        userId: user.id,
        clientId: client.id,
        number: 'INV-2026-0001',
        status: InvoiceStatus.SENT,
        issueDate: new Date('2026-06-01T10:00:00.000Z'),
        dueDate: pastDue,
        subtotal: 10000,
        total: 11800,
      },
    });

    // First run marks OVERDUE & sends 1 reminder
    const first = await runOverdueJob(now);
    expect(first.markedOverdue).toBe(1);
    expect(first.remindersSent).toBe(1);
    expect(sendOverdueReminderEmailMock).toHaveBeenCalledTimes(1);

    const updated = await prismaInstance.invoice.findUnique({ where: { id: inv.id } });
    expect(updated.status).toBe(InvoiceStatus.OVERDUE);

    // Running again 1 day later sends 0 reminders (within 3-day cooldown)
    const oneDayLater = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const second = await runOverdueJob(oneDayLater);
    expect(second.markedOverdue).toBe(0);
    expect(second.remindersSent).toBe(0);

    // Running 4 days later sends another reminder
    const fourDaysLater = new Date(now.getTime() + 4 * 24 * 60 * 60 * 1000);
    const third = await runOverdueJob(fourDaysLater);
    expect(third.remindersSent).toBe(1);
  });

  it('creates recurring invoice once, advances nextRunAt, and deactivates after endsAt', async () => {
    const user = await prismaInstance.user.create({
      data: {
        email: 'rec@test.in',
        passwordHash: 'x',
        name: 'Owner',
        state: 'Delhi',
      },
    });
    const client = await prismaInstance.client.create({
      data: {
        userId: user.id,
        name: 'Retainer Client',
        email: 'ret@client.in',
        state: 'Delhi',
      },
    });

    const runAt = new Date('2026-06-01T00:00:00.000Z');
    const endsAt = new Date('2026-06-15T00:00:00.000Z');

    const schedule = await prismaInstance.recurringInvoice.create({
      data: {
        userId: user.id,
        clientId: client.id,
        frequency: Frequency.MONTHLY,
        nextRunAt: runAt,
        endsAt,
        active: true,
        templateJson: {
          dueInDays: 15,
          autoSend: true,
          notes: 'Monthly retainer',
          items: [{ description: 'Retainer', quantity: 1, rate: 500000, gstRate: 18 }],
        },
      },
    });

    const first = await runRecurringJob(new Date('2026-06-02T00:00:00.000Z'));
    expect(first.createdCount).toBe(1);
    expect(first.deactivatedCount).toBe(1);

    // Running a second time immediately must NOT create a duplicate invoice
    const second = await runRecurringJob(new Date('2026-06-02T01:00:00.000Z'));
    expect(second.createdCount).toBe(0);

    const updatedSchedule = await prismaInstance.recurringInvoice.findFirst({
      where: { id: schedule.id },
    });
    expect(updatedSchedule.active).toBe(false);
    expect(updatedSchedule.nextRunAt.toISOString()).toBe(
      advanceDateByFrequency(runAt, Frequency.MONTHLY).toISOString(),
    );

    expect(prismaInstance.__db.invoices).toHaveLength(1);
    expect(prismaInstance.__db.invoices[0].status).toBe(InvoiceStatus.SENT);
    expect(prismaInstance.__db.invoices[0].total).toBe(590000);
  });
});
