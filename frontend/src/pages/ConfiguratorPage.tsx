import { useState, useEffect, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ShoppingBag,
  Check,
  Plus,
  Minus,
  PackageCheck,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from 'lucide-react';
import ProductImage from '../components/common/ProductImage';
import PriceDisplay from '../components/common/PriceDisplay';
import ProductDescriptionCard from '../components/common/ProductDescriptionCard';
import { getProductGalleryImages } from '../utils/productImages';
import { productsApi } from '../services/api';
import { useJewelryStore } from '../store/useJewelryStore';
import type { JewelryConfig, JewelryProduct, ProductOption } from '../types/jewelry';

export default function ConfiguratorPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const { addToCart, currency, catalog, categories, authUser } = useJewelryStore();
  const isAdmin = authUser?.role === 'admin';

  const [fetchedProduct, setFetchedProduct] = useState<JewelryProduct | null>(null);
  const [loadingProduct, setLoadingProduct] = useState(false);

  const product = useMemo(() => {
    const fromStore = catalog.find((p) => p.slug === slug || p.id === slug);
    if (fromStore) return fromStore;
    if (fetchedProduct && (fetchedProduct.slug === slug || fetchedProduct.id === slug)) {
      return fetchedProduct;
    }
    return undefined;
  }, [catalog, fetchedProduct, slug]);

  useEffect(() => {
    if (!product && slug) {
      setLoadingProduct(true);
      productsApi
        .getBySlug(slug)
        .then((res) => {
          if (res) setFetchedProduct(res);
        })
        .catch(() => {})
        .finally(() => setLoadingProduct(false));
    }
  }, [product, slug]);

  const [quantity, setQuantity] = useState(1);
  const [giftNote, setGiftNote] = useState('');
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});
  const [optionErrors, setOptionErrors] = useState<Record<string, string>>({});
  const [addedFeedback, setAddedFeedback] = useState(false);
  const [activeImageIdx, setActiveImageIdx] = useState(0);

  useEffect(() => {
    setQuantity(1);
    setGiftNote('');
    setSelectedOptions({});
    setOptionErrors({});
    setActiveImageIdx(0);
  }, [slug]);

  const categoryObj = useMemo(() => {
    if (!product) return null;
    return (
      categories.find(
        (c) =>
          c.id === product.categoryId ||
          c.code.toUpperCase() === product.category.toUpperCase()
      ) ?? null
    );
  }, [categories, product]);

  const categoryName = categoryObj?.name ?? product?.categoryRef?.name ?? product?.category ?? 'Collection';
  const categorySlug = categoryObj?.slug ?? product?.categoryRef?.slug ?? 'all';
  const customOptions: ProductOption[] = Array.isArray(product?.customOptions)
    ? product!.customOptions!
    : [];
  const galleryImages = useMemo(() => getProductGalleryImages(product), [product]);

  if (loadingProduct && !product) {
    return (
      <div className="max-w-screen-xl mx-auto px-4 md:px-8 py-24 text-center">
        <p className="section-label">Loading product...</p>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="max-w-screen-xl mx-auto px-4 md:px-8 py-24 text-center space-y-4">
        <h1 className="text-3xl font-medium" style={{ color: 'var(--color-espresso)' }}>
          Product not found
        </h1>
        <p className="text-sm" style={{ color: 'var(--color-stone)' }}>
          This item may have been removed or moved to another category.
        </p>
        <Link
          to="/collections/all"
          className="inline-flex px-6 py-3 rounded-lg text-xs font-mono uppercase tracking-widest"
          style={{ backgroundColor: 'var(--color-espresso)', color: 'var(--color-ivory)' }}
        >
          Browse All Products
        </Link>
      </div>
    );
  }

  const handleOptionChange = (optionName: string, value: string) => {
    setSelectedOptions((prev) => ({ ...prev, [optionName]: value }));
    if (optionErrors[optionName]) {
      setOptionErrors((prev) => {
        const copy = { ...prev };
        delete copy[optionName];
        return copy;
      });
    }
  };

  const handleAddToCart = () => {
    if (customOptions.length > 0) {
      const nextErrors: Record<string, string> = {};
      for (const opt of customOptions) {
        if (opt.required && !(selectedOptions[opt.name] ?? '').trim()) {
          nextErrors[opt.name] = `Please ${opt.type === 'text' ? 'enter' : 'select'} ${opt.name}.`;
        }
      }
      if (Object.keys(nextErrors).length > 0) {
        setOptionErrors(nextErrors);
        return;
      }
    }

    const itemConfig: JewelryConfig = {
      ...(product.defaultConfig ?? {
        category: product.category,
        style: 'STD',
        setting: 'BEZ',
        cut: 'RND',
        caratWeight: 0,
        metalPurity: '18K',
        metalColor: 'YG',
        stone: 'WLD',
        orientation: 'NS',
        stoneCount: 0,
      }),
      quantity,
      engraving: giftNote.trim() || undefined,
    };

    const ok = addToCart(product.id, itemConfig, selectedOptions);
    if (!ok) return;
    setAddedFeedback(true);
    setTimeout(() => setAddedFeedback(false), 2000);
  };

  const unitPrice = Number(product.price ?? product.baseCraftsmanshipFee ?? 0);
  const totalPrice = unitPrice * quantity;
  const specEntries = product.specifications
    ? Object.entries(product.specifications).filter(([, v]) => String(v ?? '').trim() !== '')
    : [];

  return (
    <div className="max-w-screen-xl mx-auto px-4 md:px-8 py-8 animate-fade-up">
      {/* Breadcrumb */}
      <nav
        className="flex flex-wrap items-center gap-2 mb-6 section-label"
        style={{ color: 'var(--color-stone)' }}
      >
        <Link to="/" className="hover:opacity-60 transition-opacity">Home</Link>
        <span>/</span>
        <Link to={`/collections/${categorySlug}`} className="hover:opacity-60 transition-opacity">
          {categoryName}
        </Link>
        <span>/</span>
        <span className="truncate max-w-[180px] sm:max-w-none" style={{ color: 'var(--color-espresso)' }}>
          {product.name}
        </span>
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8 xl:gap-12 items-start">
        {/* Left: Sticky Full-Bleed Multi-Image Gallery */}
        <div className="lg:sticky lg:top-24 self-start w-full min-w-0">
          <ProductImageGallery
            images={galleryImages}
            activeIdx={activeImageIdx}
            onSelectIdx={setActiveImageIdx}
            productName={product.name}
            categoryName={categoryName}
            placeholderColor={product.imagePlaceholderColor}
            isNew={product.isNew}
            isBestseller={product.isBestseller}
          />
        </div>

        {/* Right: Product Details & Add to Bag */}
        <div className="space-y-6 min-w-0">
          <div className="space-y-4">
            <div className="flex items-center flex-wrap gap-2">
              <span
                className="px-2.5 py-1 rounded-full text-[0.62rem] font-mono uppercase tracking-[0.14em]"
                style={{
                  backgroundColor: 'rgba(197,168,128,0.16)',
                  color: '#8A6F45',
                }}
              >
                {categoryName}
              </span>
              {product.isBestseller && (
                <span
                  className="px-2.5 py-1 rounded-full text-[0.62rem] font-semibold uppercase tracking-wider"
                  style={{ backgroundColor: '#141413', color: '#C5A880' }}
                >
                  ★ Trending Pick
                </span>
              )}
              {product.isNew && (
                <span
                  className="px-2.5 py-1 rounded-full text-[0.62rem] font-semibold uppercase tracking-wider"
                  style={{ backgroundColor: '#E8F7EE', color: '#157A43' }}
                >
                  New Drop
                </span>
              )}
            </div>

            <h1
              className="text-2xl sm:text-3xl leading-snug tracking-tight font-medium"
              style={{ color: 'var(--color-espresso)' }}
            >
              {product.name}
            </h1>

            <PriceDisplay
              price={unitPrice}
              compareAtPrice={product.compareAtPrice}
              currency={currency}
              size="detail"
              showBnpl
              showSavingsBar
            />

            {product.sku && (
              <div className="sku-badge">{product.sku}</div>
            )}

            <ProductDescriptionCard
              description={product.shortDescription}
              categoryName={categoryName}
            />
          </div>

          {product.stockQuantity !== null && product.stockQuantity !== undefined && (
            <div
              className="flex items-center gap-2 text-xs font-mono"
              style={{ color: product.stockQuantity > 0 ? '#157A43' : '#CC2244' }}
            >
              <PackageCheck size={14} />
              {product.stockQuantity > 0
                ? `In stock (${product.stockQuantity} available)`
                : 'Currently out of stock'}
            </div>
          )}

          {/* Return Eligibility Badge */}
          <div
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium"
            style={{
              backgroundColor: product.isReturnable ? '#F0FBF4' : '#FAF9F6',
              borderColor: product.isReturnable ? '#BCE5CC' : 'var(--color-hairline)',
              color: product.isReturnable ? '#146C3B' : 'var(--color-stone)',
            }}
          >
            <RotateCcw size={13} />
            {product.isReturnable
              ? 'Return option available — pickup partner contacts you in 4–5 days'
              : 'Non-returnable item'}
          </div>

          {/* Customer-Selectable Options */}
          {customOptions.length > 0 && (
            <ProductOptionsSection
              options={customOptions}
              selectedOptions={selectedOptions}
              errors={optionErrors}
              onChange={handleOptionChange}
            />
          )}

          {/* Specifications */}
          {specEntries.length > 0 && (
            <div className="border-t pt-6" style={{ borderColor: 'var(--color-hairline)' }}>
              <p className="section-label mb-3">Product Details</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {specEntries.map(([key, val]) => (
                  <div
                    key={key}
                    className="p-3 rounded-lg border"
                    style={{ borderColor: 'var(--color-hairline)', backgroundColor: '#FAF9F6' }}
                  >
                    <p className="section-label mb-0.5">{key}</p>
                    <p className="text-sm font-medium" style={{ color: 'var(--color-espresso)' }}>
                      {val}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Quantity & Gift Note */}
          <div className="border-t pt-6 space-y-5" style={{ borderColor: 'var(--color-hairline)' }}>
            <div>
              <p className="section-label mb-2.5">Quantity</p>
              <div className="inline-flex items-center rounded-lg border overflow-hidden" style={{ borderColor: 'var(--color-hairline)' }}>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="w-10 h-10 flex items-center justify-center hover:bg-[var(--color-ivory)] transition-colors"
                  aria-label="Decrease quantity"
                >
                  <Minus size={14} />
                </button>
                <span className="w-12 text-center font-mono text-sm">{quantity}</span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => q + 1)}
                  className="w-10 h-10 flex items-center justify-center hover:bg-[var(--color-ivory)] transition-colors"
                  aria-label="Increase quantity"
                >
                  <Plus size={14} />
                </button>
              </div>
            </div>

            <div>
              <p className="section-label mb-2">Gift Note / Custom Request (optional)</p>
              <input
                type="text"
                maxLength={120}
                placeholder="Add a gift note, color preference, or packaging request..."
                className="input-underline"
                value={giftNote}
                onChange={(e) => setGiftNote(e.target.value)}
              />
            </div>

            {product.tags && product.tags.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {product.tags.map((tag) => (
                  <span key={tag} className="sku-badge rounded-full px-2.5">
                    #{tag}
                  </span>
                ))}
              </div>
            )}

            {Object.keys(optionErrors).length > 0 && (
              <div
                className="p-3 rounded-lg border text-xs font-mono flex items-center gap-2"
                style={{ borderColor: '#CC2244', color: '#CC2244', backgroundColor: 'rgba(204,34,68,0.06)' }}
              >
                <AlertCircle size={14} />
                <span>Please complete the required options above before adding to bag.</span>
              </div>
            )}

            {isAdmin && (
              <div
                className="p-3 rounded-lg border text-xs font-mono flex items-center gap-2"
                style={{ borderColor: '#C5A880', color: '#7D5C25', backgroundColor: 'rgba(197,168,128,0.12)' }}
              >
                <AlertCircle size={14} />
                <span>Admin preview mode — switch to a customer account to add items and place orders.</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleAddToCart}
              disabled={product.stockQuantity === 0 || isAdmin}
              className="w-full rounded-xl flex items-center justify-center gap-2 px-6 py-4 text-[0.75rem] tracking-[0.15em] uppercase font-mono transition-all hover:opacity-90 active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed shadow-md"
              style={{ backgroundColor: 'var(--color-espresso)', color: 'var(--color-ivory)' }}
            >
              <ShoppingBag size={15} />
              {isAdmin
                ? 'Admin Cannot Place Orders'
                : addedFeedback
                  ? 'Added to Bag!'
                  : `Add to Bag — ₹${totalPrice.toLocaleString('en-IN')}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Full-Bleed Multi-Image Product Gallery ───────────────────
function ProductImageGallery({
  images,
  activeIdx,
  onSelectIdx,
  productName,
  categoryName,
  placeholderColor,
  isNew,
  isBestseller,
}: {
  images: { label: string; url: string }[];
  activeIdx: number;
  onSelectIdx: (idx: number) => void;
  productName: string;
  categoryName: string;
  placeholderColor: string;
  isNew?: boolean;
  isBestseller?: boolean;
}) {
  const safeIdx = activeIdx < images.length ? activeIdx : 0;
  const activeUrl = images[safeIdx]?.url;

  return (
    <div className="flex flex-col-reverse sm:flex-row gap-3 items-start w-full min-w-0">
      {images.length > 1 && (
        <div className="flex sm:flex-col gap-2.5 overflow-x-auto sm:overflow-y-auto sm:max-h-[540px] w-full sm:w-auto max-w-full no-scrollbar flex-shrink-0 pb-1 sm:pb-0">
          {images.map((img, idx) => {
            const isActive = safeIdx === idx;
            return (
              <button
                key={`${img.url}-${idx}`}
                type="button"
                onClick={() => onSelectIdx(idx)}
                onMouseEnter={() => onSelectIdx(idx)}
                className="w-16 h-16 sm:w-[74px] sm:h-[74px] flex-shrink-0 border rounded-lg overflow-hidden bg-white transition-all flex items-center justify-center"
                style={{
                  borderColor: isActive ? 'var(--color-espresso)' : 'var(--color-hairline)',
                  boxShadow: isActive ? '0 0 0 1.5px var(--color-espresso)' : 'none',
                }}
                aria-label={`View ${img.label}`}
              >
                <ProductImage
                  src={img.url}
                  alt={`${productName} ${img.label}`}
                  className="w-full h-full object-cover"
                  fallback={<div className="w-full h-full" style={{ backgroundColor: placeholderColor + '35' }} />}
                />
              </button>
            );
          })}
        </div>
      )}

      <div
        className="flex-1 w-full aspect-square rounded-2xl flex items-center justify-center overflow-hidden border relative"
        style={{
          backgroundColor: activeUrl ? '#FAF9F6' : placeholderColor + '18',
          borderColor: 'var(--color-hairline)',
        }}
      >
        <ProductImage
          src={activeUrl}
          alt={productName}
          className="w-full h-full object-cover"
          fallback={
            <div className="flex flex-col items-center gap-4 p-8 text-center">
              <div
                className="w-32 h-32 rounded-full"
                style={{ backgroundColor: placeholderColor + '55' }}
              />
              <span className="section-label" style={{ color: 'var(--color-stone)' }}>
                {categoryName}
              </span>
            </div>
          }
        />

        <div className="absolute top-3.5 left-3.5 flex gap-2 z-10">
          {isNew && (
            <span className="px-2.5 py-1 rounded-full text-[0.62rem] font-semibold uppercase tracking-wider shadow-sm" style={{ backgroundColor: 'var(--color-espresso)', color: 'var(--color-ivory)' }}>
              New Drop
            </span>
          )}
          {isBestseller && (
            <span className="px-2.5 py-1 rounded-full text-[0.62rem] font-semibold uppercase tracking-wider shadow-sm" style={{ backgroundColor: 'var(--color-champagne)', color: 'var(--color-espresso)' }}>
              Bestseller
            </span>
          )}
        </div>

        {images.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => onSelectIdx((safeIdx - 1 + images.length) % images.length)}
              className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center border bg-white/90 hover:bg-white transition-all shadow-md"
              style={{ borderColor: 'var(--color-hairline)', color: 'var(--color-espresso)' }}
              aria-label="Previous image"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              onClick={() => onSelectIdx((safeIdx + 1) % images.length)}
              className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center border bg-white/90 hover:bg-white transition-all shadow-md"
              style={{ borderColor: 'var(--color-hairline)', color: 'var(--color-espresso)' }}
              aria-label="Next image"
            >
              <ChevronRight size={16} />
            </button>
            <span
              className="absolute bottom-3.5 right-3.5 px-2.5 py-1 rounded-full text-[0.65rem] font-mono border bg-white/90 shadow-sm"
              style={{ borderColor: 'var(--color-hairline)', color: 'var(--color-espresso)' }}
            >
              {safeIdx + 1} / {images.length}
            </span>
          </>
        )}
      </div>
    </div>
  );
}

// ─── Customer-Selectable Product Options ──────────────────────
function ProductOptionsSection({
  options,
  selectedOptions,
  errors,
  onChange,
}: {
  options: ProductOption[];
  selectedOptions: Record<string, string>;
  errors: Record<string, string>;
  onChange: (optionName: string, value: string) => void;
}) {
  return (
    <div className="border-t pt-6 space-y-5" style={{ borderColor: 'var(--color-hairline)' }}>
      <p className="section-label">OPTIONS</p>
      {options.map((opt) => {
        const val = selectedOptions[opt.name] ?? '';
        const err = errors[opt.name];

        return (
          <div key={opt.id}>
            <div className="flex items-center justify-between mb-2">
              <label
                className="text-xs font-mono tracking-wider uppercase"
                style={{ color: 'var(--color-espresso)' }}
              >
                {opt.name}
                {opt.required && (
                  <span className="ml-1.5 text-[0.65rem]" style={{ color: '#CC2244' }}>
                    * Required
                  </span>
                )}
              </label>
              {!opt.required && (
                <span className="text-[0.62rem] font-mono" style={{ color: 'var(--color-stone)' }}>
                  Optional
                </span>
              )}
            </div>

            {opt.type === 'dropdown' && (
              <select
                value={val}
                onChange={(e) => onChange(opt.name, e.target.value)}
                aria-label={opt.name}
                className="w-full px-3 py-2.5 rounded-lg text-sm border bg-white outline-none transition-colors"
                style={{
                  borderColor: err ? '#CC2244' : 'var(--color-hairline)',
                  color: 'var(--color-espresso)',
                }}
              >
                <option value="">Select {opt.name}...</option>
                {(opt.choices ?? []).map((choice) => (
                  <option key={choice} value={choice}>
                    {choice}
                  </option>
                ))}
              </select>
            )}

            {opt.type === 'pills' && (
              <div className="flex flex-wrap gap-2">
                {(opt.choices ?? []).map((choice) => {
                  const selected = val === choice;
                  return (
                    <button
                      key={choice}
                      type="button"
                      onClick={() => onChange(opt.name, choice)}
                      className="px-4 py-2 rounded-full text-xs font-medium border transition-all flex items-center gap-1.5"
                      style={{
                        borderColor: selected ? 'var(--color-espresso)' : err ? '#CC2244' : 'var(--color-hairline)',
                        backgroundColor: selected ? 'var(--color-espresso)' : '#FFFFFF',
                        color: selected ? 'var(--color-ivory)' : 'var(--color-espresso)',
                      }}
                    >
                      {selected && <Check size={12} />}
                      {choice}
                    </button>
                  );
                })}
              </div>
            )}

            {opt.type === 'text' && (
              <input
                type="text"
                value={val}
                onChange={(e) => onChange(opt.name, e.target.value)}
                placeholder={opt.placeholder || `Enter ${opt.name.toLowerCase()}...`}
                className="input-underline"
                style={{ borderColor: err ? '#CC2244' : undefined }}
              />
            )}

            {err && (
              <p className="mt-1.5 text-xs font-mono" style={{ color: '#CC2244' }}>
                {err}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
