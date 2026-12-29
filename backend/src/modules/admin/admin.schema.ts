import { z } from 'zod';

const ALLOWED_IMAGE_URL_PATTERN = /^(https?:\/\/.+|\/api\/v1\/uploads\/[a-zA-Z0-9._-]+|\/uploads\/[a-zA-Z0-9._-]+)$/i;

const imageUrlValueSchema = z
  .string()
  .trim()
  .max(4096, 'Image URL must be 4096 characters or fewer')
  .refine(
    (val) => ALLOWED_IMAGE_URL_PATTERN.test(val),
    'Image URL must be a valid http://, https://, or uploaded image path'
  );

const optionalImageUrlSchema = z
  .string()
  .trim()
  .max(4096, 'Image URL must be 4096 characters or fewer')
  .refine(
    (val) => val === '' || ALLOWED_IMAGE_URL_PATTERN.test(val),
    'Image URL must be a valid http://, https://, or uploaded image path'
  )
  .nullable()
  .optional();

const nullableIntSchema = z.preprocess(
  (val) => (val === '' || val === undefined ? undefined : val),
  z.coerce.number().int('Must be a whole number').min(0).nullable().optional()
);

export const productOptionSchema = z
  .object({
    id: z.string().trim().min(1, 'Option ID is required').max(80),
    name: z.string().trim().min(1, 'Option name is required').max(80),
    type: z.enum(['dropdown', 'pills', 'text']),
    choices: z
      .array(z.string().trim().min(1).max(160))
      .nullable()
      .optional()
      .transform((val) => val ?? []),
    required: z
      .boolean()
      .nullable()
      .optional()
      .transform((val) => Boolean(val)),
    placeholder: z
      .string()
      .trim()
      .max(160)
      .nullable()
      .optional()
      .transform((val) => val ?? '')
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

const categoryFieldsSchema = z.object({
  name: z.string().trim().min(1, 'Category name is required').max(80),
  slug: z.string().trim().max(100).optional(),
  code: z.string().trim().max(16).optional(),
  description: z.string().trim().max(1000).optional(),
  accentColor: z.string().trim().max(24).optional(),
  imageUrl: optionalImageUrlSchema,
  isJewelry: z.boolean().optional(),
  supportsConfigurator: z.boolean().optional(),
  displayOrder: z.coerce.number().int().min(0).optional(),
  isActive: z.boolean().optional()
});

export const createCategorySchema = categoryFieldsSchema.extend({
  accentColor: z.string().trim().max(24).optional().default('#C5A880'),
  isJewelry: z.boolean().optional().default(false),
  displayOrder: z.coerce.number().int().min(0).optional().default(0),
  isActive: z.boolean().optional().default(true)
});

export const updateCategorySchema = categoryFieldsSchema.partial();

const productFieldsSchema = z.object({
  name: z.string().trim().min(1, 'Product name is required').max(200),
  slug: z.string().trim().max(200).optional(),
  categoryId: z.string().trim().nullable().optional(),
  categorySlug: z.string().trim().optional(),
  category: z.string().trim().min(1, 'Category is required').optional(),
  style: z.string().trim().max(40).optional(),
  shortDescription: z.string().trim().max(2000).optional(),
  price: z.coerce.number().min(0).optional(),
  compareAtPrice: z.preprocess(
    (val) => (val === '' || val === undefined ? undefined : val),
    z.coerce.number().min(0).nullable().optional()
  ),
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
  sku: z.string().trim().max(120).nullable().optional(),
  stockQuantity: nullableIntSchema,
  specifications: z.record(z.string(), z.any()).nullable().optional(),
  customOptions: z.array(productOptionSchema).max(30).nullable().optional(),
  imagePlaceholderColor: z.string().trim().max(24).optional(),
  studioImageUrl: optionalImageUrlSchema,
  lifestyleImageUrl: optionalImageUrlSchema,
  galleryImages: z.array(imageUrlValueSchema).max(20).nullable().optional(),
  tags: z.array(z.string()).optional(),
  isActive: z.boolean().optional(),
  isBestseller: z.boolean().optional(),
  isReturnable: z.boolean().optional(),
  isNew: z.boolean().optional()
});

export const createProductSchema = productFieldsSchema.extend({
  shortDescription: z.string().trim().max(2000).optional().default('')
});

export const updateProductSchema = productFieldsSchema.partial();

export const updateOrderReturnOptionsSchema = z.object({
  items: z
    .array(
      z.object({
        itemIndex: z.coerce.number().int().min(0).optional(),
        itemId: z.string().trim().optional(),
        productId: z.string().trim().optional(),
        isReturnable: z.boolean()
      })
    )
    .min(1, 'At least one item update is required')
});

export const returnStatusEnum = z.enum([
  'REQUESTED',
  'CONFIRMED',
  'PICKUP_SCHEDULED',
  'PICKED_UP',
  'RECEIVED',
  'REFUNDED',
  'REJECTED'
]);

export const updateReturnRequestSchema = z.object({
  status: returnStatusEnum.optional(),
  adminNotes: z.string().trim().max(2000).nullable().optional(),
  sendEmail: z.boolean().optional().default(false),
  emailSubject: z.string().trim().max(200).optional(),
  emailMessage: z.string().trim().max(4000).optional()
});

export const sendReturnEmailSchema = z.object({
  status: returnStatusEnum.optional(),
  adminNotes: z.string().trim().max(2000).nullable().optional(),
  subject: z.string().trim().min(2, 'Email subject is required').max(200),
  message: z.string().trim().min(5, 'Email message is required').max(4000)
});

export const sendOrderCustomEmailSchema = z.object({
  subject: z.string().trim().min(2, 'Email subject is required').max(200),
  message: z.string().trim().min(5, 'Email message is required').max(4000)
});
