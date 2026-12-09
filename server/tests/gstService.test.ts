import { describe, expect, it } from 'vitest';
import { calculateGst, isIntraState, normalizeState } from '../src/services/gstService';

describe('gstService', () => {
  it('normalizes state names with whitespace and casing', () => {
    expect(normalizeState('  Uttar   Pradesh ')).toBe('uttar pradesh');
    expect(isIntraState('Uttar Pradesh', 'uttar pradesh')).toBe(true);
    expect(isIntraState('Uttar Pradesh', 'Maharashtra')).toBe(false);
    expect(isIntraState('Uttar Pradesh', null)).toBe(false);
  });

  it('splits GST equally into CGST + SGST for intra-state invoices', () => {
    const res = calculateGst('Uttar Pradesh', 'Uttar Pradesh', [
      { description: 'Web Design', quantity: 5, rate: 100000, discount: 0, gstRate: 18 },
    ]);

    expect(res.taxType).toBe('CGST_SGST');
    expect(res.subtotal).toBe(500000);
    expect(res.discountTotal).toBe(0);
    expect(res.taxableTotal).toBe(500000);
    expect(res.cgst).toBe(45000);
    expect(res.sgst).toBe(45000);
    expect(res.igst).toBe(0);
    expect(res.total).toBe(590000);
  });

  it('assigns full GST to IGST for inter-state invoices', () => {
    const res = calculateGst('Uttar Pradesh', 'Maharashtra', [
      { description: 'Consulting', quantity: 2, rate: 250000, discount: 50000, gstRate: 18 },
    ]);

    expect(res.taxType).toBe('IGST');
    expect(res.subtotal).toBe(500000);
    expect(res.discountTotal).toBe(50000);
    expect(res.taxableTotal).toBe(450000);
    expect(res.cgst).toBe(0);
    expect(res.sgst).toBe(0);
    expect(res.igst).toBe(81000);
    expect(res.total).toBe(531000);
  });

  it('handles zero-tax items accurately', () => {
    const res = calculateGst('Delhi', 'Delhi', [
      { description: 'Exempt Book', quantity: 3, rate: 10000, discount: 0, gstRate: 0 },
    ]);

    expect(res.cgst).toBe(0);
    expect(res.sgst).toBe(0);
    expect(res.total).toBe(30000);
  });

  it('rounds each line item tax in paise before summing and preserves exact odd-paise split', () => {
    // Line 1: taxable 333 paise * 18% = 59.94 -> rounds to 60 paise
    // Line 2: taxable 101 paise * 5% = 5.05 -> rounds to 5 paise
    // Sum = 65 paise (odd!). Intra-state split: cgst=32, sgst=33 so cgst+sgst === 65
    const res = calculateGst('Karnataka', 'Karnataka', [
      { description: 'Item A', quantity: 1, rate: 333, discount: 0, gstRate: 18 },
      { description: 'Item B', quantity: 1, rate: 101, discount: 0, gstRate: 5 },
    ]);

    expect(res.items[0].taxAmount).toBe(60);
    expect(res.items[1].taxAmount).toBe(5);
    expect(res.cgst + res.sgst).toBe(65);
    expect(res.cgst).toBe(32);
    expect(res.sgst).toBe(33);
    expect(res.total).toBe(333 + 101 + 65);
  });

  it('rejects empty items or discount exceeding line amount', () => {
    expect(() => calculateGst('Delhi', 'Delhi', [])).toThrow();
    expect(() =>
      calculateGst('Delhi', 'Delhi', [
        { description: 'Bad', quantity: 1, rate: 1000, discount: 2000, gstRate: 18 },
      ]),
    ).toThrow();
  });
});
