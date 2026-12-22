import { z } from 'zod';

const ALLOWED_IMAGE_URL_PATTERN = /^(https?:\/\/.+|\/api\/v1\/uploads\/[a-zA-Z0-9._-]+)$/i;

const imageUrlValueSchema = z
  .string()
  .trim()
  .max(2048, 'Image URL must be 2048 characters or fewer')
  .refine(
    (val) => ALLOWED_IMAGE_URL_PATTERN.test(val),
    'Image URL must be a valid http://, https://, or uploaded image path'
  );

const optionalImageUrlSchema = z
  .string()
  .trim()
  .max(2048, 'Image URL must be 2048 characters or fewer')
  .refine(
    (val) => val === '' || ALLOWED_IMAGE_URL_PATTERN.test(val),
    'Image URL must be a valid http://, https://, or uploaded image path'
  )
  .nullable()
  .optional();

export const productOptionSchema = z
  .object({
    id: z.string().trim().min(1, 'Option ID is required').max(80),
    name: z.string().trim().min(1, 'Option name is required').max(80),
    type: z.enum(['dropdown', 'pills', 'text']),
    choices: z.array(z.string().trim().min(1).max(120)).optional().default([]),
    required: z.boolean().optional().default(false),
    placeholder: z.string().trim().max(160).optional().default('')
  })
  .superRefine((opt, ctx) => {
    if ((opt.type === 'dropdown' || opt.type === 'pills') && (!opt.choices || opt.choices.length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Option "${opt.name}" requires at least one choice`,
        path: ['choices']
      });
    }
  });

export const createCategorySchema = z.object({
  name: z.string().trim().min(1, 'Category name is required').max(60),
  slug: z.string().trim().max(80).optional(),
  code: z.string().trim().max(12).optional(),
  description: z.string().trim().max(300).optional(),
  accentColor: z.string().trim().max(24).optional().default('#C5A880'),
  imageUrl: optionalImageUrlSchema,
  isJewelry: z.boolean().optional().default(false),
  supportsConfigurator: z.boolean().optional(),
  displayOrder: z.coerce.number().int().min(0).optional().default(0),
  isActive: z.boolean().optional().default(true)
});

export const updateCategorySchema = createCategorySchema.partial();

export const createProductSchema = z.object({
  name: z.string().trim().min(1, 'Product name is required').max(140),
  slug: z.string().trim().max(160).optional(),
  categoryId: z.string().trim().nullable().optional(),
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
  sku: z.string().trim().max(80).nullable().optional(),
  stockQuantity: z.coerce.number().int().min(0).nullable().optional(),
  specifications: z.record(z.string(), z.any()).nullable().optional(),
  customOptions: z.array(productOptionSchema).max(30).nullable().optional(),
  imagePlaceholderColor: z.string().trim().max(24).optional(),
  studioImageUrl: optionalImageUrlSchema,
  lifestyleImageUrl: optionalImageUrlSchema,
  galleryImages: z.array(imageUrlValueSchema).max(20).nullable().optional(),
  tags: z.array(z.string()).optional(),
  isActive: z.boolean().optional(),
  isBestseller: z.boolean().optional(),
  isNew: z.boolean().optional()
});

export const updateProductSchema = createProductSchema.partial();
