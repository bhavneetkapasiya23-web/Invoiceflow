import { formatDate, formatINR, rupeesToPaise } from '../utils/format';
import { mockDb, mockDelay } from './mockDb';

export interface AiInvoiceDraftResponse {
  draft: {
    clientName: string;
    items: Array<{
      description: string;
      quantity: number;
      rate: number; // paise
      gstRate: number;
    }>;
    dueInDays: number;
    notes: string;
  };
  matchedClientId: string | null;
  needsClientSelection: boolean;
  clientCandidates: Array<{
    id: string;
    name: string;
    email: string;
    state: string | null;
    confidence: number;
  }>;
}

/**
 * Parses natural-language billing prompts such as:
 * "Invoice Rahul for 5 hours of design at 1000 per hour"
 * "Bill Verma FinTech for 10 hours of architecture consulting at 3500 with 18% GST due in 10 days"
 */
export async function generateAiInvoiceDraftApi(prompt: string): Promise<AiInvoiceDraftResponse> {
  await mockDelay(750);

  const cleaned = prompt.trim();
  const lower = cleaned.toLowerCase();

  // Extract client name after "invoice" / "bill" / "for"
  const clientMatch = cleaned.match(/(?:invoice|bill)\s+([A-Za-z][A-Za-z0-9\s.&'-]{1,36}?)(?:\s+for\b|\s+on\b|,|$)/i);
  const rawClientName = clientMatch?.[1]?.trim() || 'Client';

  // Extract quantity & unit/description
  const qtyMatch = cleaned.match(/(\d+)\s*(?:hours?|hrs?|days?|units?|sessions?|pages?|items?)\s*(?:of\s+)?([A-Za-z0-9\s/&+-]{2,60}?)(?:\s+(?:at|@|for|with|due)\b|,|$)/i);
  const quantity = qtyMatch ? Math.max(1, Number.parseInt(qtyMatch[1], 10)) : 1;

  // Extract rate in rupees
  const rateMatch = cleaned.match(/(?:at|@|₹|rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)/i);
  const rateRupees = rateMatch
    ? Number.parseFloat(rateMatch[1].replace(/,/g, ''))
    : 2500;

  // Extract GST %
  const gstMatch = cleaned.match(/(\d{1,2})\s*%\s*(?:gst|tax)/i);
  const parsedGst = gstMatch ? Number.parseInt(gstMatch[1], 10) : 18;
  const gstRate = [0, 5, 12, 18, 28].includes(parsedGst) ? parsedGst : 18;

  // Extract due days
  const dueMatch = cleaned.match(/(?:due\s+in|net)\s*(\d+)\s*(?:days?)?/i);
  const dueInDays = dueMatch ? Math.max(0, Number.parseInt(dueMatch[1], 10)) : mockDb.user.defaultDueDays;

  // Extract clean description
  let description = 'Professional Consulting Services';
  if (qtyMatch?.[2]) {
    const rawDesc = qtyMatch[2].trim();
    description = rawDesc.charAt(0).toUpperCase() + rawDesc.slice(1);
    if (/hours?|hrs?/i.test(qtyMatch[0])) {
      description = `${description} (Hourly)`;
    }
  } else {
    const forMatch = cleaned.match(/\bfor\s+([A-Za-z0-9\s/&+-]{3,70}?)(?:\s+(?:at|@|₹|rs|with|due)\b|,|$)/i);
    if (forMatch?.[1]) {
      const rawDesc = forMatch[1].trim();
      description = rawDesc.charAt(0).toUpperCase() + rawDesc.slice(1);
    }
  }

  // Fuzzy match existing clients
  const scored = mockDb.clients
    .map((c) => {
      const cLower = c.name.toLowerCase();
      const qLower = rawClientName.toLowerCase();
      let score = 0;
      if (lower.includes(cLower) || cLower.includes(qLower)) {
        score = 0.92;
      } else {
        const tokens = qLower.split(/\s+/).filter((t) => t.length > 2);
        const hits = tokens.filter((t) => cLower.includes(t)).length;
        if (hits > 0) score = Math.min(0.85, 0.5 + hits * 0.25);
      }
      return {
        id: c.id,
        name: c.name,
        email: c.email,
        state: c.state,
        confidence: Number(score.toFixed(2)),
      };
    })
    .filter((entry) => entry.confidence > 0.3)
    .sort((a, b) => b.confidence - a.confidence);

  const matchedClientId = scored.length > 0 && scored[0].confidence >= 0.75 ? scored[0].id : null;

  return {
    draft: {
      clientName: rawClientName,
      items: [
        {
          description,
          quantity,
          rate: rupeesToPaise(Number.isFinite(rateRupees) ? rateRupees : 1000),
          gstRate,
        },
      ],
      dueInDays,
      notes: mockDb.user.defaultNotes ?? 'Thank you for your business!',
    },
    matchedClientId,
    needsClientSelection: matchedClientId === null,
    clientCandidates: scored.slice(0, 4),
  };
}

export async function generateAiReminderDraftApi(
  invoiceId: string,
  tone: 'friendly' | 'firm',
): Promise<{ invoiceId: string; invoiceNumber: string; tone: 'friendly' | 'firm'; emailText: string }> {
  await mockDelay(550);
  const inv = mockDb.invoices.find((i) => i.id === invoiceId);
  if (!inv) {
    throw new Error('Invoice not found');
  }

  const balance = Math.max(0, inv.total - inv.amountPaid);
  const businessName = mockDb.user.businessName || mockDb.user.name;
  const clientName = inv.client?.name || 'there';
  const payLink = `${window.location.origin}/pay/${inv.publicToken}`;

  const emailText =
    tone === 'friendly'
      ? [
          `Subject: Gentle reminder — Invoice ${inv.number} (${formatINR(balance)} due)`,
          '',
          `Hi ${clientName} team,`,
          '',
          `Hope you're doing well! This is a quick, friendly reminder that invoice ${inv.number} for ${formatINR(balance)} was due on ${formatDate(inv.dueDate)}.`,
          '',
          `You can review the GST tax invoice or complete payment directly online here:`,
          payLink,
          '',
          `If you've already initiated the transfer, please disregard this note and share the UTR at your convenience.`,
          '',
          `Warm regards,`,
          `${mockDb.user.name}`,
          businessName,
        ].join('\n')
      : [
          `Subject: Action required — Overdue Invoice ${inv.number} (${formatINR(balance)})`,
          '',
          `Hello ${clientName} Accounts Team,`,
          '',
          `Our records show that invoice ${inv.number} with an outstanding balance of ${formatINR(balance)} passed its due date on ${formatDate(inv.dueDate)}.`,
          '',
          `Kindly arrange settlement within the next 3 business days using the secure invoice link below:`,
          payLink,
          '',
          `Please reply with the payment confirmation or UTR number once remitted so we can update our GST ledger promptly.`,
          '',
          `Regards,`,
          `${mockDb.user.name}`,
          businessName,
        ].join('\n');

  return {
    invoiceId: inv.id,
    invoiceNumber: inv.number,
    tone,
    emailText,
  };
}
