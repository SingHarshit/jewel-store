import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { authRateLimit } from '../../middlewares/rateLimit.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { authController } from './auth.controller.js';
import {
  loginSchema,
  registerSchema,
  magicLinkSchema,
  verifyOtpSchema,
  googleAuthSchema
} from './auth.schema.js';

export const authRoutes = Router();

authRoutes.get('/config', authController.config);
authRoutes.post('/register', authRateLimit, validate(registerSchema), authController.register);
authRoutes.post('/login', authRateLimit, validate(loginSchema), authController.login);
authRoutes.post('/magic-link', authRateLimit, validate(magicLinkSchema), authController.magicLink);
authRoutes.post('/magic-link/verify', authRateLimit, validate(verifyOtpSchema), authController.verifyOtp);
authRoutes.post('/oauth/google', authRateLimit, validate(googleAuthSchema), authController.google);
authRoutes.post('/demo/customer', authRateLimit, authController.demoCustomer);
authRoutes.post('/demo/admin', authRateLimit, authController.demoAdmin);
authRoutes.get('/me', authenticate, authController.me);
authRoutes.post('/logout', authController.logout);
