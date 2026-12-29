import { z } from 'zod';

const shippingAddressSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name is required').max(120).optional(),
    name: z.string().trim().min(2, 'Full name is required').max(120).optional(),
    email: z.string().trim().email('Valid email address is required').max(180).optional(),
    phone: z
      .string()
      .trim()
      .max(30)
      .refine((v) => v.replace(/\D/g, '').length >= 7, 'Please enter a valid contact phone number')
      .optional(),
    street: z.string().trim().min(3, 'Street address is required').max(250).optional(),
    line1: z.string().trim().min(3, 'Street address is required').max(250).optional(),
    line2: z.string().trim().max(250).optional(),
    city: z.string().trim().min(2, 'City is required').max(100),
    state: z.string().trim().min(2, 'State / Province is required').max(100),
    postalCode: z.string().trim().min(3, 'Postal code is required').max(20).optional(),
    postcode: z.string().trim().min(3, 'Postal code is required').max(20).optional(),
    country: z.string().trim().min(2, 'Country is required').max(80),
    latitude: z.coerce.number().min(-90).max(90).optional(),
    longitude: z.coerce.number().min(-180).max(180).optional(),
    mapAddress: z.string().trim().max(500).optional(),
    googleMapsUrl: z
      .string()
      .trim()
      .max(1000)
      .refine(
        (v) => v === '' || /^https?:\/\/.+/i.test(v),
        'Google Maps URL must start with http:// or https://'
      )
      .optional()
  })
  .superRefine((addr, ctx) => {
    if (!addr.fullName && !addr.name) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Full name is required', path: ['fullName'] });
    }
    if (!addr.street && !addr.line1) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Street address is required', path: ['street'] });
    }
    if (!addr.postalCode && !addr.postcode) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Postal code is required', path: ['postalCode'] });
    }
  });

const checkoutItemSchema = z.object({
  id: z.string().trim().max(200).optional(),
  productId: z.string().trim().min(1, 'Product ID is required').max(200),
  productName: z.string().trim().max(350).optional(),
  productSlug: z.string().trim().max(350).optional(),
  sku: z.string().trim().max(300).optional(),
  imageUrl: z.string().trim().max(4096).optional(),
  isConfigurable: z.boolean().optional(),
  isReturnable: z.boolean().optional(),
  priceUSD: z.coerce.number().min(0).optional(),
  totalPrice: z.coerce.number().min(0).optional(),
  quantity: z.coerce.number().int('Quantity must be a whole number').min(1).max(100).default(1),
  engraving: z.string().trim().max(250).optional(),
  selectedOptions: z.record(z.string(), z.any()).optional(),
  config: z.record(z.string(), z.any()).optional()
});

export const checkoutSchema = z.object({
  items: z.array(checkoutItemSchema).min(1, 'Cart cannot be empty for checkout').max(50),
  shippingAddress: shippingAddressSchema,
  currency: z.string().trim().min(3).max(5).optional().default('INR'),
  sizingKitVoucherCode: z.string().trim().max(64).optional(),
  orderNotes: z.string().trim().max(1000).optional(),
  paymentMethod: z.enum(['RAZORPAY', 'BNPL_INSTALLMENTS']).optional().default('RAZORPAY')
});

export const verifyPaymentSchema = z.object({
  orderId: z.string().trim().min(1, 'orderId is required'),
  razorpayOrderId: z.string().trim().min(1, 'razorpayOrderId is required'),
  razorpayPaymentId: z.string().trim().min(1, 'razorpayPaymentId is required'),
  razorpaySignature: z.string().trim().min(1, 'razorpaySignature is required'),
  method: z.string().trim().max(40).optional()
});

export const paymentFailedSchema = z.object({
  orderId: z.string().trim().min(1, 'orderId is required'),
  razorpayOrderId: z.string().trim().optional(),
  razorpayPaymentId: z.string().trim().optional(),
  errorCode: z.string().trim().max(100).optional(),
  errorDescription: z.string().trim().max(500).optional(),
  metadata: z.any().optional()
});

export const createReturnRequestSchema = z.object({
  items: z
    .array(
      z.object({
        itemIndex: z.coerce.number().int().min(0).optional(),
        itemId: z.string().trim().optional(),
        productId: z.string().trim().optional(),
        quantity: z.coerce.number().int().min(1).max(100).optional()
      })
    )
    .min(1, 'Please select at least one item to return')
    .max(50),
  reason: z.string().trim().min(3, 'Please select or enter a return reason').max(300),
  notes: z.string().trim().max(1500).optional()
});
