import { InvoiceStatus, Prisma } from '@prisma/client';
import { env } from '../../config/env';
import { prisma } from '../../config/prisma';
import { sendInvoiceEmail } from '../../services/emailService';
import { calculateGst, LineItemInput } from '../../services/gstService';
import { allocateNextInvoiceNumber } from '../../services/invoiceNumberService';
import {
  assertInvoiceEditable,
  assertTransition,
} from '../../services/invoiceStateService';
import { applyPaymentToInvoiceTx } from '../../services/paymentService';
import { generateInvoicePdfBuffer } from '../../services/pdfService';
import { AppError } from '../../utils/errors';

export interface CreateInvoiceOptions {
  userId: string;
  clientId: string;
  issueDate: Date;
  dueDate: Date;
  notes?: string | null;
  items: LineItemInput[];
  initialStatus?: InvoiceStatus;
  recurringId?: string | null;
}

/**
 * Create an invoice atomically inside a Prisma transaction:
 * - Verifies client belongs to userId
 * - Recomputes GST & totals server-side from business & client states
 * - Allocates sequential invoice number inside the same transaction
 */
export async function createInvoiceForUser(
  opts: CreateInvoiceOptions,
  txOverride?: Prisma.TransactionClient,
) {
  const run = async (tx: Prisma.TransactionClient) => {
    const [user, client] = await Promise.all([
      tx.user.findUnique({ where: { id: opts.userId } }),
      tx.client.findFirst({ where: { id: opts.clientId, userId: opts.userId } }),
    ]);

    if (!user) throw new AppError(404, 'User not found', 'USER_NOT_FOUND');
    if (!client) throw new AppError(404, 'Client not found', 'CLIENT_NOT_FOUND');

    let gst;
    try {
      gst = calculateGst(user.state, client.state, opts.items);
    } catch (err) {
      throw new AppError(400, (err as Error).message, 'INVALID_LINE_ITEMS');
    }

    const number = await allocateNextInvoiceNumber(tx, opts.userId, opts.issueDate);
    const status = opts.initialStatus ?? InvoiceStatus.DRAFT;

    return tx.invoice.create({
      data: {
        userId: opts.userId,
        clientId: opts.clientId,
        number,
        status,
        issueDate: opts.issueDate,
        dueDate: opts.dueDate,
        currency: 'inr',
        subtotal: gst.subtotal,
        discountTotal: gst.discountTotal,
        cgst: gst.cgst,
        sgst: gst.sgst,
        igst: gst.igst,
        total: gst.total,
        notes: opts.notes ?? null,
        sentAt: status === InvoiceStatus.SENT ? new Date() : null,
        recurringId: opts.recurringId ?? null,
        items: {
          create: gst.items,
        },
      },
      include: {
        client: true,
        items: true,
        payments: true,
      },
    });
  };

  return txOverride ? run(txOverride) : prisma.$transaction(run);
}

