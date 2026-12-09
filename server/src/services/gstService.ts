export interface LineItemInput {
  description: string;
  quantity: number;
  rate: number; // integer paise
  discount?: number; // integer paise
  gstRate: number; // integer percent, e.g. 0, 5, 12, 18, 28
}

export interface ComputedLineItem {
  description: string;
  quantity: number;
  rate: number;
  discount: number;
  gstRate: number;
  taxable: number;
  taxAmount: number;
}

export interface GstCalculationResult {
  taxType: 'CGST_SGST' | 'IGST';
  items: ComputedLineItem[];
  subtotal: number;
  discountTotal: number;
  taxableTotal: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
}

/**
 * Normalize Indian state names / GST codes for deterministic comparison.
 */
export function normalizeState(state?: string | null): string {
  return (state ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Determine whether business and client are in the same Indian state.
 * If either state is blank, we default to inter-state (IGST).
 */
export function isIntraState(
  businessState?: string | null,
  clientState?: string | null,
): boolean {
  const b = normalizeState(businessState);
  const c = normalizeState(clientState);
  return b.length > 0 && c.length > 0 && b === c;
}

/**
 * Pure GST calculation engine in integer paise.
 *
 * Rounding rule:
 * 1. For each line item, compute `taxable = quantity * rate - discount` (in integer paise).
 * 2. Compute `taxAmount = Math.round((taxable * gstRate) / 100)` per line item.
 * 3. Sum `taxAmount` across all line items.
 * 4. If intra-state (businessState === clientState), split total tax into CGST and SGST
 *    using `cgst = Math.floor(taxTotal / 2)` and `sgst = taxTotal - cgst` so `cgst + sgst === taxTotal`.
 *    Otherwise, assign the full `taxTotal` to `igst`.
 */
export function calculateGst(
  businessState: string | null | undefined,
  clientState: string | null | undefined,
  rawItems: LineItemInput[],
): GstCalculationResult {
  if (rawItems.length === 0) {
    throw new Error('At least one line item is required');
  }

  let subtotal = 0;
  let discountTotal = 0;
  let taxTotal = 0;

  const items: ComputedLineItem[] = rawItems.map((item) => {
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw new Error(`Invalid quantity for "${item.description}"`);
    }
    if (!Number.isInteger(item.rate) || item.rate < 0) {
      throw new Error(`Invalid rate for "${item.description}"`);
    }
    const discount = item.discount ?? 0;
    if (!Number.isInteger(discount) || discount < 0) {
      throw new Error(`Invalid discount for "${item.description}"`);
    }
    if (!Number.isInteger(item.gstRate) || item.gstRate < 0 || item.gstRate > 100) {
      throw new Error(`Invalid GST rate for "${item.description}"`);
    }

    const lineGross = item.quantity * item.rate;
    if (discount > lineGross) {
      throw new Error(`Discount exceeds line amount for "${item.description}"`);
    }

    const taxable = lineGross - discount;
    // Rounding rule: round each line item's tax to integer paise before summing
    const taxAmount = Math.round((taxable * item.gstRate) / 100);

    subtotal += lineGross;
    discountTotal += discount;
    taxTotal += taxAmount;

    return {
      description: item.description.trim(),
      quantity: item.quantity,
      rate: item.rate,
      discount,
      gstRate: item.gstRate,
      taxable,
      taxAmount,
    };
  });

  const taxableTotal = subtotal - discountTotal;
  const intra = isIntraState(businessState, clientState);

  const cgst = intra ? Math.floor(taxTotal / 2) : 0;
  const sgst = intra ? taxTotal - cgst : 0;
  const igst = intra ? 0 : taxTotal;
  const total = taxableTotal + cgst + sgst + igst;

  return {
    taxType: intra ? 'CGST_SGST' : 'IGST',
    items,
    subtotal,
    discountTotal,
    taxableTotal,
    cgst,
    sgst,
    igst,
    total,
  };
}
