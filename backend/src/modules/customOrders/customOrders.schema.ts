import { z } from 'zod';

export const createCustomOrderSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name').max(120),
  email: z.string().trim().email('Please enter a valid email address').max(180),
  phone: z.string().trim().max(30).optional().nullable(),
  category: z.string().trim().min(2, 'Please select a category').max(120),
  quantity: z.coerce.number().int().min(1).max(1000).default(1),
  budget: z.string().trim().min(1).max(80),
  timeline: z.string().trim().min(1).max(80),
  details: z.string().trim().min(5, 'Please share a few details about what you need').max(3000)
});

export const updateCustomOrderSchema = z.object({
  status: z.enum(['NEW', 'QUOTED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED']).optional(),
  quotedPrice: z.union([z.coerce.number().min(0), z.null()]).optional(),
  adminNotes: z.string().trim().max(2000).optional().nullable()
});
