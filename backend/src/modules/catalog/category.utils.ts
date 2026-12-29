import type { BaseProduct, Category } from '@prisma/client';

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function generateCategoryCode(name: string, slug?: string): string {
  const source = (name || slug || 'CAT').trim();
  const words = source
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (words.length >= 2) {
    return words
      .slice(0, 4)
      .map((w) => w[0])
      .join('')
      .toUpperCase();
  }

  const clean = (words[0] || 'CAT').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return clean.slice(0, 4) || 'CAT';
}

export function serializeCategory(
  category: Category & { _count?: { products: number } }
) {
  return {
    id: category.id,
    name: category.name,
    slug: category.slug,
    code: category.code,
    description: category.description ?? '',
    accentColor: category.accentColor,
    imageUrl: category.imageUrl ?? undefined,
    isJewelry: category.isJewelry,
    supportsConfigurator: category.supportsConfigurator,
    displayOrder: category.displayOrder,
    isActive: category.isActive,
    productCount: category._count?.products ?? 0,
    createdAt: category.createdAt.toISOString(),
    updatedAt: category.updatedAt.toISOString()
  };
}

export interface ProductOption {
  id: string;
  name: string;
  type: 'dropdown' | 'pills' | 'text';
  choices?: string[];
  required: boolean;
  placeholder?: string;
}

export function normalizeCustomOptions(raw: unknown): ProductOption[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, any> => Boolean(item && typeof item === 'object'))
    .map((item, index) => {
      const type: ProductOption['type'] =
        item.type === 'text' ? 'text' : item.type === 'pills' ? 'pills' : 'dropdown';
      const choices = Array.isArray(item.choices)
        ? item.choices.map((c) => String(c).trim()).filter(Boolean)
        : [];
      return {
        id: String(item.id || `opt-${index + 1}`),
        name: String(item.name || '').trim(),
        type,
        choices: type === 'text' ? [] : choices,
        required: Boolean(item.required),
        placeholder: item.placeholder ? String(item.placeholder).trim() : undefined
      };
    })
    .filter((opt) => opt.name.length > 0);
}

export function normalizeGalleryImages(
  galleryImages?: unknown,
  studioImageUrl?: string | null,
  lifestyleImageUrl?: string | null
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  const pushUrl = (raw: unknown) => {
    if (typeof raw !== 'string') return;
    const trimmed = raw.trim();
    if (!trimmed || seen.has(trimmed)) return;
    seen.add(trimmed);
    result.push(trimmed);
  };

  if (Array.isArray(galleryImages)) {
    for (const url of galleryImages) pushUrl(url);
  }
  pushUrl(studioImageUrl);
  pushUrl(lifestyleImageUrl);

  return result;
}

export function serializeProduct(
  product: BaseProduct & { categoryRef?: Category | null }
) {
  const basePrice =
    product.price !== null && product.price !== undefined
      ? Number(product.price)
      : Number(product.baseCraftsmanshipFee);

  const galleryImages = normalizeGalleryImages(
    product.galleryImages,
    product.studioImageUrl,
    product.lifestyleImageUrl
  );

  return {
    ...product,
    price: basePrice,
    compareAtPrice:
      product.compareAtPrice !== null && product.compareAtPrice !== undefined
        ? Number(product.compareAtPrice)
        : null,
    baseCraftsmanshipFee: Number(product.baseCraftsmanshipFee),
    metalWeightGrams: Number(product.metalWeightGrams),
    availableCaratWeights: (product.availableCaratWeights ?? []).map((w) => Number(w)),
    customOptions: normalizeCustomOptions(product.customOptions),
    isReturnable: Boolean(product.isReturnable),
    galleryImages,
    studioImageUrl: product.studioImageUrl ?? galleryImages[0] ?? null,
    lifestyleImageUrl: product.lifestyleImageUrl ?? galleryImages[1] ?? null,
    categoryRef: product.categoryRef ? serializeCategory(product.categoryRef) : null
  };
}
