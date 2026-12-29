import { OrderStage, OrderStatus, Prisma, ReturnStatus } from '@prisma/client';
import { pricingCache } from '../../config/cache.js';
import { prisma } from '../../config/db.js';
import { ApiError } from '../../utils/ApiError.js';
import {
  generateCategoryCode,
  normalizeCustomOptions,
  normalizeGalleryImages,
  serializeCategory,
  serializeProduct,
  slugify
} from '../catalog/category.utils.js';
import { build8StageTimeline } from '../orders/orders.service.js';
import {
  getEmailServiceStatus,
  sendCustomerOrderUpdateEmail,
  sendOrderConfirmationEmail,
  sendReturnUpdateEmail,
  sendTestEmail
} from '../../utils/emailService.js';
import {
  getWhatsAppServiceStatus,
  sendOrderWhatsAppConfirmation,
  sendTestWhatsApp
} from '../../utils/whatsappService.js';

function serializeAdminOrder(order: any) {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    userId: order.userId,
    user: order.user
      ? {
          id: order.user.id,
          email: order.user.email,
          firstName: order.user.firstName ?? null,
          lastName: order.user.lastName ?? null,
          authorHandle: order.user.authorHandle ?? null,
          membershipTier: order.user.membershipTier ?? 'Private Client',
          createdAt: order.user.createdAt?.toISOString?.() ?? null
        }
      : null,
    items: Array.isArray(order.items) ? order.items : [],
    totalUSD: Number(order.totalAmount ?? 0),
    totalAmount: Number(order.totalAmount ?? 0),
    currency: order.currency || 'INR',
    orderStatus: order.orderStatus,
    paymentStatus: order.paymentStatus,
    paymentMethod: order.paymentMethod,
    razorpayOrderId: order.razorpayOrderId ?? null,
    razorpayPaymentId: order.razorpayPaymentId ?? null,
    shippingAddress: order.shippingAddress ?? {},
    orderNotes: order.orderNotes ?? null,
    cancellationReason: order.cancellationReason ?? null,
    cancelledAt: order.cancelledAt?.toISOString?.() ?? null,
    refundId: order.refundId ?? null,
    trackingNumber: order.trackingNumber ?? null,
    currentStage: String(order.currentStage || 'SPECS_LOCKED').toLowerCase(),
    stages: Array.isArray(order.stages) ? order.stages : [],
    placedAt: order.createdAt?.toISOString?.() ?? new Date().toISOString(),
    createdAt: order.createdAt?.toISOString?.() ?? new Date().toISOString(),
    updatedAt: order.updatedAt?.toISOString?.() ?? new Date().toISOString(),
    transactions: Array.isArray(order.transactions)
      ? order.transactions.map((t: any) => ({
          ...t,
          amount: Number(t.amount ?? 0),
          createdAt: t.createdAt?.toISOString?.() ?? null,
          updatedAt: t.updatedAt?.toISOString?.() ?? null
        }))
      : [],
    returnRequests: Array.isArray(order.returnRequests)
      ? order.returnRequests.map(serializeAdminReturnRequest)
      : []
  };
}

function serializeAdminReturnRequest(r: any) {
  return {
    id: r.id,
    returnNumber: r.returnNumber,
    orderId: r.orderId,
    orderNumber: r.order?.orderNumber ?? null,
    currency: r.order?.currency ?? 'INR',
    shippingAddress: r.order?.shippingAddress ?? null,
    userId: r.userId,
    user: r.user
      ? {
          id: r.user.id,
          email: r.user.email,
          firstName: r.user.firstName ?? null,
          lastName: r.user.lastName ?? null
        }
      : null,
    items: Array.isArray(r.items) ? r.items : [],
    reason: r.reason,
    notes: r.notes ?? null,
    status: r.status,
    adminNotes: r.adminNotes ?? null,
    emailLogs: Array.isArray(r.emailLogs) ? r.emailLogs : [],
    createdAt: r.createdAt?.toISOString?.() ?? new Date().toISOString(),
    updatedAt: r.updatedAt?.toISOString?.() ?? new Date().toISOString()
  };
}

const RESERVED_CATEGORY_SLUGS = new Set(['all', 'new', 'bestsellers']);

async function resolveUniqueCategoryCode(requestedCode: string, excludeId?: string): Promise<string> {
  const base = requestedCode.replace(/[^A-Z0-9]/g, '').toUpperCase().slice(0, 8) || 'CAT';
  let candidate = base;
  let suffix = 1;

  while (true) {
    const existing = await prisma.category.findFirst({
      where: {
        code: { equals: candidate, mode: 'insensitive' },
        ...(excludeId ? { id: { not: excludeId } } : {})
      }
    });
    if (!existing) return candidate;
    candidate = `${base.slice(0, 6)}${suffix}`;
    suffix += 1;
  }
}

