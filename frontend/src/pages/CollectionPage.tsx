import { useState, useMemo, useEffect } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { SlidersHorizontal, X, Search } from 'lucide-react';
import { useJewelryStore } from '../store/useJewelryStore';
import { getPrimaryProductImage } from '../utils/productImages';
import ProductImage from '../components/common/ProductImage';
import PriceDisplay, { getDiscountInfo } from '../components/common/PriceDisplay';
import type { JewelryProduct } from '../types/jewelry';

const SORT_OPTIONS = [
  { label: 'Featured', value: 'featured' },
  { label: 'Price: Low to High', value: 'price-asc' },
  { label: 'Price: High to Low', value: 'price-desc' },
  { label: 'New Arrivals', value: 'new' },
];

export default function CollectionPage() {
  const { category = 'all' } = useParams<{ category: string }>();
  const [searchParams] = useSearchParams();
  const { currency, catalog, categories } = useJewelryStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState('featured');
  const [filterOpen, setFilterOpen] = useState(false);

  const stoneParam = searchParams.get('stone');
  const activeCategories = useMemo(
    () => categories.filter((c) => c.isActive !== false),
    [categories]
  );

  // Resolve active category by slug, code, or id
  const activeCategory = useMemo(() => {
    if (category === 'all') return null;
    const lower = category.toLowerCase();
    return (
      activeCategories.find(
        (c) =>
          c.slug.toLowerCase() === lower ||
          c.code.toLowerCase() === lower ||
          c.id === category
      ) ?? null
    );
  }, [activeCategories, category]);

  useEffect(() => {
    setSelectedTags([]);
  }, [category]);

  // Products belonging to the selected category
  const categoryProducts = useMemo(() => {
    let list: JewelryProduct[] = catalog.filter((p) => p.isActive !== false);

    if (category !== 'all') {
      if (activeCategory) {
        list = list.filter(
          (p) =>
            p.categoryId === activeCategory.id ||
            p.category.toUpperCase() === activeCategory.code.toUpperCase()
        );
      } else {
        const catCode = category.slice(0, 2).toUpperCase();
        list = list.filter(
          (p) =>
            p.category.toUpperCase() === catCode ||
            p.category.toLowerCase() === category.toLowerCase()
        );
      }
    }
    return list;
  }, [catalog, category, activeCategory]);

  const availableTags = useMemo(() => {
    const set = new Set<string>();
    categoryProducts.forEach((p) => (p.tags ?? []).forEach((t) => set.add(t)));
    return Array.from(set).sort();
  }, [categoryProducts]);

  const products = useMemo(() => {
    let list = [...categoryProducts];

    if (stoneParam) {
      list = list.filter((p) => p.availableStones.includes(stoneParam as any));
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((p) => {
        const haystack = [
          p.name,
          p.shortDescription,
          p.sku ?? '',
          p.category,
          ...(p.tags ?? []),
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      });
    }

    if (selectedTags.length > 0) {
      list = list.filter((p) => selectedTags.some((t) => (p.tags ?? []).includes(t)));
    }

    const getPrice = (p: JewelryProduct) => Number(p.price ?? p.baseCraftsmanshipFee ?? 0);
    switch (sortBy) {
      case 'price-asc':
        list.sort((a, b) => getPrice(a) - getPrice(b));
        break;
      case 'price-desc':
        list.sort((a, b) => getPrice(b) - getPrice(a));
        break;
      case 'new':
        list.sort((a, b) => (b.isNew ? 1 : 0) - (a.isNew ? 1 : 0));
        break;
    }

    return list;
  }, [categoryProducts, stoneParam, searchQuery, selectedTags, sortBy]);

  const toggleFilter = <T,>(arr: T[], setArr: (v: T[]) => void, val: T) => {
    setArr(arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val]);
  };

  const clearAllFilters = () => {
    setSearchQuery('');
    setSelectedTags([]);
  };

  const activeFilterCount = selectedTags.length + (searchQuery.trim() ? 1 : 0);

  const hasFilters = activeFilterCount > 0;

  const subCategories = useMemo(
    () => [
      { label: 'All', slug: 'all', href: '/collections/all' },
      ...activeCategories.map((c) => ({
        label: c.name,
        slug: c.slug,
        href: `/collections/${c.slug}`,
      })),
    ],
    [activeCategories]
  );

  const pageTitle =
    category === 'all'
      ? 'All Collections'
      : activeCategory?.name ?? category.charAt(0).toUpperCase() + category.slice(1);

  return (
    <div className="max-w-screen-xl mx-auto px-4 md:px-8 py-10 animate-fade-up">
      {/* Page heading */}
      <div className="mb-8">
        <p className="section-label mb-2">Heliora Collection</p>
        <h1 style={{ fontFamily: 'var(--font-serif)', fontSize: '3rem', color: 'var(--color-espresso)', fontWeight: 300 }}>
          {pageTitle}
        </h1>
        {activeCategory?.description && (
          <p className="mt-2 max-w-2xl text-sm" style={{ color: 'var(--color-stone)', fontFamily: 'var(--font-sans)' }}>
            {activeCategory.description}
          </p>
        )}
      </div>

      {/* Sub-category pills */}
      <div className="flex flex-nowrap sm:flex-wrap gap-2 mb-6 sm:mb-8 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
        {subCategories.map((sc) => {
          const isCurrent =
            (sc.slug === 'all' && category === 'all') ||
            (activeCategory && sc.slug === activeCategory.slug) ||
            category.toLowerCase() === sc.slug.toLowerCase();
          return (
            <Link
              key={sc.href}
              to={sc.href}
              className="flex-shrink-0 whitespace-nowrap px-3.5 sm:px-4 py-1.5 sm:py-2 text-[0.65rem] sm:text-[0.7rem] tracking-widest uppercase font-mono transition-all border rounded-full sm:rounded-none"
              style={{
                borderColor: isCurrent ? 'var(--color-espresso)' : 'var(--color-hairline)',
                backgroundColor: isCurrent ? 'var(--color-espresso)' : 'transparent',
                color: isCurrent ? 'var(--color-ivory)' : 'var(--color-stone)',
              }}
            >
              {sc.label}
            </Link>
          );
        })}
      </div>

      {/* Filter & search bar */}
      <div
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 py-4 border-y"
        style={{ borderColor: 'var(--color-hairline)' }}
      >
        <div className="flex flex-wrap items-center gap-4">
          <button
            onClick={() => setFilterOpen(!filterOpen)}
            className="flex items-center gap-2 text-[0.7rem] tracking-widest uppercase font-mono transition-opacity hover:opacity-60"
            style={{ color: 'var(--color-espresso)' }}
          >
            <SlidersHorizontal size={14} />
            Filter {hasFilters && `(${activeFilterCount})`}
          </button>

          {/* Inline search */}
          <div className="relative flex items-center border-b" style={{ borderColor: 'var(--color-hairline)' }}>
            <Search size={12} style={{ color: 'var(--color-stone)' }} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by keyword..."
              className="bg-transparent px-2 py-1 text-xs outline-none w-40 sm:w-52"
              style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-espresso)' }}
            />
          </div>

          {hasFilters && (
            <button
              onClick={clearAllFilters}
              className="flex items-center gap-1 text-[0.65rem] tracking-widest uppercase font-mono opacity-50 hover:opacity-100 transition-opacity"
              style={{ color: 'var(--color-stone)' }}
            >
              <X size={10} /> Clear All
            </button>
          )}
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-3">
          <span className="section-label">{products.length} {products.length === 1 ? 'piece' : 'pieces'}</span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="text-[0.7rem] tracking-widest uppercase font-mono bg-transparent border-none outline-none cursor-pointer"
            style={{ color: 'var(--color-espresso)' }}
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Filter panel */}
      {filterOpen && (
        <div
          className="mb-8 p-6 border-b"
          style={{ borderColor: 'var(--color-hairline)', backgroundColor: 'var(--color-ivory)' }}
        >
          {availableTags.length > 0 ? (
            <div>
              <p className="section-label mb-3">Tags &amp; Styles</p>
              <div className="flex flex-wrap gap-2">
                {availableTags.map((tag) => {
                  const active = selectedTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      onClick={() => toggleFilter(selectedTags, setSelectedTags, tag)}
                      className="px-3 py-1.5 rounded-full text-[0.65rem] tracking-widest uppercase font-mono border transition-colors"
                      style={{
                        borderColor: active ? 'var(--color-espresso)' : 'var(--color-hairline)',
                        backgroundColor: active ? 'var(--color-espresso)' : '#FFFFFF',
                        color: active ? 'var(--color-ivory)' : 'var(--color-espresso)',
                      }}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="text-xs" style={{ color: 'var(--color-stone)' }}>
              Use the keyword search or sort selector above to refine products in this category.
            </div>
          )}
        </div>
      )}

      {/* Product grid */}
      {products.length === 0 ? (
        <div className="py-20 text-center">
          <p style={{ fontFamily: 'var(--font-serif)', fontSize: '2rem', color: 'var(--color-espresso)', fontWeight: 300 }}>
            {hasFilters ? 'No pieces match your filters' : 'No products in this category yet'}
          </p>
          {hasFilters && (
            <button onClick={clearAllFilters} className="mt-4 section-label underline" style={{ color: 'var(--color-stone)' }}>
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} currency={currency} />
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Product Card ────────────────────────────────────────────
function ProductCard({ product, currency }: { product: JewelryProduct; currency: string }) {
  const [hovered, setHovered] = useState(false);

  const productHref = `/products/${product.slug}`;
  const displayPrice = Number(product.price ?? product.baseCraftsmanshipFee ?? 0);
  const { hasDiscount, discountPercent } = getDiscountInfo(displayPrice, product.compareAtPrice);

  return (
    <div
      className="group rounded-xl overflow-hidden border transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_rgba(20,20,19,0.08)]"
      style={{
        borderColor: hovered ? 'var(--color-champagne)' : 'var(--color-hairline)',
        backgroundColor: '#FFFFFF',
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* Image area (full-bleed square, zero empty border) */}
      <Link
        to={productHref}
        className="block aspect-square relative overflow-hidden flex items-center justify-center"
        style={{ backgroundColor: getPrimaryProductImage(product) ? '#FAF9F6' : product.imagePlaceholderColor + '18' }}
      >
        {/* Badges */}
        <div className="absolute top-3 left-3 z-10 flex flex-wrap gap-1.5">
          {product.isNew && (
            <span className="px-2 py-0.5 rounded-full text-[0.6rem] font-semibold uppercase tracking-wider shadow-sm" style={{ backgroundColor: 'var(--color-espresso)', color: 'var(--color-ivory)' }}>
              New
            </span>
          )}
          {product.isBestseller && (
            <span className="px-2 py-0.5 rounded-full text-[0.6rem] font-semibold uppercase tracking-wider shadow-sm" style={{ backgroundColor: 'var(--color-champagne)', color: 'var(--color-espresso)' }}>
              Bestseller
            </span>
          )}
          {hasDiscount && (
            <span className="px-2 py-0.5 rounded-full text-[0.6rem] font-bold uppercase tracking-wide shadow-sm" style={{ backgroundColor: '#157A43', color: '#FFFFFF' }}>
              {discountPercent}% OFF
            </span>
          )}
        </div>

        {/* Product visual */}
        <ProductImage
          src={getPrimaryProductImage(product)}
          alt={product.name}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
          fallback={
            <div
              className="w-24 h-24 rounded-full transition-transform duration-500 group-hover:scale-110"
              style={{ backgroundColor: product.imagePlaceholderColor + '55' }}
            />
          }
        />

        {/* Quick View overlay on hover (desktop) */}
        <div
          className="hidden sm:flex absolute inset-0 items-end justify-center pb-4 transition-opacity"
          style={{ opacity: hovered ? 1 : 0 }}
        >
          <span
            className="px-5 py-2 rounded-full text-[0.65rem] tracking-widest uppercase font-mono shadow-md"
            style={{ backgroundColor: 'var(--color-espresso)', color: 'var(--color-ivory)' }}
          >
            View Product
          </span>
        </div>
      </Link>

      {/* Info */}
      <div className="p-2.5 sm:p-4 space-y-1.5 sm:space-y-2">
        <Link to={productHref}>
          <p className="text-[0.82rem] sm:text-[0.95rem] font-medium leading-snug line-clamp-2" style={{ color: 'var(--color-espresso)' }}>
            {product.name}
          </p>
        </Link>

        <PriceDisplay
          price={displayPrice}
          compareAtPrice={product.compareAtPrice}
          currency={currency as any}
          size="card"
        />

        <Link
          to={productHref}
          className="inline-flex text-[0.65rem] tracking-widest uppercase font-mono transition-opacity hover:opacity-60 pt-1"
          style={{ color: 'var(--color-champagne-dark)' }}
        >
          Shop Now →
        </Link>
      </div>
    </div>
  );
}
