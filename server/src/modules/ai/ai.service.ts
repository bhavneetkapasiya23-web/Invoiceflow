import { env } from '../../config/env';
import { prisma } from '../../config/prisma';
import { AppError } from '../../utils/errors';
import { formatInrFromPaise } from '../../utils/format';
import { aiInvoiceDraftResponseSchema } from './ai.schema';

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const AI_TIMEOUT_MS = 15000;

function scoreClientMatch(query: string, candidateName: string): number {
  const q = query.trim().toLowerCase();
  const c = candidateName.trim().toLowerCase();
  if (!q || !c) return 0;
  if (q === c) return 1.0;
  if (c.includes(q) || q.includes(c)) return 0.85;

  const qTokens = q.split(/\s+/).filter(Boolean);
  const cTokens = c.split(/\s+/).filter(Boolean);
  const overlap = qTokens.filter((t) => cTokens.some((ct) => ct.includes(t) || t.includes(ct)));
  if (overlap.length === 0) return 0;
  return overlap.length / Math.max(qTokens.length, cTokens.length);
}

async function callOpenRouter(messages: Array<{ role: string; content: string }>, jsonMode = false) {
  if (!env.openRouterApiKey) {
    throw new AppError(
      503,
      'AI assistant is not configured (missing OPENROUTER_API_KEY)',
      'AI_NOT_CONFIGURED',
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

  try {
    const response = await fetch(OPENROUTER_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.openRouterApiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': env.publicAppUrl,
        'X-Title': 'InvoiceFlow',
      },
      body: JSON.stringify({
        model: env.openRouterModel,
        messages,
        temperature: 0.2,
        ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new AppError(
        502,
        `AI provider returned status ${response.status}`,
        'AI_PROVIDER_ERROR',
      );
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) {
      throw new AppError(502, 'AI provider returned an empty response', 'AI_EMPTY_RESPONSE');
    }
    return content;
  } catch (err) {
    if ((err as Error).name === 'AbortError') {
      throw new AppError(504, 'AI request timed out. Please try again.', 'AI_TIMEOUT');
    }
    if (err instanceof AppError) throw err;
    throw new AppError(502, 'Failed to reach AI provider', 'AI_PROVIDER_ERROR');
  } finally {
    clearTimeout(timer);
  }
}

export async function generateInvoiceDraftFromPrompt(userId: string, prompt: string) {
  const rawContent = await callOpenRouter(
    [
      {
        role: 'system',
        content: [
          'You extract structured Indian GST invoice drafts from natural language.',
          'Return ONLY valid JSON matching this schema:',
          '{ "clientName": string, "items": [{ "description": string, "quantity": integer >= 1, "rate": integer_in_paise, "gstRate": integer (0|5|12|18|28) }], "dueInDays": integer >= 0, "notes": string }',
          'IMPORTANT: Convert rupee amounts to integer paise (e.g. Rs 1000 => 100000). Default gstRate to 18 and dueInDays to 15 if not stated.',
        ].join('\n'),
      },
      { role: 'user', content: prompt },
    ],
    true,
  );

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawContent);
  } catch {
    throw new AppError(502, 'AI returned invalid JSON for invoice draft', 'AI_INVALID_JSON');
  }

  const validated = aiInvoiceDraftResponseSchema.safeParse(parsedJson);
  if (!validated.success) {
    throw new AppError(
      502,
      'AI output did not match invoice draft schema',
      'AI_SCHEMA_MISMATCH',
      validated.error.errors,
    );
  }

  const draft = validated.data;
  const userClients = await prisma.client.findMany({
    where: { userId },
    select: { id: true, name: true, email: true, state: true },
  });

  const scored = userClients
    .map((c) => ({ client: c, score: scoreClientMatch(draft.clientName, c.name) }))
    .filter((entry) => entry.score > 0.25)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  const matchedClientId =
    scored.length > 0 && scored[0].score >= 0.8 ? scored[0].client.id : null;

  return {
    draft,
    matchedClientId,
    needsClientSelection: matchedClientId === null,
    clientCandidates: scored.map((s) => ({
      ...s.client,
      confidence: Number(s.score.toFixed(2)),
    })),
  };
}

export async function generateReminderDraft(
  userId: string,
  invoiceId: string,
  tone: 'friendly' | 'firm',
) {
  const invoice = await prisma.invoice.findFirst({
    where: { id: invoiceId, userId },
    include: {
      client: true,
      user: { select: { name: true, businessName: true } },
    },
  });

  if (!invoice) {
    throw new AppError(404, 'Invoice not found', 'INVOICE_NOT_FOUND');
  }

  const balanceDue = Math.max(0, invoice.total - invoice.amountPaid);
  const businessName = invoice.user.businessName || invoice.user.name;
  const publicUrl = `${env.publicAppUrl.replace(/\/$/, '')}/pay/${invoice.publicToken}`;

  const emailText = await callOpenRouter([
    {
      role: 'system',
      content: `Write a concise payment reminder email in a ${tone} tone. Include subject line and body. Do not invent facts.`,
    },
    {
      role: 'user',
      content: [
        `Business: ${businessName}`,
        `Client: ${invoice.client.name}`,
        `Invoice Number: ${invoice.number}`,
        `Balance Due: ${formatInrFromPaise(balanceDue)}`,
        `Due Date: ${invoice.dueDate.toISOString().slice(0, 10)}`,
        `Payment Link: ${publicUrl}`,
      ].join('\n'),
    },
  ]);

  return {
    invoiceId: invoice.id,
    invoiceNumber: invoice.number,
    tone,
    emailText: emailText.trim(),
  };
}
