import { prisma } from '../../config/db.js';
import { ApiError } from '../../utils/ApiError.js';
import { serializeCategory, serializeProduct } from './category.utils.js';

export const catalogService = {
  async getAllProducts(filters?: {
    category?: string;
    tag?: string;
    search?: string;
    metal?: string;
    cut?: string;
    setting?: string;
    sort?: string;
    limit?: number;
    offset?: number;
  }) {
    const where: any = { isActive: true };
    const andClauses: any[] = [];

    if (filters?.category && filters.category.toLowerCase() !== 'all') {
      const catQuery = filters.category.trim();
      const matchedCat = await prisma.category.findFirst({
        where: {
          OR: [
            { slug: { equals: catQuery, mode: 'insensitive' } },
            { code: { equals: catQuery, mode: 'insensitive' } },
            { id: catQuery },
            { name: { equals: catQuery, mode: 'insensitive' } }
          ]
        }
      });

      if (matchedCat) {
        andClauses.push({
          OR: [
            { categoryId: matchedCat.id },
            { category: { equals: matchedCat.code, mode: 'insensitive' } }
          ]
        });
      } else {
        andClauses.push({
          category: { equals: catQuery.toUpperCase(), mode: 'insensitive' }
        });
      }
    }

    if (filters?.tag) {
      andClauses.push({ tags: { has: filters.tag.toLowerCase() } });
    }

    if (filters?.metal) {
      andClauses.push({ availableMetalColors: { has: filters.metal.toUpperCase() } });
    }

    if (filters?.cut) {
      andClauses.push({ availableCuts: { has: filters.cut.toUpperCase() } });
    }

    if (filters?.setting) {
      andClauses.push({ availableSettings: { has: filters.setting.toUpperCase() } });
    }

    if (filters?.search) {
      const q = filters.search.trim();
      if (q) {
        andClauses.push({
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { shortDescription: { contains: q, mode: 'insensitive' } },
            { sku: { contains: q, mode: 'insensitive' } },
            { category: { contains: q, mode: 'insensitive' } },
            { tags: { has: q.toLowerCase() } }
          ]
        });
      }
    }

    if (andClauses.length > 0) {
      where.AND = andClauses;
    }

    let orderBy: any[] = [{ isBestseller: 'desc' }, { isNew: 'desc' }, { name: 'asc' }];
    if (filters?.sort === 'price-asc') {
      orderBy = [{ baseCraftsmanshipFee: 'asc' }, { name: 'asc' }];
    } else if (filters?.sort === 'price-desc') {
      orderBy = [{ baseCraftsmanshipFee: 'desc' }, { name: 'asc' }];
    } else if (filters?.sort === 'new') {
      orderBy = [{ isNew: 'desc' }, { createdAt: 'desc' }];
    }

    const [items, total] = await Promise.all([
      prisma.baseProduct.findMany({
        where,
        include: { categoryRef: true },
        take: filters?.limit ?? 200,
        skip: filters?.offset ?? 0,
        orderBy
      }),
      prisma.baseProduct.count({ where })
    ]);

    return { items: items.map(serializeProduct), total };
  },

  async getProductBySlug(slug: string) {
    const product = await prisma.baseProduct.findFirst({
      where: {
        OR: [{ slug }, { id: slug }]
      },
      include: { categoryRef: true }
    });

    if (!product) {
      throw new ApiError(404, `Product not found: ${slug}`);
    }

    return serializeProduct(product);
  },

  async getCategories() {
    const categories = await prisma.category.findMany({
      where: { isActive: true },
      orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
      include: {
        _count: {
          select: {
            products: { where: { isActive: true } }
          }
        }
      }
    });

    return categories.map(serializeCategory);
  },

  async getCategoryBySlug(slug: string) {
    const category = await prisma.category.findFirst({
      where: {
        isActive: true,
        OR: [
          { slug: { equals: slug, mode: 'insensitive' } },
          { code: { equals: slug, mode: 'insensitive' } },
          { id: slug }
        ]
      },
      include: {
        _count: {
          select: {
            products: { where: { isActive: true } }
          }
        }
      }
    });

    if (!category) {
      throw new ApiError(404, `Category not found: ${slug}`);
    }

    return serializeCategory(category);
  }
};
