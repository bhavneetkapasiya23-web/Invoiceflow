import { Prisma } from '@prisma/client';
import { AppError } from '../utils/errors';

export function formatInvoiceNumber(prefix: string, year: number, seq: number): string {
  const cleanPrefix = (prefix || 'INV').trim().toUpperCase();
  const padded = String(seq).padStart(4, '0');
  return `${cleanPrefix}-${year}-${padded}`;
}

/**
 * Atomically allocate the next sequential invoice number for a user inside a Prisma transaction.
 * Because `UPDATE ... SET "nextInvoiceSeq" = "nextInvoiceSeq" + 1 RETURNING ...` acquires a row-level
 * lock in PostgreSQL, two concurrent invoice creation requests for the same user can never collide.
 */
export async function allocateNextInvoiceNumber(
  tx: Prisma.TransactionClient,
  userId: string,
  issueDate: Date = new Date(),
): Promise<string> {
  const user = await tx.user.findUnique({
    where: { id: userId },
    select: { id: true },
  });

  if (!user) {
    throw new AppError(404, 'User not found while allocating invoice number', 'USER_NOT_FOUND');
  }

  const updated = await tx.user.update({
    where: { id: userId },
    data: { nextInvoiceSeq: { increment: 1 } },
    select: { invoicePrefix: true, nextInvoiceSeq: true },
  });

  const allocatedSeq = updated.nextInvoiceSeq - 1;
  const year = issueDate.getUTCFullYear();
  return formatInvoiceNumber(updated.invoicePrefix, year, allocatedSeq);
}
