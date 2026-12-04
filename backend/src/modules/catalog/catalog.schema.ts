import { z } from 'zod';

export const productFilterSchema = z.object({
  category: z.string().optional(),
  tag: z.string().optional(),
  search: z.string().optional(),
  metal: z.string().optional(),
  cut: z.string().optional(),
  setting: z.string().optional(),
  sort: z.enum(['featured', 'price-asc', 'price-desc', 'new']).optional(),
  limit: z.coerce.number().int().min(1).max(500).optional().default(200),
  offset: z.coerce.number().int().min(0).optional().default(0)
});
