import { InvoiceStatus } from '@prisma/client';
import { z } from 'zod';
import { optionalTrimmedString } from '../../utils/validation';

export const lineItemInputSchema = z.object({
  description: z.string().trim().min(1, 'Item description is required').max(300),
  quantity: z.number().int().min(1, 'Quantity must be at least 1').max(100000),
  rate: z.number().int().min(0, 'Rate must be >= 0 paise').max(1_000_000_000),
  discount: z.number().int().min(0).max(1_000_000_000).optional().default(0),
  gstRate: z.number().int().min(0).max(100),
});

export const createInvoiceSchema = z
  .object({
    clientId: z.string().min(1, 'Client is required'),
    issueDate: z.coerce.date(),
    dueDate: z.coerce.date(),
    notes: optionalTrimmedString(1000),
    items: z.array(lineItemInputSchema).min(1, 'At least one line item is required').max(100),
  })
  .refine((data) => data.dueDate >= data.issueDate, {
    message: 'Due date must be on or after issue date',
    path: ['dueDate'],
  });

export const updateInvoiceSchema = z
  .object({
    clientId: z.string().min(1).optional(),
    issueDate: z.coerce.date().optional(),
    dueDate: z.coerce.date().optional(),
    notes: optionalTrimmedString(1000),
    items: z.array(lineItemInputSchema).min(1).max(100).optional(),
  })
  .refine(
    (data) => {
      if (data.issueDate && data.dueDate) {
        return data.dueDate >= data.issueDate;
      }
      return true;
    },
    { message: 'Due date must be on or after issue date', path: ['dueDate'] },
  );

export const listInvoicesQuerySchema = z.object({
  status: z.nativeEnum(InvoiceStatus).optional(),
  clientId: z.string().optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  search: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const recordPaymentSchema = z.object({
  amount: z.number().int().min(1, 'Amount must be at least 1 paisa'),
  method: z.enum(['cash', 'bank_transfer', 'upi', 'cheque', 'other']).default('bank_transfer'),
  paidAt: z.coerce.date().optional(),
});
