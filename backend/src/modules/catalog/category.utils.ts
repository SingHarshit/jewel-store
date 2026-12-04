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

export function serializeProduct(
  product: BaseProduct & { categoryRef?: Category | null }
) {
  const basePrice =
    product.price !== null && product.price !== undefined
      ? Number(product.price)
      : Number(product.baseCraftsmanshipFee);

  return {
    ...product,
    price: basePrice,
    baseCraftsmanshipFee: Number(product.baseCraftsmanshipFee),
    metalWeightGrams: Number(product.metalWeightGrams),
    availableCaratWeights: (product.availableCaratWeights ?? []).map((w) => Number(w)),
    categoryRef: product.categoryRef ? serializeCategory(product.categoryRef) : null
  };
}
