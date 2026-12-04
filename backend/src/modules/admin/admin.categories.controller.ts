import { asyncHandler } from '../../utils/asyncHandler.js';
import { adminService } from './admin.service.js';

export const adminCategoriesController = {
  getAll: asyncHandler(async (_req, res) => {
    const categories = await adminService.getAllCategories();
    res.status(200).json(categories);
  }),

  create: asyncHandler(async (req, res) => {
    const category = await adminService.createCategory(req.body);
    res.status(201).json(category);
  }),

  update: asyncHandler(async (req, res) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const category = await adminService.updateCategory(id, req.body);
    res.status(200).json(category);
  }),

  delete: asyncHandler(async (req, res) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const result = await adminService.deleteCategory(id);
    res.status(200).json(result);
  })
};
