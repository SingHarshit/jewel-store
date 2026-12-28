import { Router } from 'express';
import { ordersRateLimit } from '../../middlewares/rateLimit.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { customOrdersController } from './customOrders.controller.js';
import { createCustomOrderSchema } from './customOrders.schema.js';

export const customOrdersRoutes = Router();

// Public submission endpoint (rate-limited)
customOrdersRoutes.post('/', ordersRateLimit, validate(createCustomOrderSchema), customOrdersController.create);
