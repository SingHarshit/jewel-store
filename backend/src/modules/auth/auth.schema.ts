import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6).optional(),
  otpCode: z.string().optional()
});

export const registerSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  firstName: z.string().trim().max(80).optional(),
  lastName: z.string().trim().max(80).optional(),
  authorHandle: z.string().trim().min(2).max(30).optional()
});

export const magicLinkSchema = z.object({
  email: z.string().email()
});

export const verifyOtpSchema = z.object({
  email: z.string().email(),
  otpCode: z.string().min(4)
});

export const googleAuthSchema = z.object({
  credential: z.string().min(1)
});
