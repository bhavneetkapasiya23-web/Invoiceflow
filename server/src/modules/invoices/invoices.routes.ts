import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth';
import { asyncHandler } from '../../utils/errors';
import {
  createInvoiceSchema,
  listInvoicesQuerySchema,
  recordPaymentSchema,
  updateInvoiceSchema,
} from './invoices.schema';
import {
  createInvoiceForUser,
  getInvoiceById,
  getInvoicePdf,
  listInvoices,
  recordManualPayment,
  sendInvoice,
  updateDraftInvoice,
  voidInvoice,
} from './invoices.service';

export const invoicesRouter = Router();

invoicesRouter.use(requireAuth);

invoicesRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const query = listInvoicesQuerySchema.parse(req.query);
    const result = await listInvoices(req.user!.userId, query);
    res.json(result);
  }),
);

invoicesRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const parsed = createInvoiceSchema.parse(req.body);
    const invoice = await createInvoiceForUser({
      userId: req.user!.userId,
      ...parsed,
    });
    res.status(201).json({ invoice });
  }),
);

invoicesRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const invoice = await getInvoiceById(req.user!.userId, String(req.params.id));
    res.json({ invoice });
  }),
);

invoicesRouter.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const parsed = updateInvoiceSchema.parse(req.body);
    const invoice = await updateDraftInvoice(req.user!.userId, String(req.params.id), parsed);
    res.json({ invoice });
  }),
);

invoicesRouter.post(
  '/:id/send',
  asyncHandler(async (req, res) => {
    const result = await sendInvoice(req.user!.userId, String(req.params.id));
    res.json(result);
  }),
);

invoicesRouter.post(
  '/:id/void',
  asyncHandler(async (req, res) => {
    const invoice = await voidInvoice(req.user!.userId, String(req.params.id));
    res.json({ invoice });
  }),
);

invoicesRouter.get(
  '/:id/pdf',
  asyncHandler(async (req, res) => {
    const { invoice, buffer } = await getInvoicePdf(req.user!.userId, String(req.params.id));
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${invoice.number}.pdf"`);
    res.send(buffer);
  }),
);

invoicesRouter.post(
  '/:id/record-payment',
  asyncHandler(async (req, res) => {
    const parsed = recordPaymentSchema.parse(req.body);
    const result = await recordManualPayment(req.user!.userId, String(req.params.id), parsed);
    res.status(201).json(result);
  }),
);
