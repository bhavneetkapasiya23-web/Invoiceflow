export const INDIAN_STATES = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu and Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
] as const;

export const GST_RATES = [0, 5, 12, 18, 28] as const;

/** Standard 15-character Indian GSTIN format */
export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export function formatINR(paise: number): string {
  const negative = paise < 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(paise) / 100);
  return `${negative ? '-' : ''}₹${formatted}`;
}

export function formatINRCompact(paise: number): string {
  const rupees = paise / 100;
  if (Math.abs(rupees) >= 1_00_00_000) {
    return `₹${(rupees / 1_00_00_000).toFixed(2)} Cr`;
  }
  if (Math.abs(rupees) >= 1_00_000) {
    return `₹${(rupees / 1_00_000).toFixed(2)} L`;
  }
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(rupees);
}

export function formatDate(iso: string | Date): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso));
}

export function toDateInputValue(iso?: string | Date | null): string {
  if (!iso) return new Date().toISOString().slice(0, 10);
  return new Date(iso).toISOString().slice(0, 10);
}

export function rupeesToPaise(rupees: number): number {
  return Math.round((Number.isFinite(rupees) ? rupees : 0) * 100);
}

export function paiseToRupees(paise: number): number {
  return Number((paise / 100).toFixed(2));
}

export function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function previewGst(
  businessState: string | null | undefined,
  clientState: string | null | undefined,
  items: Array<{
    quantity: number;
    ratePaise: number;
    discountPaise: number;
    gstRate: number;
  }>,
) {
  let subtotal = 0;
  let discountTotal = 0;
  let taxTotal = 0;

  const computedItems = items.map((item) => {
    const qty = Math.max(0, Math.floor(item.quantity || 0));
    const rate = Math.max(0, Math.round(item.ratePaise || 0));
    const discount = Math.max(0, Math.round(item.discountPaise || 0));
    const gross = qty * rate;
    const taxable = Math.max(0, gross - discount);
    const taxAmount = Math.round((taxable * (item.gstRate || 0)) / 100);
    subtotal += gross;
    discountTotal += discount;
    taxTotal += taxAmount;
    return { taxable, taxAmount };
  });

  const b = (businessState ?? '').trim().toLowerCase();
  const c = (clientState ?? '').trim().toLowerCase();
  const intra = b.length > 0 && c.length > 0 && b === c;

  const cgst = intra ? Math.floor(taxTotal / 2) : 0;
  const sgst = intra ? taxTotal - cgst : 0;
  const igst = intra ? 0 : taxTotal;
  const taxableTotal = Math.max(0, subtotal - discountTotal);
  const total = taxableTotal + cgst + sgst + igst;

  return {
    taxType: intra ? ('CGST_SGST' as const) : ('IGST' as const),
    isIntraState: intra,
    subtotal,
    discountTotal,
    taxableTotal,
    cgst,
    sgst,
    igst,
    total,
    computedItems,
  };
}
