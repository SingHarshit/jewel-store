import { useState, useMemo, useEffect } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { SlidersHorizontal, X, Search } from 'lucide-react';
import { useJewelryStore } from '../store/useJewelryStore';
import { METAL_COLOR_LABELS } from '../utils/skuEngine';
import { getPrimaryProductImage } from '../utils/productImages';
import ProductImage from '../components/common/ProductImage';
import PriceDisplay, { getDiscountInfo } from '../components/common/PriceDisplay';
import type { JewelryProduct, MetalColor, StoneCut, SettingStyle } from '../types/jewelry';

// ─── Filter definitions ──────────────────────────────────────
const METAL_FILTERS: { label: string; value: MetalColor }[] = [
  { label: 'Yellow Gold', value: 'YG' },
  { label: 'White Gold', value: 'WG' },
  { label: 'Rose Gold', value: 'RG' },
  { label: 'Platinum', value: 'PT' },
];
const CUT_FILTERS: { label: string; value: StoneCut }[] = [
  { label: 'Round', value: 'RND' },
  { label: 'Oval', value: 'OV' },
  { label: 'Emerald Cut', value: 'EMC' },
  { label: 'Pear', value: 'PR' },
  { label: 'Heart', value: 'HT' },
  { label: 'Marquise', value: 'MQ' },
];
const SETTING_FILTERS: { label: string; value: SettingStyle }[] = [
  { label: 'Claw', value: 'CLW' },
  { label: 'Bezel', value: 'BEZ' },
  { label: 'Georgian Collet', value: 'COL' },
  { label: 'Pavé', value: 'PAV' },
];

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
  const [selectedMetals, setSelectedMetals] = useState<MetalColor[]>([]);
  const [selectedCuts, setSelectedCuts] = useState<StoneCut[]>([]);
  const [selectedSettings, setSelectedSettings] = useState<SettingStyle[]>([]);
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

  // Reset jewelry-specific filters when navigating into a non-jewelry category
  useEffect(() => {
    setSelectedMetals([]);
    setSelectedCuts([]);
    setSelectedSettings([]);
    setSelectedTags([]);
  }, [category]);

  // Products belonging to the selected category (before attribute filters)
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

  const showJewelryFilters = useMemo(() => {
    if (activeCategory) return activeCategory.isJewelry;
    return categoryProducts.some(
      (p) =>
        p.isConfigurable !== false &&
        (p.availableMetalColors.length > 0 || p.availableCuts.length > 0 || p.availableSettings.length > 0)
    );
  }, [activeCategory, categoryProducts]);

  const availableTags = useMemo(() => {
    const set = new Set<string>();
    categoryProducts.forEach((p) => (p.tags ?? []).forEach((t) => set.add(t)));
    return Array.from(set).sort();
  }, [categoryProducts]);

  const products = useMemo(() => {
    let list = [...categoryProducts];

    // Stone URL param
    if (stoneParam) {
      list = list.filter((p) => p.availableStones.includes(stoneParam as any));
    }

    // Search query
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

    // Metal filter
    if (selectedMetals.length > 0) {
      list = list.filter((p) => selectedMetals.some((m) => p.availableMetalColors.includes(m)));
    }

    // Cut filter
    if (selectedCuts.length > 0) {
      list = list.filter((p) => selectedCuts.some((c) => p.availableCuts.includes(c)));
    }

    // Setting filter
    if (selectedSettings.length > 0) {
      list = list.filter((p) => selectedSettings.some((s) => p.availableSettings.includes(s)));
    }

    // Tag filter
    if (selectedTags.length > 0) {
      list = list.filter((p) => selectedTags.some((t) => (p.tags ?? []).includes(t)));
    }

    // Sort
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
  }, [
    categoryProducts,
    stoneParam,
    searchQuery,
    selectedMetals,
    selectedCuts,
    selectedSettings,
    selectedTags,
    sortBy,
  ]);

  const toggleFilter = <T,>(arr: T[], setArr: (v: T[]) => void, val: T) => {
    setArr(arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val]);
  };

  const clearAllFilters = () => {
    setSearchQuery('');
    setSelectedMetals([]);
    setSelectedCuts([]);
    setSelectedSettings([]);
    setSelectedTags([]);
  };

  const activeFilterCount =
    selectedMetals.length +
    selectedCuts.length +
    selectedSettings.length +
    selectedTags.length +
    (searchQuery.trim() ? 1 : 0);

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
      <div className="flex flex-wrap gap-2 mb-8">
        {subCategories.map((sc) => {
          const isCurrent =
            (sc.slug === 'all' && category === 'all') ||
            (activeCategory && sc.slug === activeCategory.slug) ||
            category.toLowerCase() === sc.slug.toLowerCase();
          return (
            <Link
              key={sc.href}
              to={sc.href}
              className="px-4 py-2 text-[0.7rem] tracking-widest uppercase font-mono transition-all border"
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
          className="mb-8 p-6 grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-8 border-b"
          style={{ borderColor: 'var(--color-hairline)', backgroundColor: 'var(--color-ivory)' }}
        >
          {showJewelryFilters && (
            <>
              <div>
                <p className="section-label mb-3">Metal Color</p>
                <div className="flex flex-col gap-2">
                  {METAL_FILTERS.map((f) => (
                    <FilterCheckbox
                      key={f.value}
                      label={f.label}
                      checked={selectedMetals.includes(f.value)}
                      onClick={() => toggleFilter(selectedMetals, setSelectedMetals, f.value)}
                    />
                  ))}
                </div>
              </div>
              <div>
                <p className="section-label mb-3">Stone Shape</p>
                <div className="flex flex-col gap-2">
                  {CUT_FILTERS.map((f) => (
                    <FilterCheckbox
                      key={f.value}
                      label={f.label}
                      checked={selectedCuts.includes(f.value)}
                      onClick={() => toggleFilter(selectedCuts, setSelectedCuts, f.value)}
                    />
                  ))}
                </div>
              </div>
              <div>
                <p className="section-label mb-3">Setting Style</p>
                <div className="flex flex-col gap-2">
                  {SETTING_FILTERS.map((f) => (
                    <FilterCheckbox
                      key={f.value}
                      label={f.label}
                      checked={selectedSettings.includes(f.value)}
                      onClick={() => toggleFilter(selectedSettings, setSelectedSettings, f.value)}
                    />
                  ))}
                </div>
              </div>
            </>
          )}

          {availableTags.length > 0 && (
            <div>
              <p className="section-label mb-3">Tags &amp; Collections</p>
              <div className="flex flex-wrap gap-2">
                {availableTags.map((tag) => {
                  const active = selectedTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      onClick={() => toggleFilter(selectedTags, setSelectedTags, tag)}
                      className="px-3 py-1.5 text-[0.65rem] tracking-widest uppercase font-mono border transition-colors"
                      style={{
                        borderColor: active ? 'var(--color-espresso)' : 'var(--color-hairline)',
                        backgroundColor: active ? 'var(--color-espresso)' : 'transparent',
                        color: active ? 'var(--color-ivory)' : 'var(--color-espresso)',
                      }}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {!showJewelryFilters && availableTags.length === 0 && (
            <div className="md:col-span-3 text-xs" style={{ color: 'var(--color-stone)' }}>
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
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} currency={currency} />
          ))}
        </div>
      )}
    </div>
  );
}

function FilterCheckbox({ label, checked, onClick }: { label: string; checked: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-2 text-sm text-left transition-opacity hover:opacity-70"
      style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-espresso)' }}
    >
      <div
        className="w-4 h-4 border flex items-center justify-center"
        style={{
          borderColor: checked ? 'var(--color-espresso)' : 'var(--color-hairline)',
          backgroundColor: checked ? 'var(--color-espresso)' : 'transparent',
        }}
      >
        {checked && <X size={8} color="white" />}
      </div>
      {label}
    </button>
  );
}

// ─── Product Card ────────────────────────────────────────────
function ProductCard({ product, currency }: { product: JewelryProduct; currency: string }) {
  const [hovered, setHovered] = useState(false);
  const [selectedMetal, setSelectedMetal] = useState<MetalColor>(
    product.defaultConfig?.metalColor ?? 'YG'
  );

  const isConfigurable = product.isConfigurable !== false;
  const productHref = isConfigurable ? `/configure/${product.slug}` : `/products/${product.slug}`;
  const displayPrice = Number(product.price ?? product.baseCraftsmanshipFee ?? 0);
  const { hasDiscount, discountPercent } = getDiscountInfo(displayPrice, product.compareAtPrice);

  const metalSwatchColors: Record<MetalColor, string> = {
    YG: '#C5A848',
    WG: '#D0D0D0',
    RG: '#C57848',
    PT: '#A0A0B0',
  };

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
      <div
        className="aspect-square relative overflow-hidden flex items-center justify-center"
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

        {/* Customize / View overlay on hover */}
        <div
          className="absolute inset-0 flex items-end justify-center pb-4 transition-opacity"
          style={{ opacity: hovered ? 1 : 0 }}
        >
          <Link
            to={productHref}
            className="px-6 py-2.5 text-[0.65rem] tracking-widest uppercase font-mono transition-all"
            style={{ backgroundColor: 'var(--color-espresso)', color: 'var(--color-ivory)' }}
          >
            {isConfigurable ? 'Customize' : 'View Product'}
          </Link>
        </div>
      </div>

      {/* Info */}
      <div className="p-4">
        {/* Metal swatches (jewelry only) */}
        {product.availableMetalColors.length > 0 && (
          <div className="flex gap-2 mb-3">
            {product.availableMetalColors.slice(0, 4).map((mc) => (
              <button
                key={mc}
                onClick={() => setSelectedMetal(mc)}
                title={METAL_COLOR_LABELS[mc]}
                className="w-4 h-4 rounded-full transition-transform hover:scale-110"
                style={{
                  backgroundColor: metalSwatchColors[mc],
                  border: `2px solid ${selectedMetal === mc ? 'var(--color-espresso)' : 'transparent'}`,
                  outline: selectedMetal === mc ? '1px solid var(--color-hairline)' : 'none',
                  outlineOffset: '2px',
                }}
              />
            ))}
          </div>
        )}

        <Link to={productHref}>
          <p style={{ fontFamily: 'var(--font-serif)', fontSize: '1.05rem', color: 'var(--color-espresso)', fontWeight: 300 }}>
            {product.name}
          </p>
        </Link>
        <p className="text-xs mt-1 line-clamp-2" style={{ color: 'var(--color-stone)', fontFamily: 'var(--font-sans)' }}>
          {product.shortDescription}
        </p>

        {/* SKU badge */}
        {isConfigurable && product.defaultConfig?.setting && product.defaultConfig?.cut ? (
          <div className="sku-badge mt-2">
            {product.category}-{product.style}-{product.defaultConfig.setting}-{product.defaultConfig.cut}
          </div>
        ) : product.sku ? (
          <div className="sku-badge mt-2">{product.sku}</div>
        ) : null}

        <div className="mt-3 space-y-2">
          <PriceDisplay
            price={displayPrice}
            compareAtPrice={product.compareAtPrice}
            currency={currency as any}
            prefix={isConfigurable ? 'From ' : ''}
            size="card"
          />
          <Link
            to={productHref}
            className="inline-flex text-[0.65rem] tracking-widest uppercase font-mono transition-opacity hover:opacity-60"
            style={{ color: 'var(--color-champagne-dark)' }}
          >
            {isConfigurable ? 'Configure →' : 'Explore →'}
          </Link>
        </div>
      </div>
    </div>
  );
}
