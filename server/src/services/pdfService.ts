import PDFDocument from 'pdfkit';
import { Client, InvoiceItem, InvoiceStatus, User } from '@prisma/client';
import { formatInrFromPaise } from '../utils/format';

export interface PrintableInvoice {
  number: string;
  status: InvoiceStatus;
  issueDate: Date;
  dueDate: Date;
  subtotal: number;
  discountTotal: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
  amountPaid: number;
  notes: string | null;
  user: Pick<User, 'name' | 'businessName' | 'gstin' | 'address' | 'state' | 'email' | 'logoUrl'>;
  client: Pick<Client, 'name' | 'email' | 'gstin' | 'address' | 'state'>;
  items: Array<
    Pick<
      InvoiceItem,
      'description' | 'quantity' | 'rate' | 'discount' | 'gstRate' | 'taxable' | 'taxAmount'
    >
  >;
}

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(date));
}

function drawWatermark(doc: PDFKit.PDFDocument, text: string, color: string): void {
  doc.save();
  doc.rotate(-30, { origin: [300, 420] });
  doc
    .font('Helvetica-Bold')
    .fontSize(72)
    .fillColor(color)
    .opacity(0.14)
    .text(text, 120, 380, { align: 'center', width: 380 });
  doc.restore();
  doc.opacity(1);
}

/**
 * Generate a clean, GST-compliant PDF invoice using PDFKit and return it as a Buffer.
 */
