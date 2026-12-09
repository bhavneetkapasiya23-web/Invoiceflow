import { Frequency } from '@prisma/client';
import { z } from 'zod';
import { lineItemInputSchema } from '../invoices/invoices.schema';
import { optionalTrimmedString } from '../../utils/validation';

export const recurringTemplateSchema = z.object({
  dueInDays: z.number().int().min(0).max(365).default(15),
  notes: optionalTrimmedString(1000),
  autoSend: z.boolean().default(false),
  items: z.array(lineItemInputSchema).min(1).max(100),
});

export const createRecurringSchema = z.object({
  clientId: z.string().min(1, 'Client is required'),
  frequency: z.nativeEnum(Frequency),
  nextRunAt: z.coerce.date(),
  endsAt: z.coerce.date().optional().nullable(),
  active: z.boolean().optional().default(true),
  templateJson: recurringTemplateSchema,
});

export const updateRecurringSchema = z.object({
  clientId: z.string().min(1).optional(),
  frequency: z.nativeEnum(Frequency).optional(),
  nextRunAt: z.coerce.date().optional(),
  endsAt: z.coerce.date().optional().nullable(),
  active: z.boolean().optional(),
  templateJson: recurringTemplateSchema.optional(),
});
