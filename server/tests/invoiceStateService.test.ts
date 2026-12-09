import { InvoiceStatus } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import {
  assertInvoiceEditable,
  assertTransition,
  canTransition,
  resolvePaymentTargetStatus,
} from '../src/services/invoiceStateService';

describe('invoiceStateService', () => {
  it('allows valid lifecycle transitions', () => {
    expect(canTransition(InvoiceStatus.DRAFT, InvoiceStatus.SENT)).toBe(true);
    expect(canTransition(InvoiceStatus.DRAFT, InvoiceStatus.VOID)).toBe(true);
    expect(canTransition(InvoiceStatus.SENT, InvoiceStatus.PARTIALLY_PAID)).toBe(true);
    expect(canTransition(InvoiceStatus.SENT, InvoiceStatus.PAID)).toBe(true);
    expect(canTransition(InvoiceStatus.SENT, InvoiceStatus.OVERDUE)).toBe(true);
    expect(canTransition(InvoiceStatus.OVERDUE, InvoiceStatus.PAID)).toBe(true);
    expect(canTransition(InvoiceStatus.OVERDUE, InvoiceStatus.PARTIALLY_PAID)).toBe(true);
  });

  it('throws on illegal transitions', () => {
    expect(() => assertTransition(InvoiceStatus.DRAFT, InvoiceStatus.PAID)).toThrow();
    expect(() => assertTransition(InvoiceStatus.PAID, InvoiceStatus.SENT)).toThrow();
    expect(() => assertTransition(InvoiceStatus.VOID, InvoiceStatus.SENT)).toThrow();
    expect(() => assertTransition(InvoiceStatus.PAID, InvoiceStatus.VOID)).toThrow();
  });

  it('resolves PARTIALLY_PAID vs PAID based on amountPaid vs total', () => {
    expect(resolvePaymentTargetStatus(InvoiceStatus.SENT, 5000, 10000)).toBe(
      InvoiceStatus.PARTIALLY_PAID,
    );
    expect(resolvePaymentTargetStatus(InvoiceStatus.PARTIALLY_PAID, 10000, 10000)).toBe(
      InvoiceStatus.PAID,
    );
  });

  it('only allows editing DRAFT invoices', () => {
    expect(() => assertInvoiceEditable(InvoiceStatus.DRAFT)).not.toThrow();
    expect(() => assertInvoiceEditable(InvoiceStatus.SENT)).toThrow();
    expect(() => assertInvoiceEditable(InvoiceStatus.PAID)).toThrow();
  });
});