export async function generateInvoicePdfBuffer(invoice: PrintableInvoice): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Watermark for PAID / VOID
    if (invoice.status === InvoiceStatus.PAID) {
      drawWatermark(doc, 'PAID', '#059669');
    } else if (invoice.status === InvoiceStatus.VOID) {
      drawWatermark(doc, 'VOID', '#dc2626');
    }

    // Header bar
    doc.font('Helvetica-Bold').fontSize(20).fillColor('#1e1b4b');
    doc.text(invoice.user.businessName || invoice.user.name, 48, 48);

    doc.font('Helvetica').fontSize(9.5).fillColor('#475569');
    let leftY = 74;
    if (invoice.user.address) {
      doc.text(invoice.user.address, 48, leftY, { width: 260 });
      leftY = doc.y + 2;
    }
    if (invoice.user.state) {
      doc.text(`State: ${invoice.user.state}`, 48, leftY);
      leftY = doc.y + 2;
    }
    if (invoice.user.gstin) {
      doc.text(`GSTIN: ${invoice.user.gstin}`, 48, leftY);
      leftY = doc.y + 2;
    }
    doc.text(invoice.user.email, 48, leftY);

    // Right side: TAX INVOICE label & metadata
    doc.font('Helvetica-Bold').fontSize(22).fillColor('#4f46e5');
    doc.text('TAX INVOICE', 330, 48, { align: 'right', width: 217 });

    doc.font('Helvetica-Bold').fontSize(11).fillColor('#0f172a');
    doc.text(invoice.number, 330, 78, { align: 'right', width: 217 });

    doc.font('Helvetica').fontSize(9.5).fillColor('#475569');
    doc.text(`Status: ${invoice.status}`, 330, 96, { align: 'right', width: 217 });
    doc.text(`Issue Date: ${formatDate(invoice.issueDate)}`, 330, 111, {
      align: 'right',
      width: 217,
    });
    doc.text(`Due Date: ${formatDate(invoice.dueDate)}`, 330, 126, {
      align: 'right',
      width: 217,
    });

    // Divider
    const afterHeaderY = Math.max(leftY + 20, 152);
    doc
      .moveTo(48, afterHeaderY)
      .lineTo(547, afterHeaderY)
      .strokeColor('#e2e8f0')
      .lineWidth(1)
      .stroke();

    // Bill To section
    const billToY = afterHeaderY + 14;
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#64748b').text('BILL TO', 48, billToY);
    doc.font('Helvetica-Bold').fontSize(11).fillColor('#0f172a').text(invoice.client.name, 48, billToY + 14);
    doc.font('Helvetica').fontSize(9.5).fillColor('#475569');
    let billY = doc.y + 2;
    if (invoice.client.address) {
      doc.text(invoice.client.address, 48, billY, { width: 260 });
      billY = doc.y + 2;
    }
    if (invoice.client.state) {
      doc.text(`State: ${invoice.client.state}`, 48, billY);
      billY = doc.y + 2;
    }
    if (invoice.client.gstin) {
      doc.text(`GSTIN: ${invoice.client.gstin}`, 48, billY);
      billY = doc.y + 2;
    }
    doc.text(invoice.client.email, 48, billY);

    // Items Table Header
    let y = Math.max(doc.y + 24, billToY + 95);
    doc.rect(48, y, 499, 24).fill('#f1f5f9');
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#334155');
    doc.text('DESCRIPTION', 56, y + 8, { width: 190 });
    doc.text('QTY', 250, y + 8, { width: 35, align: 'right' });
    doc.text('RATE', 290, y + 8, { width: 70, align: 'right' });
    doc.text('DISC.', 365, y + 8, { width: 55, align: 'right' });
    doc.text('GST', 425, y + 8, { width: 38, align: 'right' });
    doc.text('AMOUNT', 468, y + 8, { width: 71, align: 'right' });

    y += 28;
    doc.font('Helvetica').fontSize(9).fillColor('#0f172a');

    for (const item of invoice.items) {
      if (y > 680) {
        doc.addPage();
        y = 48;
      }
      const lineTotal = item.taxable + item.taxAmount;
      const startY = y;
      doc.text(item.description, 56, startY, { width: 190 });
      const rowBottom = Math.max(doc.y, startY + 14);

      doc.text(String(item.quantity), 250, startY, { width: 35, align: 'right' });
      doc.text(formatInrFromPaise(item.rate, false), 290, startY, { width: 70, align: 'right' });
      doc.text(formatInrFromPaise(item.discount, false), 365, startY, {
        width: 55,
        align: 'right',
      });
      doc.text(`${item.gstRate}%`, 425, startY, { width: 38, align: 'right' });
      doc.text(formatInrFromPaise(lineTotal, false), 468, startY, { width: 71, align: 'right' });

      y = rowBottom + 8;
      doc.moveTo(48, y).lineTo(547, y).strokeColor('#f1f5f9').lineWidth(0.75).stroke();
      y += 8;
    }

    // Totals block
    if (y > 620) {
      doc.addPage();
      y = 48;
    }
    y += 10;
    const labelX = 330;
    const valX = 445;
    const valW = 94;

    const addSummaryRow = (label: string, value: string, bold = false, color = '#334155') => {
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(bold ? 10.5 : 9.5).fillColor(color);
      doc.text(label, labelX, y, { width: 110, align: 'left' });
      doc.text(value, valX, y, { width: valW, align: 'right' });
      y += bold ? 18 : 15;
    };

    addSummaryRow('Subtotal', formatInrFromPaise(invoice.subtotal, false));
    if (invoice.discountTotal > 0) {
      addSummaryRow('Discount', `-${formatInrFromPaise(invoice.discountTotal, false)}`);
    }
    addSummaryRow('Taxable Value', formatInrFromPaise(invoice.subtotal - invoice.discountTotal, false));

    if (invoice.igst > 0) {
      addSummaryRow('IGST', formatInrFromPaise(invoice.igst, false));
    } else {
      addSummaryRow('CGST', formatInrFromPaise(invoice.cgst, false));
      addSummaryRow('SGST', formatInrFromPaise(invoice.sgst, false));
    }

    doc.moveTo(labelX, y).lineTo(547, y).strokeColor('#cbd5e1').lineWidth(1).stroke();
    y += 8;
    addSummaryRow('Grand Total', formatInrFromPaise(invoice.total, false), true, '#0f172a');
    addSummaryRow('Amount Paid', formatInrFromPaise(invoice.amountPaid, false), false, '#059669');
    const balanceDue = Math.max(0, invoice.total - invoice.amountPaid);
    addSummaryRow('Balance Due', formatInrFromPaise(balanceDue, false), true, '#4f46e5');

    // Notes
    if (invoice.notes) {
      y += 16;
      doc.font('Helvetica-Bold').fontSize(9).fillColor('#64748b').text('NOTES', 48, y);
      doc.font('Helvetica').fontSize(9).fillColor('#475569').text(invoice.notes, 48, y + 13, {
        width: 499,
      });
    }

    // Footer
    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor('#94a3b8')
      .text(
        'Generated by InvoiceFlow • Simplified GST calculation for billing reference.',
        48,
        770,
        { align: 'center', width: 499 },
      );

    doc.end();
  });
}
