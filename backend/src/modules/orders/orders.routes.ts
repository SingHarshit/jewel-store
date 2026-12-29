import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireRole } from '../../middlewares/rbac.middleware.js';
import { ordersRateLimit } from '../../middlewares/rateLimit.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { ordersController } from './orders.controller.js';
import {
  checkoutSchema,
  verifyPaymentSchema,
  paymentFailedSchema,
  createReturnRequestSchema
} from './orders.schema.js';

export const ordersRoutes = Router();

// Public Razorpay webhook endpoint (called by Razorpay servers; signature enforced in production)
ordersRoutes.post('/webhook', ordersController.webhook);

// Authenticated user & admin endpoints
ordersRoutes.use(authenticate);

ordersRoutes.get('/', ordersController.getAll);
ordersRoutes.post('/checkout', ordersRateLimit, validate(checkoutSchema), ordersController.checkout);
ordersRoutes.post('/verify-payment', ordersRateLimit, validate(verifyPaymentSchema), ordersController.verifyPayment);
ordersRoutes.post('/payment-failed', ordersRateLimit, validate(paymentFailedSchema), ordersController.paymentFailed);
ordersRoutes.get('/:id', ordersController.getById);
ordersRoutes.post('/:id/cancel', ordersController.cancel);
ordersRoutes.post('/:id/refund', requireRole('admin'), ordersController.refund);
ordersRoutes.post('/:id/approve-cad', ordersController.approveCad);
ordersRoutes.post('/:id/returns', ordersRateLimit, validate(createReturnRequestSchema), ordersController.requestReturn);
