import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth';
import { asyncHandler } from '../../utils/errors';
import {
  createClientSchema,
  listClientsQuerySchema,
  updateClientSchema,
} from './clients.schema';
import {
  createClient,
  deleteClient,
  getClientById,
  listClients,
  updateClient,
} from './clients.service';

export const clientsRouter = Router();

clientsRouter.use(requireAuth);

clientsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const query = listClientsQuerySchema.parse(req.query);
    const result = await listClients(req.user!.userId, query);
    res.json(result);
  }),
);

clientsRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const parsed = createClientSchema.parse(req.body);
    const client = await createClient(req.user!.userId, parsed);
    res.status(201).json({ client });
  }),
);

clientsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const client = await getClientById(req.user!.userId, String(req.params.id));
    res.json({ client });
  }),
);

clientsRouter.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const parsed = updateClientSchema.parse(req.body);
    const client = await updateClient(req.user!.userId, String(req.params.id), parsed);
    res.json({ client });
  }),
);

clientsRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const result = await deleteClient(req.user!.userId, String(req.params.id));
    res.json(result);
  }),
);
