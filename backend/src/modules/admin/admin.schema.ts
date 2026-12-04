import { z } from 'zod';

export const createCategorySchema = z.object({
  name: z.string().trim().min(1, 'Category name is required').max(60),
  slug: z.string().trim().max(80).optional(),
  code: z.string().trim().max(12).optional(),
  description: z.string().trim().max(300).optional(),
  accentColor: z.string().trim().max(24).optional().default('#C5A880'),
  imageUrl: z.string().trim().max(500).optional().or(z.literal('')),
  isJewelry: z.boolean().optional().default(false),
  supportsConfigurator: z.boolean().optional(),
  displayOrder: z.coerce.number().int().min(0).optional().default(0),
  isActive: z.boolean().optional().default(true)
});

export const updateCategorySchema = createCategorySchema.partial();

export const createProductSchema = z.object({
  name: z.string().trim().min(1, 'Product name is required').max(140),
  slug: z.string().trim().max(160).optional(),
  categoryId: z.string().trim().optional(),
  categorySlug: z.string().trim().optional(),
  category: z.string().trim().min(1, 'Category is required').optional(),
  style: z.string().trim().max(20).optional(),
  shortDescription: z.string().trim().max(500).optional().default(''),
  price: z.coerce.number().min(0).optional(),
  baseCraftsmanshipFee: z.coerce.number().min(0).optional(),
  metalWeightGrams: z.coerce.number().min(0).optional(),
  availableMetals: z.array(z.string()).optional(),
  availableMetalColors: z.array(z.string()).optional(),
  availableStones: z.array(z.string()).optional(),
  availableCuts: z.array(z.string()).optional(),
  availableSettings: z.array(z.string()).optional(),
  availableCaratWeights: z.array(z.coerce.number()).optional(),
  defaultConfig: z.record(z.string(), z.any()).optional(),
  isConfigurable: z.boolean().optional(),
  sku: z.string().trim().max(80).optional().or(z.literal('')),
  stockQuantity: z.coerce.number().int().min(0).nullable().optional(),
  specifications: z.record(z.string(), z.any()).nullable().optional(),
  imagePlaceholderColor: z.string().trim().max(24).optional(),
  studioImageUrl: z.string().trim().max(500).optional().or(z.literal('')),
  lifestyleImageUrl: z.string().trim().max(500).optional().or(z.literal('')),
  tags: z.array(z.string()).optional(),
  isActive: z.boolean().optional(),
  isBestseller: z.boolean().optional(),
  isNew: z.boolean().optional()
});

export const updateProductSchema = createProductSchema.partial();