async function resolveCategoryForProduct(data: {
  categoryId?: string;
  categorySlug?: string;
  category?: string;
}) {
  if (data.categoryId) {
    const byId = await prisma.category.findUnique({ where: { id: data.categoryId } });
    if (!byId) throw new ApiError(404, 'Selected category not found');
    return byId;
  }

  const lookup = (data.categorySlug || data.category || '').trim();
  if (!lookup) {
    throw new ApiError(400, 'Product category is required');
  }

  const matched = await prisma.category.findFirst({
    where: {
      OR: [
        { slug: { equals: lookup, mode: 'insensitive' } },
        { code: { equals: lookup, mode: 'insensitive' } },
        { name: { equals: lookup, mode: 'insensitive' } },
        { id: lookup }
      ]
    }
  });

  return matched;
}

export const adminService = {
  // ── Categories CRUD ────────────────────────────────────────
  async getAllCategories() {
    const categories = await prisma.category.findMany({
      orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
      include: {
        _count: { select: { products: true } }
      }
    });
    return categories.map(serializeCategory);
  },

  async createCategory(data: {
    name: string;
    slug?: string;
    code?: string;
    description?: string;
    accentColor?: string;
    imageUrl?: string;
    isJewelry?: boolean;
    supportsConfigurator?: boolean;
    displayOrder?: number;
    isActive?: boolean;
  }) {
    const name = data.name.trim();
    const slug = slugify(data.slug || name);
    if (!slug) {
      throw new ApiError(400, 'Category slug could not be derived from name');
    }
    if (RESERVED_CATEGORY_SLUGS.has(slug)) {
      throw new ApiError(400, `Category slug '${slug}' is reserved`);
    }

    const existingDuplicate = await prisma.category.findFirst({
      where: {
        OR: [
          { name: { equals: name, mode: 'insensitive' } },
          { slug: { equals: slug, mode: 'insensitive' } }
        ]
      }
    });
    if (existingDuplicate) {
      if (existingDuplicate.name.toLowerCase() === name.toLowerCase()) {
        throw new ApiError(409, `A category named '${name}' already exists`);
      }
      throw new ApiError(409, `A category with slug '${slug}' already exists`);
    }

    let code: string;
    if (data.code?.trim()) {
      const normalizedCode = data.code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (!normalizedCode) {
        throw new ApiError(400, 'Category code must contain alphanumeric characters');
      }
      const existingCode = await prisma.category.findFirst({
        where: { code: { equals: normalizedCode, mode: 'insensitive' } }
      });
      if (existingCode) {
        throw new ApiError(409, `A category with code '${normalizedCode}' already exists`);
      }
      code = normalizedCode;
    } else {
      code = await resolveUniqueCategoryCode(generateCategoryCode(name, slug));
    }

    const isJewelry = data.isJewelry ?? false;
    const supportsConfigurator = data.supportsConfigurator ?? isJewelry;

    const created = await prisma.category.create({
      data: {
        name,
        slug,
        code,
        description: data.description?.trim() || '',
        accentColor: data.accentColor || '#C5A880',
        imageUrl: data.imageUrl?.trim() || null,
        isJewelry,
        supportsConfigurator,
        displayOrder: data.displayOrder ?? 0,
        isActive: data.isActive ?? true
      },
      include: { _count: { select: { products: true } } }
    });

    return serializeCategory(created);
  },

  async updateCategory(
    id: string,
    data: {
      name?: string;
      slug?: string;
      code?: string;
      description?: string;
      accentColor?: string;
      imageUrl?: string;
      isJewelry?: boolean;
      supportsConfigurator?: boolean;
      displayOrder?: number;
      isActive?: boolean;
    }
  ) {
    const existing = await prisma.category.findFirst({
      where: { OR: [{ id }, { slug: id }] }
    });
    if (!existing) throw new ApiError(404, 'Category not found');

    const nextName = data.name !== undefined ? data.name.trim() : existing.name;
    const nextSlug = data.slug !== undefined ? slugify(data.slug) : existing.slug;
    if (!nextSlug) throw new ApiError(400, 'Category slug cannot be empty');
    if (RESERVED_CATEGORY_SLUGS.has(nextSlug)) {
      throw new ApiError(400, `Category slug '${nextSlug}' is reserved`);
    }

    const conflict = await prisma.category.findFirst({
      where: {
        id: { not: existing.id },
        OR: [
          { name: { equals: nextName, mode: 'insensitive' } },
          { slug: { equals: nextSlug, mode: 'insensitive' } }
        ]
      }
    });
    if (conflict) {
      if (conflict.name.toLowerCase() === nextName.toLowerCase()) {
        throw new ApiError(409, `A category named '${nextName}' already exists`);
      }
      throw new ApiError(409, `A category with slug '${nextSlug}' already exists`);
    }

    let nextCode = existing.code;
    if (data.code !== undefined && data.code.trim()) {
      const normalized = data.code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (!normalized) throw new ApiError(400, 'Category code must be alphanumeric');
      const codeConflict = await prisma.category.findFirst({
        where: {
          id: { not: existing.id },
          code: { equals: normalized, mode: 'insensitive' }
        }
      });
      if (codeConflict) {
        throw new ApiError(409, `A category with code '${normalized}' already exists`);
      }
      nextCode = normalized;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const cat = await tx.category.update({
        where: { id: existing.id },
        data: {
          name: nextName,
          slug: nextSlug,
          code: nextCode,
          ...(data.description !== undefined ? { description: data.description.trim() } : {}),
          ...(data.accentColor !== undefined ? { accentColor: data.accentColor } : {}),
          ...(data.imageUrl !== undefined ? { imageUrl: data.imageUrl.trim() || null } : {}),
          ...(data.isJewelry !== undefined ? { isJewelry: data.isJewelry } : {}),
          ...(data.supportsConfigurator !== undefined
            ? { supportsConfigurator: data.supportsConfigurator }
            : {}),
          ...(data.displayOrder !== undefined ? { displayOrder: data.displayOrder } : {}),
          ...(data.isActive !== undefined ? { isActive: data.isActive } : {})
        },
        include: { _count: { select: { products: true } } }
      });

      if (nextCode !== existing.code) {
        await tx.baseProduct.updateMany({
          where: { categoryId: existing.id },
          data: { category: nextCode }
        });
      }

      return cat;
    });

    return serializeCategory(updated);
  },

  async deleteCategory(id: string) {
    const existing = await prisma.category.findFirst({
      where: { OR: [{ id }, { slug: id }] },
      include: { _count: { select: { products: true } } }
    });
    if (!existing) throw new ApiError(404, 'Category not found');

    if (existing._count.products > 0) {
      throw new ApiError(
        409,
        `Cannot delete '${existing.name}' because ${existing._count.products} product(s) belong to it. Reassign or delete those products first, or mark the category inactive.`
      );
    }

    await prisma.category.delete({ where: { id: existing.id } });
    return { success: true, message: `Category '${existing.name}' deleted` };
  },

  // ── Products CRUD ──────────────────────────────────────────
  async getAllProducts() {
    const products = await prisma.baseProduct.findMany({
      include: { categoryRef: true },
      orderBy: { createdAt: 'desc' }
    });
    return products.map(serializeProduct);
  },

  async createProduct(data: any) {
    const slug = slugify(data.slug || data.name);
    if (!slug) {
      throw new ApiError(400, 'Product slug is required');
    }
    const existing = await prisma.baseProduct.findUnique({ where: { slug } });
    if (existing) {
      throw new ApiError(409, `Product with slug '${slug}' already exists`);
    }

    const matchedCategory = await resolveCategoryForProduct(data);
    const categoryCode = matchedCategory
      ? matchedCategory.code
      : (data.category || 'STD').toUpperCase();
    const isConfigurable =
      data.isConfigurable !== undefined
        ? Boolean(data.isConfigurable)
        : matchedCategory
          ? matchedCategory.supportsConfigurator
          : true;

    const effectivePrice =
      data.price !== undefined
        ? Number(data.price)
        : Number(data.baseCraftsmanshipFee ?? 0);

    const galleryImages = normalizeGalleryImages(
      data.galleryImages,
      data.studioImageUrl,
      data.lifestyleImageUrl
    );
    const studioImageUrl =
      data.studioImageUrl !== undefined
        ? data.studioImageUrl?.trim() || (galleryImages[0] ?? null)
        : galleryImages[0] ?? null;
    const lifestyleImageUrl =
      data.lifestyleImageUrl !== undefined
        ? data.lifestyleImageUrl?.trim() || (galleryImages[1] ?? null)
        : galleryImages[1] ?? null;

    const created = await prisma.baseProduct.create({
      data: {
        slug,
        name: data.name,
        category: categoryCode,
        categoryId: matchedCategory?.id ?? null,
        style: data.style || (isConfigurable ? 'SL' : 'STD'),
        shortDescription: data.shortDescription ?? '',
        price: effectivePrice,
        compareAtPrice:
          data.compareAtPrice !== undefined && data.compareAtPrice !== null && data.compareAtPrice !== ''
            ? Number(data.compareAtPrice)
            : null,
        baseCraftsmanshipFee:
          data.baseCraftsmanshipFee !== undefined
            ? Number(data.baseCraftsmanshipFee)
            : effectivePrice,
        metalWeightGrams:
          data.metalWeightGrams !== undefined
            ? Number(data.metalWeightGrams)
            : 0,
        availableMetals:
          data.availableMetals ??
          (isConfigurable ? ['9K', '14K', '18K', 'PT950'] : []),
        availableMetalColors:
          data.availableMetalColors ??
          (isConfigurable ? ['YG', 'WG', 'RG'] : []),
        availableStones:
          data.availableStones ??
          (isConfigurable ? ['WLD', 'SAP', 'EMR', 'RBY'] : []),
        availableCuts:
          data.availableCuts ??
          (isConfigurable ? ['RND', 'OV', 'EMC'] : []),
        availableSettings:
          data.availableSettings ??
          (isConfigurable ? ['CLW', 'BEZ'] : []),
        availableCaratWeights:
          data.availableCaratWeights ??
          (isConfigurable ? [0.5, 1.0, 1.5, 2.0] : []),
        defaultConfig:
          data.defaultConfig ??
          (isConfigurable
            ? {
                category: categoryCode,
                style: data.style || 'SL',
                setting: data.availableSettings?.[0] ?? 'CLW',
                cut: data.availableCuts?.[0] ?? 'RND',
                caratWeight: data.availableCaratWeights?.[0] ?? 1.0,
                metalPurity: data.availableMetals?.[0] ?? '18K',
                metalColor: data.availableMetalColors?.[0] ?? 'YG',
                stone: data.availableStones?.[0] ?? 'WLD',
                orientation: 'NS',
                stoneCount: 1,
                quantity: 1
              }
            : {
                category: categoryCode,
                style: data.style || 'STD',
                quantity: 1
              }),
        isConfigurable,
        sku: data.sku?.trim() || null,
        stockQuantity:
          data.stockQuantity !== undefined && data.stockQuantity !== null
            ? Number(data.stockQuantity)
            : null,
        specifications: data.specifications ?? undefined,
        customOptions: (data.customOptions !== undefined
          ? normalizeCustomOptions(data.customOptions)
          : []) as unknown as Prisma.InputJsonValue,
        imagePlaceholderColor: data.imagePlaceholderColor ?? '#C5A880',
        studioImageUrl,
        lifestyleImageUrl,
        galleryImages,
        tags: data.tags ?? [],
        isActive: data.isActive !== undefined ? data.isActive : true,
        isBestseller: data.isBestseller ?? false,
        isReturnable: Boolean(data.isReturnable ?? false),
        isNew: data.isNew ?? false
      },
      include: { categoryRef: true }
    });

    return serializeProduct(created);
  },

  async updateProduct(id: string, data: any) {
    const product = await prisma.baseProduct.findFirst({
      where: { OR: [{ id }, { slug: id }] }
    });
    if (!product) throw new ApiError(404, 'Product not found');

    let nextSlug = product.slug;
    if (data.slug !== undefined && data.slug.trim()) {
      nextSlug = slugify(data.slug);
      if (nextSlug !== product.slug) {
        const slugConflict = await prisma.baseProduct.findFirst({
          where: { slug: nextSlug, id: { not: product.id } }
        });
        if (slugConflict) {
          throw new ApiError(409, `Product with slug '${nextSlug}' already exists`);
        }
      }
    }

    let nextCategoryCode = product.category;
    let nextCategoryId = product.categoryId;
    if (data.categoryId || data.categorySlug || data.category) {
      const matched = await resolveCategoryForProduct(data);
      if (matched) {
        nextCategoryCode = matched.code;
        nextCategoryId = matched.id;
      } else if (data.category) {
        nextCategoryCode = data.category.toUpperCase();
        nextCategoryId = null;
      }
    }

    const nextGalleryImages =
      data.galleryImages !== undefined
        ? normalizeGalleryImages(data.galleryImages)
        : undefined;

    const updated = await prisma.baseProduct.update({
      where: { id: product.id },
      data: {
        slug: nextSlug,
        category: nextCategoryCode,
        categoryId: nextCategoryId,
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.style !== undefined ? { style: data.style } : {}),
        ...(data.shortDescription !== undefined ? { shortDescription: data.shortDescription } : {}),
        ...(data.price !== undefined ? { price: Number(data.price) } : {}),
        ...(data.compareAtPrice !== undefined
          ? {
              compareAtPrice:
                data.compareAtPrice === null || data.compareAtPrice === ''
                  ? null
                  : Number(data.compareAtPrice)
            }
          : {}),
        ...(data.baseCraftsmanshipFee !== undefined
          ? { baseCraftsmanshipFee: Number(data.baseCraftsmanshipFee) }
          : data.price !== undefined && !product.isConfigurable
            ? { baseCraftsmanshipFee: Number(data.price) }
            : {}),
        ...(data.metalWeightGrams !== undefined ? { metalWeightGrams: Number(data.metalWeightGrams) } : {}),
        ...(data.availableMetals !== undefined ? { availableMetals: data.availableMetals } : {}),
        ...(data.availableMetalColors !== undefined ? { availableMetalColors: data.availableMetalColors } : {}),
        ...(data.availableStones !== undefined ? { availableStones: data.availableStones } : {}),
        ...(data.availableCuts !== undefined ? { availableCuts: data.availableCuts } : {}),
        ...(data.availableSettings !== undefined ? { availableSettings: data.availableSettings } : {}),
        ...(data.availableCaratWeights !== undefined ? { availableCaratWeights: data.availableCaratWeights } : {}),
        ...(data.defaultConfig !== undefined ? { defaultConfig: data.defaultConfig } : {}),
        ...(data.isConfigurable !== undefined ? { isConfigurable: Boolean(data.isConfigurable) } : {}),
        ...(data.sku !== undefined ? { sku: data.sku?.trim() || null } : {}),
        ...(data.stockQuantity !== undefined ? { stockQuantity: data.stockQuantity } : {}),
        ...(data.specifications !== undefined ? { specifications: data.specifications } : {}),
        ...(data.customOptions !== undefined
          ? { customOptions: normalizeCustomOptions(data.customOptions) as unknown as Prisma.InputJsonValue }
          : {}),
        ...(data.imagePlaceholderColor !== undefined ? { imagePlaceholderColor: data.imagePlaceholderColor } : {}),
        ...(nextGalleryImages !== undefined
          ? {
              galleryImages: nextGalleryImages,
              studioImageUrl:
                data.studioImageUrl !== undefined
                  ? data.studioImageUrl?.trim() || null
                  : nextGalleryImages[0] ?? null,
              lifestyleImageUrl:
                data.lifestyleImageUrl !== undefined
                  ? data.lifestyleImageUrl?.trim() || null
                  : nextGalleryImages[1] ?? null
            }
          : {
              ...(data.studioImageUrl !== undefined ? { studioImageUrl: data.studioImageUrl?.trim() || null } : {}),
              ...(data.lifestyleImageUrl !== undefined ? { lifestyleImageUrl: data.lifestyleImageUrl?.trim() || null } : {})
            }),
        ...(data.tags !== undefined ? { tags: data.tags } : {}),
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
        ...(data.isBestseller !== undefined ? { isBestseller: data.isBestseller } : {}),
        ...(data.isReturnable !== undefined ? { isReturnable: Boolean(data.isReturnable) } : {}),
        ...(data.isNew !== undefined ? { isNew: data.isNew } : {})
      },
      include: { categoryRef: true }
    });

    return serializeProduct(updated);
  },

  async deleteProduct(id: string) {
    const product = await prisma.baseProduct.findFirst({
      where: { OR: [{ id }, { slug: id }] }
    });
    if (!product) throw new ApiError(404, 'Product not found');

    await prisma.baseProduct.delete({ where: { id: product.id } });
    return { success: true, message: `Product ${product.slug} deleted` };
  },

  // ── Pricing Matrix ─────────────────────────────────────────
  async getPricingMatrix() {
    return pricingCache.get();
  },

  async updatePricingMatrix(data: any) {
    let matrix = await prisma.pricingMatrix.findFirst({
      orderBy: { updatedAt: 'desc' }
    });

    if (!matrix) {
      matrix = await prisma.pricingMatrix.create({
        data: {
          metalRates: data.metalRates ?? {},
          metalColorPremium: data.metalColorPremium ?? {},
          diamondRate: data.diamondRate ?? 1800,
          stoneTypeRate: data.stoneTypeRate ?? {},
          cutPremiumMultiplier: data.cutPremiumMultiplier ?? {},
          fxRates: data.fxRates ?? {}
        }
      });
    } else {
      matrix = await prisma.pricingMatrix.update({
        where: { id: matrix.id },
        data: {
          ...(data.metalRates ? { metalRates: data.metalRates } : {}),
          ...(data.metalColorPremium ? { metalColorPremium: data.metalColorPremium } : {}),
          ...(data.diamondRate !== undefined ? { diamondRate: Number(data.diamondRate) } : {}),
          ...(data.stoneTypeRate ? { stoneTypeRate: data.stoneTypeRate } : {}),
          ...(data.cutPremiumMultiplier ? { cutPremiumMultiplier: data.cutPremiumMultiplier } : {}),
          ...(data.fxRates ? { fxRates: data.fxRates } : {})
        }
      });
    }

    pricingCache.invalidate();
    return matrix;
  },

  // ── Order Pipeline ─────────────────────────────────────────
  async getAllOrders() {
    const orders = await prisma.order.findMany({
      include: {
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            authorHandle: true,
            membershipTier: true,
            createdAt: true
          }
        },
        transactions: {
          orderBy: { createdAt: 'desc' }
        },
        returnRequests: {
          orderBy: { createdAt: 'desc' }
        }
      },
      orderBy: { createdAt: 'desc' }
    });
    return orders.map(serializeAdminOrder);
  },

  async updateOrderItemReturnOptions(
    orderId: string,
    updates: { itemIndex?: number; itemId?: string; productId?: string; isReturnable: boolean }[]
  ) {
    const order = await prisma.order.findFirst({
      where: { OR: [{ id: orderId }, { orderNumber: orderId }] }
    });
    if (!order) throw new ApiError(404, 'Order not found');

    const currentItems = Array.isArray(order.items) ? [...(order.items as any[])] : [];
    for (const u of updates) {
      let idx = -1;
      if (u.itemIndex !== undefined && u.itemIndex >= 0 && u.itemIndex < currentItems.length) {
        idx = u.itemIndex;
      } else if (u.itemId) {
        idx = currentItems.findIndex((it) => it?.id === u.itemId);
      } else if (u.productId) {
        idx = currentItems.findIndex((it) => it?.productId === u.productId);
      }
      if (idx >= 0) {
        currentItems[idx] = {
          ...currentItems[idx],
          isReturnable: Boolean(u.isReturnable)
        };
      }
    }

    const updated = await prisma.order.update({
      where: { id: order.id },
      data: {
        items: currentItems as unknown as Prisma.InputJsonValue
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            authorHandle: true,
            membershipTier: true,
            createdAt: true
          }
        },
        transactions: { orderBy: { createdAt: 'desc' } },
        returnRequests: { orderBy: { createdAt: 'desc' } }
      }
    });

    return serializeAdminOrder(updated);
  },

  // ── Return Requests Management & Update Emails ─────────────
  async getAllReturnRequests() {
    const returns = await prisma.returnRequest.findMany({
      include: {
        order: {
          select: {
            id: true,
            orderNumber: true,
            currency: true,
            shippingAddress: true
          }
        },
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });
    return returns.map(serializeAdminReturnRequest);
  },

  async updateReturnRequest(
    returnId: string,
    payload: {
      status?: string;
      adminNotes?: string | null;
      sendEmail?: boolean;
      emailSubject?: string;
      emailMessage?: string;
    },
    adminEmail?: string
  ) {
    const existing = await prisma.returnRequest.findFirst({
      where: { OR: [{ id: returnId }, { returnNumber: returnId }] },
      include: {
        order: { select: { id: true, orderNumber: true, currency: true, shippingAddress: true } },
        user: { select: { id: true, email: true, firstName: true, lastName: true } }
      }
    });
    if (!existing) throw new ApiError(404, 'Return request not found');

    const nextStatus = payload.status
      ? (payload.status.toUpperCase() as ReturnStatus)
      : existing.status;

    const updated = await prisma.returnRequest.update({
      where: { id: existing.id },
      data: {
        status: nextStatus,
        ...(payload.adminNotes !== undefined ? { adminNotes: payload.adminNotes } : {})
      },
      include: {
        order: { select: { id: true, orderNumber: true, currency: true, shippingAddress: true } },
        user: { select: { id: true, email: true, firstName: true, lastName: true } }
      }
    });

    if (payload.sendEmail && payload.emailSubject && payload.emailMessage) {
      return this.sendReturnUpdateEmailToCustomer(
        updated.id,
        {
          subject: payload.emailSubject,
          message: payload.emailMessage
        },
        adminEmail
      );
    }

    return {
      returnRequest: serializeAdminReturnRequest(updated),
      emailNotification: null
    };
  },

  async sendReturnUpdateEmailToCustomer(
    returnId: string,
    payload: {
      status?: string;
      adminNotes?: string | null;
      subject: string;
      message: string;
    },
    adminEmail?: string
  ) {
    const existing = await prisma.returnRequest.findFirst({
      where: { OR: [{ id: returnId }, { returnNumber: returnId }] },
      include: {
        order: { select: { id: true, orderNumber: true, currency: true, shippingAddress: true } },
        user: { select: { id: true, email: true, firstName: true, lastName: true } }
      }
    });
    if (!existing) throw new ApiError(404, 'Return request not found');

    const nextStatus = payload.status
      ? (payload.status.toUpperCase() as ReturnStatus)
      : existing.status;

    const addr = (existing.order?.shippingAddress ?? {}) as Record<string, any>;
    const customerEmail = String(addr.email || existing.user?.email || '').trim();
    const customerName =
      String(addr.fullName || addr.name || '').trim() ||
      [existing.user?.firstName, existing.user?.lastName].filter(Boolean).join(' ') ||
      'Valued Customer';

    const emailResult = await sendReturnUpdateEmail({
      returnNumber: existing.returnNumber,
      orderNumber: existing.order?.orderNumber || '',
      status: nextStatus,
      subject: payload.subject.trim(),
      message: payload.message.trim(),
      customerEmail,
      customerName,
      items: Array.isArray(existing.items) ? (existing.items as any[]) : [],
      currency: existing.order?.currency || 'INR'
    });

    const prevLogs = Array.isArray(existing.emailLogs) ? (existing.emailLogs as any[]) : [];
    const newLog = {
      sentAt: new Date().toISOString(),
      type: 'UPDATE',
      status: nextStatus,
      subject: payload.subject.trim(),
      message: payload.message.trim(),
      recipient: customerEmail || null,
      sent: Boolean(emailResult.sent),
      reason: emailResult.reason || null,
      sentBy: adminEmail || 'ADMIN'
    };

    const updated = await prisma.returnRequest.update({
      where: { id: existing.id },
      data: {
        status: nextStatus,
        ...(payload.adminNotes !== undefined ? { adminNotes: payload.adminNotes } : {}),
        emailLogs: [...prevLogs, newLog] as unknown as Prisma.InputJsonValue
      },
      include: {
        order: { select: { id: true, orderNumber: true, currency: true, shippingAddress: true } },
        user: { select: { id: true, email: true, firstName: true, lastName: true } }
      }
    });

    return {
      returnRequest: serializeAdminReturnRequest(updated),
      emailNotification: emailResult
    };
  },

  async updateOrderStage(orderId: string, targetStage: string, trackingNumber?: string) {
    const stageEnum = targetStage.toUpperCase() as OrderStage;
    if (!Object.values(OrderStage).includes(stageEnum)) {
      throw new ApiError(400, `Invalid order stage: ${targetStage}`);
    }

    const order = await prisma.order.findFirst({
      where: { OR: [{ id: orderId }, { orderNumber: orderId }] }
    });
    if (!order) throw new ApiError(404, 'Order not found');

    const updatedStages = build8StageTimeline(stageEnum, true);

    const updated = await prisma.order.update({
      where: { id: order.id },
      data: {
        currentStage: stageEnum,
        stages: updatedStages,
        ...(trackingNumber !== undefined ? { trackingNumber: trackingNumber || null } : {})
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            authorHandle: true,
            membershipTier: true,
            createdAt: true
          }
        },
        transactions: { orderBy: { createdAt: 'desc' } }
      }
    });

    return {
      ...serializeAdminOrder(updated),
      // Keep uppercase enum compatibility for existing E2E assertion
      currentStage: updated.currentStage
    };
  },

  async deleteOrder(orderId: string) {
    const order = await prisma.order.findFirst({
      where: { OR: [{ id: orderId }, { orderNumber: orderId }] }
    });
    if (!order) throw new ApiError(404, 'Order not found');

    if (order.orderStatus !== OrderStatus.CANCELLED) {
      throw new ApiError(
        400,
        'Only cancelled orders can be deleted. Cancel the order first before deleting.'
      );
    }

    await prisma.order.delete({ where: { id: order.id } });
    return {
      deleted: true,
      id: order.id,
      orderNumber: order.orderNumber
    };
  },

  async resendOrderEmail(orderId: string) {
    const order = await prisma.order.findFirst({
      where: { OR: [{ id: orderId }, { orderNumber: orderId }] },
      include: { user: true }
    });
    if (!order) throw new ApiError(404, 'Order not found');

    return sendOrderConfirmationEmail({
      orderId: order.id,
      orderNumber: order.orderNumber,
      placedAt: order.createdAt.toISOString(),
      currency: order.currency,
      totalAmount: Number(order.totalAmount),
      orderStatus: order.orderStatus,
      currentStage: order.currentStage,
      paymentStatus: order.paymentStatus,
      paymentMethod: order.paymentMethod,
      razorpayOrderId: order.razorpayOrderId,
      razorpayPaymentId: order.razorpayPaymentId,
      trackingNumber: order.trackingNumber,
      orderNotes: order.orderNotes,
      customer: order.user
        ? {
            id: order.user.id,
            email: order.user.email,
            firstName: order.user.firstName,
            lastName: order.user.lastName,
            authorHandle: order.user.authorHandle,
            membershipTier: order.user.membershipTier,
            role: order.user.role,
            createdAt: order.user.createdAt.toISOString()
          }
        : null,
      shippingAddress: (order.shippingAddress as Record<string, any>) ?? {},
      items: Array.isArray(order.items) ? (order.items as any[]) : []
    });
  },

  getEmailStatus() {
    return getEmailServiceStatus();
  },

  async sendCustomOrderEmail(orderId: string, payload: { subject: string; message: string }) {
    const order = await prisma.order.findFirst({
      where: { OR: [{ id: orderId }, { orderNumber: orderId }] },
      include: { user: true }
    });
    if (!order) throw new ApiError(404, 'Order not found');

    const addr = (order.shippingAddress ?? {}) as Record<string, any>;
    const customerEmail = String(addr.email || order.user?.email || '').trim();
    const customerName =
      String(addr.fullName || addr.name || '').trim() ||
      [order.user?.firstName, order.user?.lastName].filter(Boolean).join(' ') ||
      'Valued Customer';

    return sendCustomerOrderUpdateEmail({
      orderNumber: order.orderNumber,
      subject: payload.subject.trim(),
      message: payload.message.trim(),
      customerEmail,
      customerName,
      items: Array.isArray(order.items) ? (order.items as any[]) : [],
      currency: order.currency || 'INR'
    });
  },

  sendAdminTestEmail() {
    return sendTestEmail();
  },

  async resendOrderWhatsApp(orderId: string) {
    const order = await prisma.order.findFirst({
      where: { OR: [{ id: orderId }, { orderNumber: orderId }] },
      include: { user: true }
    });
    if (!order) throw new ApiError(404, 'Order not found');

    return sendOrderWhatsAppConfirmation({
      orderNumber: order.orderNumber,
      currency: order.currency,
      totalAmount: Number(order.totalAmount),
      razorpayPaymentId: order.razorpayPaymentId,
      customer: order.user
        ? {
            firstName: order.user.firstName,
            lastName: order.user.lastName
          }
        : null,
      shippingAddress: (order.shippingAddress as Record<string, any>) ?? {},
      items: Array.isArray(order.items) ? (order.items as any[]) : []
    });
  },

  getWhatsAppStatus() {
    return getWhatsAppServiceStatus();
  },

  sendAdminTestWhatsApp(phone: string) {
    return sendTestWhatsApp(phone);
  },

  // ── Vault Certificate Issuer ───────────────────────────────
  async issueVaultCertificate(payload: {
    userId: string;
    orderId?: string;
    productName: string;
    sku: string;
    config: any;
    priceUSD: number;
    insuranceValuation: number;
    stoneGradingReport: any;
  }) {
    const randomCert = Math.floor(1000 + Math.random() * 9000);
    const certificateNumber = `HRS-CERT-${new Date().getFullYear()}-${randomCert}`;

    return prisma.vaultItem.create({
      data: {
        certificateNumber,
        userId: payload.userId,
        orderId: payload.orderId,
        productName: payload.productName,
        sku: payload.sku,
        config: payload.config,
        priceUSD: payload.priceUSD,
        insuranceValuation: payload.insuranceValuation,
        stoneGradingReport: payload.stoneGradingReport,
        resizingUsed: false,
        inspectionDue: new Date(Date.now() + 180 * 86400000)
      }
    });
  },

  // ── Storefront CMS ─────────────────────────────────────────
  async getCmsSettings() {
    let cms = await prisma.storefrontCms.findFirst();
    if (!cms) {
      cms = await prisma.storefrontCms.create({
        data: {
          announcementBarVisible: true,
          announcementBarText: 'HANDCRAFTED WITH LOVE · FREE INSURED SHIPPING ON ALL ORDERS',
          sizingKitPrice: 0,
          heroHeadline: 'Helioraelan',
          heroSubheadline: 'Unique handmade creations, crafted with care for everyday living.',
          heroMediaUrl: ''
        }
      });
    }
    return {
      id: cms.id,
      announcementBarVisible: cms.announcementBarVisible,
      announcementBarText: cms.announcementBarText,
      sizingKitPrice: Number(cms.sizingKitPrice),
      heroHeadline: cms.heroHeadline,
      heroSubheadline: cms.heroSubheadline,
      heroMediaUrl: cms.heroMediaUrl
    };
  },

  async updateCmsSettings(data: any) {
    let cms = await prisma.storefrontCms.findFirst();
    if (!cms) {
      cms = await prisma.storefrontCms.create({ data });
    } else {
      cms = await prisma.storefrontCms.update({
        where: { id: cms.id },
        data: {
          ...(data.announcementBarVisible !== undefined ? { announcementBarVisible: data.announcementBarVisible } : {}),
          ...(data.announcementBarText !== undefined ? { announcementBarText: data.announcementBarText } : {}),
          ...(data.sizingKitPrice !== undefined ? { sizingKitPrice: Number(data.sizingKitPrice) } : {}),
          ...(data.heroHeadline !== undefined ? { heroHeadline: data.heroHeadline } : {}),
          ...(data.heroSubheadline !== undefined ? { heroSubheadline: data.heroSubheadline } : {}),
          ...(data.heroMediaUrl !== undefined ? { heroMediaUrl: data.heroMediaUrl } : {})
        }
      });
    }

    return {
      id: cms.id,
      announcementBarVisible: cms.announcementBarVisible,
      announcementBarText: cms.announcementBarText,
      sizingKitPrice: Number(cms.sizingKitPrice),
      heroHeadline: cms.heroHeadline,
      heroSubheadline: cms.heroSubheadline,
      heroMediaUrl: cms.heroMediaUrl
    };
  }
};
