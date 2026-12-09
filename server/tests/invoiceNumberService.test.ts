import { describe, expect, it } from 'vitest';
import { allocateNextInvoiceNumber, formatInvoiceNumber } from '../src/services/invoiceNumberService';
import { createMockPrisma } from './helpers/mockPrisma';

describe('invoiceNumberService', () => {
  it('formats invoice numbers with padded sequence', () => {
    expect(formatInvoiceNumber('inv', 2026, 1)).toBe('INV-2026-0001');
    expect(formatInvoiceNumber('ACME', 2026, 42)).toBe('ACME-2026-0042');
  });

  it('allocates unique sequential numbers under concurrent requests', async () => {
    const mockPrisma = createMockPrisma();
    const user = await mockPrisma.user.create({
      data: {
        email: 'owner@test.in',
        passwordHash: 'x',
        name: 'Owner',
        invoicePrefix: 'INV',
        nextInvoiceSeq: 1,
      },
    });

    const issueDate = new Date('2026-06-15T00:00:00.000Z');
    const allocated = await Promise.all(
      Array.from({ length: 10 }).map(() =>
        mockPrisma.$transaction((tx: any) => allocateNextInvoiceNumber(tx, user.id, issueDate)),
      ),
    );

    const unique = new Set(allocated);
    expect(unique.size).toBe(10);
    expect(allocated.sort()).toEqual([
      'INV-2026-0001',
      'INV-2026-0002',
      'INV-2026-0003',
      'INV-2026-0004',
      'INV-2026-0005',
      'INV-2026-0006',
      'INV-2026-0007',
      'INV-2026-0008',
      'INV-2026-0009',
      'INV-2026-0010',
    ]);
  });
});
