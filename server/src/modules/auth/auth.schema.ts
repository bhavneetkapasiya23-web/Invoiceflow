import { z } from 'zod';
import {
  optionalGstinSchema,
  optionalLogoUrlSchema,
  optionalTrimmedString,
} from '../../utils/validation';

export const registerSchema = z.object({
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(100),
  name: z.string().trim().min(2, 'Name is required').max(120),
  businessName: optionalTrimmedString(150),
  state: optionalTrimmedString(80),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

export const updateBusinessSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  businessName: optionalTrimmedString(150),
  gstin: optionalGstinSchema,
  address: optionalTrimmedString(300),
  state: optionalTrimmedString(80),
  logoUrl: optionalLogoUrlSchema,
  invoicePrefix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{2,10}$/, 'Invoice prefix must be 2-10 alphanumeric characters')
    .optional(),
});
