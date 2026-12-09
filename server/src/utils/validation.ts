import { z } from 'zod';

/**
 * Standard 15-character Indian GSTIN format:
 * 2-digit state code + 10-char PAN + 1 entity code + 'Z' + 1 check character.
 */
export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export const optionalGstinSchema = z
  .string()
  .trim()
  .toUpperCase()
  .refine((val) => val === '' || GSTIN_REGEX.test(val), {
    message: 'Invalid GSTIN format (must be 15 characters, e.g. 09AABCP1234F1Z5)',
  })
  .optional()
  .nullable()
  .transform((v) => (v && v.length > 0 ? v : null));

/**
 * Validate logo URLs to allow only safe HTTP/HTTPS URLs (prevents javascript:, data:, file: SSRF/XSS).
 */
export const optionalLogoUrlSchema = z
  .string()
  .trim()
  .refine(
    (val) => {
      if (val === '') return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
      } catch {
        return false;
      }
    },
    { message: 'Logo URL must be a valid http:// or https:// URL' },
  )
  .optional()
  .nullable()
  .transform((v) => (v && v.length > 0 ? v : null));

export const optionalTrimmedString = (max = 500) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null));
