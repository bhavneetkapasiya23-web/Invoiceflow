import { InvoiceStatus } from '@prisma/client';
import { AppError } from '../utils/errors';

const ALLOWED_TRANSITIONS: Record<InvoiceStatus, readonly InvoiceStatus[]> = {
  DRAFT: [InvoiceStatus.SENT, InvoiceStatus.VOID],
  SENT: [
    InvoiceStatus.PARTIALLY_PAID,
    InvoiceStatus.PAID,
    InvoiceStatus.OVERDUE,
    InvoiceStatus.VOID,
  ],
  PARTIALLY_PAID: [
    InvoiceStatus.PARTIALLY_PAID,
    InvoiceStatus.PAID,
    InvoiceStatus.OVERDUE,
  ],
  OVERDUE: [InvoiceStatus.PARTIALLY_PAID, InvoiceStatus.PAID],
  PAID: [],
  VOID: [],
};

export function canTransition(from: InvoiceStatus, to: InvoiceStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function assertTransition(from: InvoiceStatus, to: InvoiceStatus): void {
  if (!canTransition(from, to)) {
    throw new AppError(
      400,
      `Illegal invoice status transition from ${from} to ${to}`,
      'INVALID_STATUS_TRANSITION',
    );
  }
}

export function resolvePaymentTargetStatus(
  currentStatus: InvoiceStatus,
  newAmountPaid: number,
  total: number,
): InvoiceStatus {
  const target = newAmountPaid >= total ? InvoiceStatus.PAID : InvoiceStatus.PARTIALLY_PAID;
  assertTransition(currentStatus, target);
  return target;
}

export function assertInvoiceEditable(status: InvoiceStatus): void {
  if (status !== InvoiceStatus.DRAFT) {
    throw new AppError(
      400,
      `Only DRAFT invoices can be edited (current status: ${status})`,
      'INVOICE_NOT_EDITABLE',
    );
  }
}
