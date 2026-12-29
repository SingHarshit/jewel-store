import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireRole } from '../../middlewares/rbac.middleware.js';
import { uploadsRateLimit } from '../../middlewares/rateLimit.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { adminCategoriesController } from './admin.categories.controller.js';
import { adminCmsController } from './admin.cms.controller.js';
import { adminOrdersController } from './admin.orders.controller.js';
import { adminPricingController } from './admin.pricing.controller.js';
import { adminProductsController } from './admin.products.controller.js';
import { adminUploadsController } from './admin.uploads.controller.js';
import { customOrdersController } from '../customOrders/customOrders.controller.js';
import { updateCustomOrderSchema } from '../customOrders/customOrders.schema.js';
import {
  createCategorySchema,
  updateCategorySchema,
  createProductSchema,
  updateProductSchema,
  updateOrderReturnOptionsSchema,
  updateReturnRequestSchema,
  sendReturnEmailSchema,
  sendOrderCustomEmailSchema
} from './admin.schema.js';

export const adminRoutes = Router();

// Protect entire admin tree with Bearer JWT + 'admin' role
adminRoutes.use(authenticate, requireRole('admin'));

// Categories CRUD
adminRoutes.get('/categories', adminCategoriesController.getAll);
adminRoutes.post('/categories', validate(createCategorySchema), adminCategoriesController.create);
adminRoutes.put('/categories/:id', validate(updateCategorySchema), adminCategoriesController.update);
adminRoutes.patch('/categories/:id', validate(updateCategorySchema), adminCategoriesController.update);
adminRoutes.delete('/categories/:id', adminCategoriesController.delete);

// Products CRUD
adminRoutes.get('/products', adminProductsController.getAll);
adminRoutes.post('/products', validate(createProductSchema), adminProductsController.create);
adminRoutes.put('/products/:id', validate(updateProductSchema), adminProductsController.update);
adminRoutes.patch('/products/:id', validate(updateProductSchema), adminProductsController.update);
adminRoutes.delete('/products/:id', adminProductsController.delete);

// Pricing Matrix
adminRoutes.get('/pricing', adminPricingController.get);
adminRoutes.put('/pricing', adminPricingController.update);
adminRoutes.patch('/pricing', adminPricingController.update);

// Order Pipeline & Stages
adminRoutes.get('/orders', adminOrdersController.getAll);
adminRoutes.patch('/orders/:id/stage', adminOrdersController.updateStage);
adminRoutes.patch(
  '/orders/:id/return-options',
  validate(updateOrderReturnOptionsSchema),
  adminOrdersController.updateReturnOptions
);
adminRoutes.post('/orders/:id/resend-email', adminOrdersController.resendEmail);
adminRoutes.post(
  '/orders/:id/send-email',
  validate(sendOrderCustomEmailSchema),
  adminOrdersController.sendCustomOrderEmail
);
adminRoutes.post('/orders/:id/resend-whatsapp', adminOrdersController.resendWhatsApp);
adminRoutes.delete('/orders/:id', adminOrdersController.delete);

// Returns Management & Update Emails
adminRoutes.get('/returns', adminOrdersController.getAllReturns);
adminRoutes.patch('/returns/:id', validate(updateReturnRequestSchema), adminOrdersController.updateReturn);
adminRoutes.post('/returns/:id/send-email', validate(sendReturnEmailSchema), adminOrdersController.sendReturnEmail);
adminRoutes.get('/email/status', adminOrdersController.emailStatus);
adminRoutes.post('/email/test', adminOrdersController.sendTestEmail);
adminRoutes.get('/whatsapp/status', adminOrdersController.whatsappStatus);
adminRoutes.post('/whatsapp/test', adminOrdersController.sendTestWhatsApp);
adminRoutes.post('/vault/issue', adminOrdersController.issueVaultCertificate);

// Custom Handmade Order Requests
adminRoutes.get('/custom-orders', customOrdersController.listAdmin);
adminRoutes.patch('/custom-orders/:id', validate(updateCustomOrderSchema), customOrdersController.updateAdmin);
adminRoutes.delete('/custom-orders/:id', customOrdersController.deleteAdmin);

// Storefront CMS
adminRoutes.get('/cms', adminCmsController.get);
adminRoutes.put('/cms', adminCmsController.update);
adminRoutes.patch('/cms', adminCmsController.update);

// Image Uploads (stored in PostgreSQL)
adminRoutes.post('/uploads', uploadsRateLimit, adminUploadsController.upload);
