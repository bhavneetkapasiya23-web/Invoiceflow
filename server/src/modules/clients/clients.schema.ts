import { z } from 'zod';
import { optionalGstinSchema, optionalTrimmedString } from '../../utils/validation';

export const createClientSchema = z.object({
  name: z.string().trim().min(2, 'Client name is required').max(150),
  email: z.string().trim().email('Valid client email is required').toLowerCase(),
  gstin: optionalGstinSchema,
  address: optionalTrimmedString(300),
  state: optionalTrimmedString(80),
});

export const updateClientSchema = createClientSchema.partial();

export const listClientsQuerySchema = z.object({
  search: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
