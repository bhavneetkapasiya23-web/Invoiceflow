import { Invoice, InvoiceStatus, Payment, Prisma } from '@prisma/client';
import { AppError } from '../utils/errors';
import { resolvePaymentTargetStatus } from './invoiceStateService';

export interface RecordPaymentTxInput {
  invoiceId: string;
  amount: number; // integer paise
  method: string;
  stripeSessionId?: string | null;
  stripePaymentIntentId?: string | null;
  paidAt?: Date;
}

/**
 * Apply a payment to an invoice inside an existing Prisma transaction.
 * Used identically by Stripe webhooks and manual cash/bank transfer recording.
 */
export async function applyPaymentToInvoiceTx(
  tx: Prisma.TransactionClient,
  input: RecordPaymentTxInput,
): Promise<{ invoice: Invoice; payment: Payment }> {
  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new AppError(400, 'Payment amount must be a positive integer in paise', 'INVALID_AMOUNT');
  }

  const invoice = await tx.invoice.findUnique({
    where: { id: input.invoiceId },
  });

  if (!invoice) {
    throw new AppError(404, 'Invoice not found', 'INVOICE_NOT_FOUND');
  }

  if (
    invoice.status !== InvoiceStatus.SENT &&
    invoice.status !== InvoiceStatus.PARTIALLY_PAID &&
    invoice.status !== InvoiceStatus.OVERDUE
  ) {
    throw new AppError(
      400,
      `Cannot record payment for invoice in status ${invoice.status}`,
      'PAYMENT_NOT_ALLOWED',
    );
  }

  const remaining = invoice.total - invoice.amountPaid;
  if (remaining <= 0) {
    throw new AppError(400, 'Invoice is already fully paid', 'ALREADY_PAID');
  }

  if (input.amount > remaining) {
    throw new AppError(
      400,
      `Payment amount (${input.amount}) exceeds remaining balance (${remaining})`,
      'OVERPAYMENT_NOT_ALLOWED',
    );
  }

  const newAmountPaid = invoice.amountPaid + input.amount;
  const nextStatus = resolvePaymentTargetStatus(invoice.status, newAmountPaid, invoice.total);
  const paidAt = input.paidAt ?? new Date();

  const payment = await tx.payment.create({
    data: {
      invoiceId: invoice.id,
      amount: input.amount,
      method: input.method,
      stripeSessionId: input.stripeSessionId ?? null,
      stripePaymentIntentId: input.stripePaymentIntentId ?? null,
      paidAt,
    },
  });

  const updatedInvoice = await tx.invoice.update({
    where: { id: invoice.id },
    data: {
      amountPaid: newAmountPaid,
      status: nextStatus,
      paidAt: nextStatus === InvoiceStatus.PAID ? paidAt : invoice.paidAt,
    },
  });

  return { invoice: updatedInvoice, payment };
}
