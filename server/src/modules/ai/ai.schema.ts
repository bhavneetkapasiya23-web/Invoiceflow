import { z } from 'zod';

export const aiInvoiceDraftRequestSchema = z.object({
  prompt: z.string().trim().min(5, 'Prompt is too short').max(600),
});

export const aiInvoiceDraftResponseSchema = z.object({
  clientName: z.string().trim().min(1),
  items: z
    .array(
      z.object({
        description: z.string().trim().min(1),
        quantity: z.number().int().min(1),
        rate: z.number().int().min(0), // paise
        gstRate: z.number().int().min(0).max(100).default(18),
      }),
    )
    .min(1),
  dueInDays: z.number().int().min(0).max(365).default(15),
  notes: z.string().optional().default(''),
});

export const aiReminderDraftRequestSchema = z.object({
  invoiceId: z.string().min(1),
  tone: z.enum(['friendly', 'firm']).default('friendly'),
});
