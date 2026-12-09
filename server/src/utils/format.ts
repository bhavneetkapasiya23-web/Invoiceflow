import { User } from '@prisma/client';

/**
 * Format integer paise into Indian Rupee display string with Indian digit grouping (e.g., ₹1,23,456.00).
 */
export function formatInrFromPaise(paise: number, withSymbol = true): string {
  const negative = paise < 0;
  const abs = Math.abs(paise);
  const rupees = abs / 100;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(rupees);

  const prefix = negative ? '-' : '';
  return withSymbol ? `${prefix}₹${formatted}` : `${prefix}INR ${formatted}`;
}

export type PublicUser = Omit<User, 'passwordHash'>;

/**
 * Strip sensitive credentials before returning a User object to any client.
 */
export function sanitizeUser(user: User): PublicUser {
  const { passwordHash: _removed, ...safe } = user;
  return safe;
}
