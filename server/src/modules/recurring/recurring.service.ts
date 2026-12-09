import { Frequency } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { AppError } from '../../utils/errors';

export async function listRecurringInvoices(userId: string) {
  return prisma.recurringInvoice.findMany({
    where: { userId },
    include: {
      client: { select: { id: true, name: true, email: true, state: true } },
      _count: { select: { invoices: true } },
    },
    orderBy: { nextRunAt: 'asc' },
  });
}

export async function createRecurringInvoice(
  userId: string,
  data: {
    clientId: string;
    frequency: Frequency;
    nextRunAt: Date;
    endsAt?: Date | null;
    active: boolean;
    templateJson: {
      dueInDays: number;
      notes?: string | null;
      autoSend: boolean;
      items: Array<{
        description: string;
        quantity: number;
        rate: number;
        discount?: number;
        gstRate: number;
      }>;
    };
  },
) {
  const client = await prisma.client.findFirst({
    where: { id: data.clientId, userId },
    select: { id: true },
  });
  if (!client) {
    throw new AppError(404, 'Client not found', 'CLIENT_NOT_FOUND');
  }

  return prisma.recurringInvoice.create({
    data: {
      userId,
      clientId: data.clientId,
      frequency: data.frequency,
      nextRunAt: data.nextRunAt,
      endsAt: data.endsAt ?? null,
      active: data.active,
      templateJson: data.templateJson,
    },
    include: {
      client: { select: { id: true, name: true, email: true, state: true } },
    },
  });
}

export async function updateRecurringInvoice(
  userId: string,
  id: string,
  data: {
    clientId?: string;
    frequency?: Frequency;
    nextRunAt?: Date;
    endsAt?: Date | null;
    active?: boolean;
    templateJson?: Record<string, unknown>;
  },
) {
  const existing = await prisma.recurringInvoice.findFirst({
    where: { id, userId },
    select: { id: true },
  });
  if (!existing) {
    throw new AppError(404, 'Recurring schedule not found', 'RECURRING_NOT_FOUND');
  }

  if (data.clientId) {
    const client = await prisma.client.findFirst({
      where: { id: data.clientId, userId },
      select: { id: true },
    });
    if (!client) {
      throw new AppError(404, 'Client not found', 'CLIENT_NOT_FOUND');
    }
  }

  return prisma.recurringInvoice.update({
    where: { id },
    data: data as never,
    include: {
      client: { select: { id: true, name: true, email: true, state: true } },
    },
  });
}

export async function setRecurringActiveState(userId: string, id: string, active: boolean) {
  const existing = await prisma.recurringInvoice.findFirst({
    where: { id, userId },
    select: { id: true },
  });
  if (!existing) {
    throw new AppError(404, 'Recurring schedule not found', 'RECURRING_NOT_FOUND');
  }

  return prisma.recurringInvoice.update({
    where: { id },
    data: { active },
    include: {
      client: { select: { id: true, name: true, email: true, state: true } },
    },
  });
}