export async function listInvoices(
  userId: string,
  query: {
    status?: InvoiceStatus;
    clientId?: string;
    from?: Date;
    to?: Date;
    search?: string;
    page: number;
    limit: number;
  },
) {
  const where: Prisma.InvoiceWhereInput = {
    userId,
    ...(query.status ? { status: query.status } : {}),
    ...(query.clientId ? { clientId: query.clientId } : {}),
    ...(query.from || query.to
      ? {
          issueDate: {
            ...(query.from ? { gte: query.from } : {}),
            ...(query.to ? { lte: query.to } : {}),
          },
        }
      : {}),
    ...(query.search
      ? {
          OR: [
            { number: { contains: query.search, mode: 'insensitive' } },
            { client: { name: { contains: query.search, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };

  const skip = (query.page - 1) * query.limit;
  const [items, total] = await Promise.all([
    prisma.invoice.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take: query.limit,
      include: {
        client: { select: { id: true, name: true, email: true, state: true } },
      },
    }),
    prisma.invoice.count({ where }),
  ]);

  return {
    items,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getInvoiceById(userId: string, invoiceId: string) {
  const invoice = await prisma.invoice.findFirst({
    where: { id: invoiceId, userId },
    include: {
      client: true,
      items: true,
      payments: { orderBy: { paidAt: 'desc' } },
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          businessName: true,
          gstin: true,
          address: true,
          state: true,
          logoUrl: true,
        },
      },
    },
  });

  if (!invoice) {
    throw new AppError(404, 'Invoice not found', 'INVOICE_NOT_FOUND');
  }
  return invoice;
}

export async function updateDraftInvoice(
  userId: string,
  invoiceId: string,
  input: {
    clientId?: string;
    issueDate?: Date;
    dueDate?: Date;
    notes?: string | null;
    items?: LineItemInput[];
  },
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.invoice.findFirst({
      where: { id: invoiceId, userId },
      include: { items: true, user: true },
    });

    if (!existing) {
      throw new AppError(404, 'Invoice not found', 'INVOICE_NOT_FOUND');
    }

    assertInvoiceEditable(existing.status);

    const targetClientId = input.clientId ?? existing.clientId;
    const client = await tx.client.findFirst({
      where: { id: targetClientId, userId },
    });
    if (!client) {
      throw new AppError(404, 'Client not found', 'CLIENT_NOT_FOUND');
    }

    const nextIssueDate = input.issueDate ?? existing.issueDate;
    const nextDueDate = input.dueDate ?? existing.dueDate;
    if (nextDueDate < nextIssueDate) {
      throw new AppError(400, 'Due date must be on or after issue date', 'INVALID_DATES');
    }

    const rawItems: LineItemInput[] =
      input.items ??
      existing.items.map((it) => ({
        description: it.description,
        quantity: it.quantity,
        rate: it.rate,
        discount: it.discount,
        gstRate: it.gstRate,
      }));

    let gst;
    try {
      gst = calculateGst(existing.user.state, client.state, rawItems);
    } catch (err) {
      throw new AppError(400, (err as Error).message, 'INVALID_LINE_ITEMS');
    }

    if (input.items) {
      await tx.invoiceItem.deleteMany({ where: { invoiceId: existing.id } });
    }

    return tx.invoice.update({
      where: { id: existing.id },
      data: {
        clientId: targetClientId,
        issueDate: nextIssueDate,
        dueDate: nextDueDate,
        notes: input.notes !== undefined ? input.notes : existing.notes,
        subtotal: gst.subtotal,
        discountTotal: gst.discountTotal,
        cgst: gst.cgst,
        sgst: gst.sgst,
        igst: gst.igst,
        total: gst.total,
        ...(input.items ? { items: { create: gst.items } } : {}),
      },
      include: {
        client: true,
        items: true,
        payments: true,
      },
    });
  });
}

export async function sendInvoice(userId: string, invoiceId: string) {
  const invoice = await prisma.invoice.findFirst({
    where: { id: invoiceId, userId },
    include: {
      client: true,
      items: true,
      user: {
        select: {
          name: true,
          email: true,
          businessName: true,
          gstin: true,
          address: true,
          state: true,
          logoUrl: true,
        },
      },
    },
  });

  if (!invoice) {
    throw new AppError(404, 'Invoice not found', 'INVOICE_NOT_FOUND');
  }

  assertTransition(invoice.status, InvoiceStatus.SENT);

  const sentAt = new Date();
  const updated = await prisma.invoice.update({
    where: { id: invoice.id },
    data: {
      status: InvoiceStatus.SENT,
      sentAt,
    },
    include: {
      client: true,
      items: true,
      payments: true,
      user: {
        select: {
          name: true,
          email: true,
          businessName: true,
          gstin: true,
          address: true,
          state: true,
          logoUrl: true,
        },
      },
    },
  });

  const pdfBuffer = await generateInvoicePdfBuffer(updated);
  const publicUrl = `${env.publicAppUrl.replace(/\/$/, '')}/pay/${updated.publicToken}`;

  const emailResult = await sendInvoiceEmail({
    to: updated.client.email,
    clientName: updated.client.name,
    businessName: updated.user.businessName || updated.user.name,
    invoiceNumber: updated.number,
    totalPaise: updated.total,
    dueDate: updated.dueDate,
    publicUrl,
    pdfBuffer,
  });

  return {
    invoice: updated,
    email: emailResult,
  };
}

export async function voidInvoice(userId: string, invoiceId: string) {
  const existing = await prisma.invoice.findFirst({
    where: { id: invoiceId, userId },
  });
  if (!existing) {
    throw new AppError(404, 'Invoice not found', 'INVOICE_NOT_FOUND');
  }

  assertTransition(existing.status, InvoiceStatus.VOID);

  return prisma.invoice.update({
    where: { id: existing.id },
    data: { status: InvoiceStatus.VOID },
    include: {
      client: true,
      items: true,
      payments: true,
    },
  });
}

export async function getInvoicePdf(userId: string, invoiceId: string) {
  const invoice = await getInvoiceById(userId, invoiceId);
  const buffer = await generateInvoicePdfBuffer(invoice);
  return { invoice, buffer };
}

export async function recordManualPayment(
  userId: string,
  invoiceId: string,
  input: { amount: number; method: string; paidAt?: Date },
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.invoice.findFirst({
      where: { id: invoiceId, userId },
      select: { id: true },
    });
    if (!existing) {
      throw new AppError(404, 'Invoice not found', 'INVOICE_NOT_FOUND');
    }

    return applyPaymentToInvoiceTx(tx, {
      invoiceId: existing.id,
      amount: input.amount,
      method: input.method,
      paidAt: input.paidAt,
    });
  });
}
