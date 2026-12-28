import { asyncHandler } from '../../utils/asyncHandler.js';
import { customOrdersService } from './customOrders.service.js';

export const customOrdersController = {
  create: asyncHandler(async (req, res) => {
    const created = await customOrdersService.createRequest(req.body);
    res.status(201).json(created);
  }),

  listAdmin: asyncHandler(async (_req, res) => {
    const list = await customOrdersService.listAll();
    res.status(200).json(list);
  }),

  updateAdmin: asyncHandler(async (req, res) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const updated = await customOrdersService.updateRequest(id, req.body);
    res.status(200).json(updated);
  }),

  deleteAdmin: asyncHandler(async (req, res) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const result = await customOrdersService.deleteRequest(id);
    res.status(200).json(result);
  })
};
