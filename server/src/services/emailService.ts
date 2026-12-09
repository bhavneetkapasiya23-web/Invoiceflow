import nodemailer, { Transporter } from 'nodemailer';
import { env } from '../config/env';
import { formatInrFromPaise } from '../utils/format';

let cachedTransporter: Transporter | null = null;
let isEthereal = false;

async function getTransporter(): Promise<Transporter> {
  if (cachedTransporter) return cachedTransporter;

  if (env.smtpHost && env.smtpUser && env.smtpPass) {
    cachedTransporter = nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpPort === 465,
      auth: {
        user: env.smtpUser,
        pass: env.smtpPass,
      },
    });
    return cachedTransporter;
  }

  // Fallback to Ethereal test account in development
  if (env.nodeEnv === 'test') {
    cachedTransporter = nodemailer.createTransport({ jsonTransport: true });
    return cachedTransporter;
  }

  try {
    const testAccount = await nodemailer.createTestAccount();
    isEthereal = true;
    cachedTransporter = nodemailer.createTransport({
      host: testAccount.smtp.host,
      port: testAccount.smtp.port,
      secure: testAccount.smtp.secure,
      auth: {
        user: testAccount.user,
        pass: testAccount.pass,
      },
    });
  } catch {
    console.warn('[Email] SMTP/Ethereal unavailable — using local JSON mail transport');
    cachedTransporter = nodemailer.createTransport({ jsonTransport: true });
  }
  return cachedTransporter;
}

export interface SendInvoiceEmailParams {
  to: string;
  clientName: string;
  businessName: string;
  invoiceNumber: string;
  totalPaise: number;
  dueDate: Date;
  publicUrl: string;
  pdfBuffer: Buffer;
}

export async function sendInvoiceEmail(params: SendInvoiceEmailParams): Promise<{
  messageId: string;
  previewUrl?: string;
}> {
  const transporter = await getTransporter();
  const formattedTotal = formatInrFromPaise(params.totalPaise);
  const dueStr = params.dueDate.toISOString().slice(0, 10);

  const info = await transporter.sendMail({
    from: env.smtpFrom,
    to: params.to,
    subject: `Invoice ${params.invoiceNumber} from ${params.businessName} (${formattedTotal})`,
    text: [
      `Hello ${params.clientName},`,
      '',
      `Please find attached invoice ${params.invoiceNumber} from ${params.businessName}.`,
      `Amount Due: ${formattedTotal}`,
      `Due Date: ${dueStr}`,
      '',
      `View & pay online: ${params.publicUrl}`,
      '',
      'Thank you for your business!',
    ].join('\n'),
    html: `
      <div style="font-family: Inter, Arial, sans-serif; color: #0f172a; max-width: 560px; margin: 0 auto;">
        <h2 style="color: #4f46e5;">Invoice ${params.invoiceNumber}</h2>
        <p>Hello ${params.clientName},</p>
        <p>Please find attached your invoice from <strong>${params.businessName}</strong>.</p>
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin: 16px 0;">
          <p style="margin: 4px 0;"><strong>Amount Due:</strong> ${formattedTotal}</p>
          <p style="margin: 4px 0;"><strong>Due Date:</strong> ${dueStr}</p>
        </div>
        <p>
          <a href="${params.publicUrl}" style="display: inline-block; background: #4f46e5; color: #ffffff; text-decoration: none; padding: 10px 18px; border-radius: 6px; font-weight: 600;">
            View &amp; Pay Invoice
          </a>
        </p>
        <p style="color: #64748b; font-size: 12px; margin-top: 24px;">Sent via InvoiceFlow</p>
      </div>
    `,
    attachments: [
      {
        filename: `${params.invoiceNumber}.pdf`,
        content: params.pdfBuffer,
        contentType: 'application/pdf',
      },
    ],
  });

  const previewUrl = isEthereal ? nodemailer.getTestMessageUrl(info) || undefined : undefined;
  if (previewUrl) {
    console.log(`[Email] Ethereal preview URL: ${previewUrl}`);
  }

  return { messageId: info.messageId, previewUrl };
}

export interface SendOverdueReminderParams {
  to: string;
  clientName: string;
  businessName: string;
  invoiceNumber: string;
  balanceDuePaise: number;
  dueDate: Date;
  publicUrl: string;
}

export async function sendOverdueReminderEmail(params: SendOverdueReminderParams): Promise<{
  messageId: string;
  previewUrl?: string;
}> {
  const transporter = await getTransporter();
  const formattedBalance = formatInrFromPaise(params.balanceDuePaise);
  const dueStr = params.dueDate.toISOString().slice(0, 10);

  const info = await transporter.sendMail({
    from: env.smtpFrom,
    to: params.to,
    subject: `Payment Reminder: Invoice ${params.invoiceNumber} is overdue (${formattedBalance})`,
    text: [
      `Hello ${params.clientName},`,
      '',
      `This is a gentle reminder that invoice ${params.invoiceNumber} from ${params.businessName} (due ${dueStr}) has an outstanding balance of ${formattedBalance}.`,
      '',
      `You can view and pay the invoice online here: ${params.publicUrl}`,
      '',
      'Please ignore this message if you have already completed the payment.',
    ].join('\n'),
  });

  const previewUrl = isEthereal ? nodemailer.getTestMessageUrl(info) || undefined : undefined;
  if (previewUrl) {
    console.log(`[Email] Overdue reminder preview URL: ${previewUrl}`);
  }

  return { messageId: info.messageId, previewUrl };
}
