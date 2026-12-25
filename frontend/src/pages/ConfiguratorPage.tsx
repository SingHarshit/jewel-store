import { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { ShoppingBag, Bookmark, Info, X, Check, Plus, Minus, PackageCheck, AlertCircle, ChevronLeft, ChevronRight } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import JewelryViewport from '../components/configurator/JewelryViewport';
import ProductImage from '../components/common/ProductImage';
import PriceDisplay from '../components/common/PriceDisplay';
import ProductDescriptionCard from '../components/common/ProductDescriptionCard';
import { getProductGalleryImages } from '../utils/productImages';
import { productsApi } from '../services/api';
import {
  decodeSkuToConfig,
  encodeSkuFromConfig,
  METAL_PURITY_LABELS,
  METAL_COLOR_LABELS,
  STONE_LABELS,
  CUT_LABELS,
  SETTING_LABELS,
  CATEGORY_LABELS,
} from '../utils/skuEngine';
import {
  formatPrice,
  formatBNPL,
  estimatedCompletionDate,
  CURRENCY_RATES,
} from '../utils/pricingEngine';
import { calculatePriceUSDWithRates, useJewelryStore } from '../store/useJewelryStore';
import type {
  JewelryConfig,
  JewelryProduct,
  ProductOption,
  MetalPurity,
  MetalColor,
  StoneType,
  Orientation,
  ViewMode,
} from '../types/jewelry';

// ─── Ring sizes (UK + US) ────────────────────────────────────
const RING_SIZES = ['D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T'];
const CHAIN_LENGTHS = [16, 18, 20, 22, 24];

// ─── Metal config ─────────────────────────────────────────────
const METAL_PURITIES: MetalPurity[] = ['9K', '14K', '18K', 'PT950'];
const METAL_COLORS: MetalColor[] = ['YG', 'WG', 'RG', 'PT'];

const METAL_SWATCH: Record<MetalColor, [string, string]> = {
  YG: ['#E8C97A', '#C5A848'],
  WG: ['#EFEFEF', '#C8C8C8'],
  RG: ['#E8A87A', '#C57848'],
  PT: ['#E0E0F0', '#B0B0D0'],
};

// ─── Stone types & cuts ───────────────────────────────────────
const STONE_COLORS_UI: Record<StoneType, string> = {
  WLD: '#E8E8F8',
  NTD: '#FFFFF0',
  SAP: '#3A6DBF',
  EMR: '#2D8A5A',
  RBY: '#CC2244',
  AQM: '#6AC8E8',
  MRG: '#E890B0',
  OPA: '#E8D0F8',
};

const FALLBACK_CONFIG: JewelryConfig = {
  category: 'RG',
  style: '5S',
  setting: 'CLW',
  cut: 'OV',
  caratWeight: 1.0,
  metalPurity: '18K',
  metalColor: 'YG',
  stone: 'WLD',
  orientation: 'NS',
  stoneCount: 1,
  quantity: 1,
};

// ─── Auth-gate Save modal (shown to guests) ───────────────────
function AuthGateSaveModal({ sku, onClose }: { sku: string; onClose: () => void }) {
  const { openAuthModal } = useJewelryStore();
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ backgroundColor: 'rgba(20,20,19,0.6)' }}>
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-sm p-8 relative"
        style={{ backgroundColor: 'var(--color-alabaster)', border: '1px solid var(--color-hairline)' }}
      >
        <button onClick={onClose} className="absolute top-4 right-4 opacity-40 hover:opacity-100"><X size={18} /></button>
        <p className="section-label mb-2" style={{ color: 'var(--color-champagne)' }}>Save Configuration</p>
        <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.8rem', fontWeight: 300, color: 'var(--color-espresso)' }}>
          Sign in to Archive This Design
        </h3>
        <p className="text-sm mt-3 mb-2 leading-relaxed" style={{ color: 'var(--color-stone)' }}>
          Sign in or create an account to save configuration
        </p>
        <div className="sku-badge mb-6">{sku}</div>
        <p className="text-xs mb-6" style={{ color: 'var(--color-stone)' }}>
          Your design will be automatically saved to your personal archive the moment you sign in.
        </p>
        <button
          onClick={() => { onClose(); openAuthModal('login'); }}
          className="w-full py-3 text-[0.7rem] tracking-widest uppercase font-mono mb-2"
          style={{ backgroundColor: 'var(--color-espresso)', color: 'var(--color-ivory)' }}
        >
          Sign In to Save
        </button>
        <button
          onClick={() => { onClose(); openAuthModal('register'); }}
          className="w-full py-2.5 text-[0.65rem] tracking-widest uppercase font-mono border transition-all hover:border-[var(--color-espresso)]"
          style={{ borderColor: 'var(--color-hairline)', color: 'var(--color-espresso)' }}
        >
          Create Account
        </button>
      </motion.div>
    </div>
  );
}

// ─── Size kit modal ───────────────────────────────────────────
function SizingKitModal({ onClose, onAddToCart }: { onClose: () => void; onAddToCart: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ backgroundColor: 'rgba(20,20,19,0.6)' }}>
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-md p-8 relative"
        style={{ backgroundColor: 'var(--color-alabaster)', border: '1px solid var(--color-hairline)' }}
      >
        <button onClick={onClose} className="absolute top-4 right-4 opacity-40 hover:opacity-100"><X size={18} /></button>
        <p className="section-label mb-2" style={{ color: 'var(--color-champagne)' }}>Find Your Perfect Size</p>
        <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.8rem', fontWeight: 300, color: 'var(--color-espresso)' }}>
          Heliora Ring Sizing Kit
        </h3>
        <p className="text-sm mt-3 mb-6 leading-relaxed" style={{ color: 'var(--color-stone)' }}>
          Our precision aluminium sizer set includes 12 half-size rings from D to T (UK sizing).
          The ₹19 is fully redeemable as a store credit on any ring purchase — essentially free.
        </p>
        <ul className="space-y-2 mb-6">
          {['12 precision half-sizes (D–T UK)', 'Comfortable aluminium', '₹19 fully redeemable as credit', 'Free standard shipping'].map((item) => (
            <li key={item} className="flex items-center gap-2 text-sm" style={{ color: 'var(--color-espresso)' }}>
              <Check size={14} style={{ color: 'var(--color-champagne)' }} />
              {item}
            </li>
          ))}
        </ul>
        <button
          onClick={onAddToCart}
          className="w-full py-3 text-[0.7rem] tracking-widest uppercase font-mono"
          style={{ backgroundColor: 'var(--color-espresso)', color: 'var(--color-ivory)' }}
        >
          Add Sizing Kit — ₹19
        </button>
      </motion.div>
    </div>
  );
}

export default function ConfiguratorPage() {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const {
    currency,
    addToCart,
    saveDesign,
    isAuthenticated,
    authUser,
    catalog,
    categories,
    pricingRates,
  } = useJewelryStore();

  const storeProduct = useMemo(() => {
    if (!slug) return catalog[0];
    return catalog.find((p) => p.slug === slug || p.id === slug);
  }, [catalog, slug]);

  const [fetchedProduct, setFetchedProduct] = useState<JewelryProduct | null>(null);
  const [loadingProduct, setLoadingProduct] = useState(false);

  useEffect(() => {
    if (!storeProduct && slug) {
      setLoadingProduct(true);
      productsApi
        .getBySlug(slug)
        .then((p) => setFetchedProduct(p))
        .catch(() => setFetchedProduct(null))
        .finally(() => setLoadingProduct(false));
    } else {
      setFetchedProduct(null);
    }
  }, [storeProduct, slug]);

  const product = storeProduct ?? fetchedProduct;

  const productCategory = useMemo(() => {
    if (!product) return null;
    if (product.categoryRef) return product.categoryRef;
    return (
      categories.find(
        (c) =>
          c.id === product.categoryId ||
          c.code.toUpperCase() === product.category.toUpperCase() ||
          c.slug.toLowerCase() === product.category.toLowerCase()
      ) ?? null
    );
  }, [product, categories]);

  const isConfigurable = useMemo(() => {
    if (!product) return false;
    if (product.isConfigurable !== undefined) return product.isConfigurable;
    return productCategory ? productCategory.supportsConfigurator : true;
  }, [product, productCategory]);

  // Build initial config from URL SKU param or product default
  const initConfig = useCallback((): JewelryConfig => {
    const base = { ...FALLBACK_CONFIG, ...(product?.defaultConfig ?? {}) };
    if (product) {
      base.category = product.category;
      base.style = product.style || 'STD';
    }
    const skuParam = searchParams.get('sku');
    if (skuParam && product) {
      const decoded = decodeSkuToConfig(skuParam);
      if (decoded) return { ...base, ...decoded };
    }
    return base;
  }, [product, searchParams]);

  const [config, setConfig] = useState<JewelryConfig>(initConfig);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});
  const [optionErrors, setOptionErrors] = useState<Record<string, string>>({});
  const [viewMode, setViewMode] = useState<ViewMode>('front');
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [configurableMediaMode, setConfigurableMediaMode] = useState<'photo' | 'live'>('live');
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [showSizingKit, setShowSizingKit] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [addedFeedback, setAddedFeedback] = useState(false);

  const galleryImages = useMemo(() => getProductGalleryImages(product), [product]);
  const customOptions = useMemo(
    () => (Array.isArray(product?.customOptions) ? product.customOptions : []),
    [product]
  );

  // Re-init when slug or sku changes
  useEffect(() => {
    setConfig(initConfig());
    setSelectedOptions({});
    setOptionErrors({});
    setActiveImageIdx(0);
    setConfigurableMediaMode(galleryImages.length > 0 ? 'photo' : 'live');
  }, [initConfig, galleryImages.length]);

  if (loadingProduct) {
    return (
      <div className="max-w-screen-xl mx-auto px-8 py-20 text-center">
        <p className="section-label" style={{ color: 'var(--color-stone)' }}>Loading piece...</p>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="max-w-screen-xl mx-auto px-8 py-20 text-center">
        <p style={{ fontFamily: 'var(--font-serif)', fontSize: '2rem', color: 'var(--color-espresso)' }}>Product not found</p>
        <Link to="/collections/all" className="mt-4 inline-block section-label underline" style={{ color: 'var(--color-stone)' }}>
          Back to collection
        </Link>
      </div>
    );
  }

  const categorySlug = productCategory?.slug ?? product.category.toLowerCase();
  const categoryName = productCategory?.name ?? CATEGORY_LABELS[product.category] ?? product.category;

  const update = (patch: Partial<JewelryConfig>) => setConfig((c) => ({ ...c, ...patch }));
  const updateVisual = (patch: Partial<JewelryConfig>) => {
    setConfig((c) => ({ ...c, ...patch }));
    setConfigurableMediaMode('live');
  };

  const handleOptionChange = (optionName: string, value: string) => {
    setSelectedOptions((prev) => ({ ...prev, [optionName]: value }));
    if (value.trim()) {
      setOptionErrors((prev) => {
        if (!prev[optionName]) return prev;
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

    const ok = addToCart(product.id, config, selectedOptions);
    if (!ok) return;
    setAddedFeedback(true);
    setTimeout(() => setAddedFeedback(false), 2000);
  };

  // ── Non-configurable / Standard Product Detail View ──────────
  if (!isConfigurable) {
    const unitPriceUSD = Number(product.price ?? product.baseCraftsmanshipFee ?? 0);
    const totalPriceUSD = unitPriceUSD * (config.quantity || 1);
    const specEntries = product.specifications
      ? Object.entries(product.specifications).filter(([, v]) => String(v ?? '').trim() !== '')
      : [];

    return (
      <div className="max-w-screen-xl mx-auto px-4 md:px-8 py-8 animate-fade-up">
        {/* Breadcrumb */}
        <nav className="flex flex-wrap items-center gap-2 mb-6 section-label" style={{ color: 'var(--color-stone)' }}>
          <Link to="/collections/all" className="hover:opacity-60 transition-opacity">Collection</Link>
          <span>/</span>
          <Link to={`/collections/${categorySlug}`} className="hover:opacity-60 transition-opacity">
            {categoryName}
          </Link>
          <span>/</span>
          <span style={{ color: 'var(--color-espresso)' }}>{product.name}</span>
        </nav>

        <div className="grid lg:grid-cols-2 gap-8 xl:gap-12 items-start">
          {/* Left: Flipkart-style multi-image gallery (sticky, edge-to-edge fill) */}
          <div className="lg:sticky lg:top-24 self-start w-full">
            <FlipkartProductGallery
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
          <div className="space-y-6">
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
              </div>

              <h1
                className="text-2xl sm:text-3xl leading-snug tracking-tight"
                style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-espresso)', fontWeight: 500 }}
              >
                {product.name}
              </h1>

              <PriceDisplay
                price={unitPriceUSD}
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
              <div className="flex items-center gap-2 text-xs font-mono" style={{ color: product.stockQuantity > 0 ? '#2D8A5A' : '#CC2244' }}>
                <PackageCheck size={14} />
                {product.stockQuantity > 0
                  ? `In stock (${product.stockQuantity} available)`
                  : 'Currently out of stock'}
              </div>
            )}

            {/* Customer-Selectable Options */}
            {customOptions.length > 0 && (
              <ProductOptionsSection
                options={customOptions}
                selectedOptions={selectedOptions}
                errors={optionErrors}
                onChange={handleOptionChange}
              />
            )}

            {/* Descriptive Specifications (Read-Only) */}
            {specEntries.length > 0 && (
              <div className="border-t pt-6" style={{ borderColor: 'var(--color-hairline)' }}>
                <p className="section-label mb-4">Specifications</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {specEntries.map(([key, val]) => (
                    <div key={key} className="p-3 border" style={{ borderColor: 'var(--color-hairline)', backgroundColor: 'var(--color-ivory)' }}>
                      <p className="section-label mb-1">{key}</p>
                      <p className="text-sm" style={{ color: 'var(--color-espresso)', fontFamily: 'var(--font-sans)' }}>{val}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Quantity & Optional Note */}
            <div className="border-t pt-6 space-y-5" style={{ borderColor: 'var(--color-hairline)' }}>
              <div>
                <p className="section-label mb-3">Quantity</p>
                <div className="inline-flex items-center border" style={{ borderColor: 'var(--color-hairline)' }}>
                  <button
                    onClick={() => update({ quantity: Math.max(1, (config.quantity || 1) - 1) })}
                    className="w-10 h-10 flex items-center justify-center hover:bg-[var(--color-ivory)] transition-colors"
                    aria-label="Decrease quantity"
                  >
                    <Minus size={14} />
                  </button>
                  <span className="w-12 text-center font-mono text-sm">{config.quantity || 1}</span>
                  <button
                    onClick={() => update({ quantity: (config.quantity || 1) + 1 })}
                    className="w-10 h-10 flex items-center justify-center hover:bg-[var(--color-ivory)] transition-colors"
                    aria-label="Increase quantity"
                  >
                    <Plus size={14} />
                  </button>
                </div>
              </div>

              <div>
                <p className="section-label mb-2">Personalisation / Gift Note (optional)</p>
                <input
                  type="text"
                  maxLength={60}
                  placeholder="Optional gift note or custom instruction..."
                  className="input-underline"
                  value={config.engraving ?? ''}
                  onChange={(e) => update({ engraving: e.target.value || undefined })}
                />
              </div>

              {product.tags && product.tags.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {product.tags.map((tag) => (
                    <span key={tag} className="sku-badge">{tag}</span>
                  ))}
                </div>
              )}

              {Object.keys(optionErrors).length > 0 && (
                <div className="p-3 border text-xs font-mono flex items-center gap-2" style={{ borderColor: '#CC2244', color: '#CC2244', backgroundColor: 'rgba(204,34,68,0.06)' }}>
                  <AlertCircle size={14} />
                  <span>Please complete the required options above before adding to bag.</span>
                </div>
              )}

              <button
                onClick={handleAddToCart}
                disabled={product.stockQuantity === 0}
                className="w-full flex items-center justify-center gap-2 px-6 py-4 text-[0.75rem] tracking-[0.15em] uppercase font-mono transition-all hover:opacity-90 disabled:opacity-50"
                style={{ backgroundColor: 'var(--color-espresso)', color: 'var(--color-ivory)' }}
              >
                <ShoppingBag size={15} />
                {addedFeedback
                  ? 'Added to Bag!'
                  : `Add to Bag — ${formatPrice(totalPriceUSD, currency)}`}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── Configurable Fine Jewelry View (preserved intact) ────────
  const sku = encodeSkuFromConfig(config);
  const priceUSD = calculatePriceUSDWithRates(
    config,
    product.baseCraftsmanshipFee,
    product.metalWeightGrams,
    pricingRates
  );
  const completion = estimatedCompletionDate(config);

  const handleSaveClick = () => {
    if (isAuthenticated && authUser) {
      saveDesign(product.id, product.name, config, authUser.authorHandle);
      setSavedFeedback(true);
      setTimeout(() => setSavedFeedback(false), 2500);
    } else {
      setShowSaveModal(true);
    }
  };

  return (
    <div className="max-w-screen-xl mx-auto px-4 md:px-8 py-8 animate-fade-up">
      {/* Breadcrumb */}
      <nav className="flex items-center gap-2 mb-6 section-label" style={{ color: 'var(--color-stone)' }}>
        <Link to="/collections/all" className="hover:opacity-60 transition-opacity">Collection</Link>
        <span>/</span>
        <Link to={`/collections/${categorySlug}`} className="hover:opacity-60 transition-opacity">
          {categoryName}
        </Link>
        <span>/</span>
        <span style={{ color: 'var(--color-espresso)' }}>{product.name}</span>
      </nav>

      <div className="grid lg:grid-cols-2 gap-8 xl:gap-14">

        {/* ── LEFT: Viewport & Photos (sticky) ──────────────── */}
        <div className="lg:sticky lg:top-24 lg:self-start">
          {galleryImages.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-3">
              {galleryImages.map((img, idx) => {
                const isSelected = configurableMediaMode === 'photo' && activeImageIdx === idx;
                return (
                  <button
                    key={`${img.url}-${idx}`}
                    type="button"
                    onClick={() => {
                      setActiveImageIdx(idx);
                      setConfigurableMediaMode('photo');
                    }}
                    className="px-3 py-1.5 text-[0.62rem] tracking-widest uppercase font-mono border transition-all"
                    style={{
                      borderColor: isSelected ? 'var(--color-espresso)' : 'var(--color-hairline)',
                      backgroundColor: isSelected ? 'var(--color-espresso)' : 'var(--color-ivory)',
                      color: isSelected ? 'var(--color-ivory)' : 'var(--color-stone)',
                    }}
                  >
                    {img.label}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setConfigurableMediaMode('live')}
                className="px-3 py-1.5 text-[0.62rem] tracking-widest uppercase font-mono border transition-all"
                style={{
                  borderColor: configurableMediaMode === 'live' ? 'var(--color-espresso)' : 'var(--color-hairline)',
                  backgroundColor: configurableMediaMode === 'live' ? 'var(--color-espresso)' : 'var(--color-ivory)',
                  color: configurableMediaMode === 'live' ? 'var(--color-ivory)' : 'var(--color-stone)',
                }}
              >
                Live Parametric Preview
              </button>
            </div>
          )}

          {galleryImages.length > 0 && configurableMediaMode === 'photo' ? (
            <FlipkartProductGallery
              images={galleryImages}
              activeIdx={activeImageIdx}
              onSelectIdx={setActiveImageIdx}
              productName={product.name}
              categoryName={categoryName}
              placeholderColor={product.imagePlaceholderColor}
              isNew={product.isNew}
              isBestseller={product.isBestseller}
              fallbackNode={
                <JewelryViewport
                  config={config}
                  viewMode={viewMode}
                  onViewModeChange={(m) => { setViewMode(m); setConfigurableMediaMode('live'); }}
                />
              }
            />
          ) : (
            <JewelryViewport config={config} viewMode={viewMode} onViewModeChange={setViewMode} />
          )}

          {/* Current SKU display */}
          <div
            className="mt-4 p-3 flex items-center justify-between"
            style={{ backgroundColor: 'var(--color-ivory)', border: '1px solid var(--color-hairline)' }}
          >
            <div>
              <p className="section-label mb-0.5">Unique SKU</p>
              <p style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: 'var(--color-espresso)', letterSpacing: '0.1em' }}>
                {sku}
              </p>
            </div>
            <button
              onClick={() => navigator.clipboard?.writeText(sku)}
              className="text-[0.6rem] tracking-widest uppercase font-mono opacity-40 hover:opacity-100 transition-opacity"
              style={{ color: 'var(--color-stone)' }}
            >
              Copy
            </button>
          </div>
        </div>

        {/* ── RIGHT: Controls ─────────────────────────────── */}
        <div className="space-y-8">
          {/* Product header */}
          <div>
            <p className="section-label mb-1" style={{ color: 'var(--color-champagne)' }}>
              {categoryName}
            </p>
            <h1 style={{ fontFamily: 'var(--font-serif)', fontSize: '2.5rem', color: 'var(--color-espresso)', fontWeight: 300 }}>
              {product.name}
            </h1>
            <p className="mt-2 leading-relaxed" style={{ color: 'var(--color-stone)', fontFamily: 'var(--font-sans)', fontWeight: 300 }}>
              {product.shortDescription}
            </p>
          </div>

          {/* ─ Metal Purity ─────────────────────────────────── */}
          {product.availableMetals.length > 0 && (
            <ConfigSection title="Metal Purity">
              <div className="flex flex-wrap gap-2">
                {METAL_PURITIES.filter((p) => product.availableMetals.includes(p)).map((purity) => (
                  <button
                    key={purity}
                    onClick={() => updateVisual({ metalPurity: purity })}
                    className="px-4 py-2 text-[0.7rem] tracking-widest uppercase font-mono transition-all border"
                    style={{
                      borderColor: config.metalPurity === purity ? 'var(--color-espresso)' : 'var(--color-hairline)',
                      backgroundColor: config.metalPurity === purity ? 'var(--color-espresso)' : 'transparent',
                      color: config.metalPurity === purity ? 'var(--color-ivory)' : 'var(--color-stone)',
                    }}
                  >
                    {METAL_PURITY_LABELS[purity]}
                  </button>
                ))}
              </div>
            </ConfigSection>
          )}

          {/* ─ Metal Color ─────────────────────────────────── */}
          {product.availableMetalColors.length > 0 && (
            <ConfigSection title="Metal Color">
              <div className="flex gap-4">
                {METAL_COLORS.filter((mc) => product.availableMetalColors.includes(mc)).map((mc) => (
                  <button
                    key={mc}
                    onClick={() => updateVisual({ metalColor: mc })}
                    title={METAL_COLOR_LABELS[mc]}
                    className="flex flex-col items-center gap-2"
                  >
                    <div
                      className="w-9 h-9 rounded-full transition-transform hover:scale-110"
                      style={{
                        background: `radial-gradient(circle at 35% 35%, ${METAL_SWATCH[mc][0]}, ${METAL_SWATCH[mc][1]})`,
                        border: `3px solid ${config.metalColor === mc ? 'var(--color-espresso)' : 'transparent'}`,
                        outline: config.metalColor === mc ? '1px solid var(--color-hairline)' : 'none',
                        outlineOffset: '3px',
                      }}
                    />
                    <span
                      className="text-[0.6rem] tracking-widest uppercase font-mono"
                      style={{ color: config.metalColor === mc ? 'var(--color-espresso)' : 'var(--color-stone)' }}
                    >
                      {mc}
                    </span>
                  </button>
                ))}
              </div>
            </ConfigSection>
          )}

          {/* ─ Stone Type ──────────────────────────────────── */}
          {product.availableStones.length > 0 && (
            <ConfigSection title="Stone & Origin">
              <div className="grid grid-cols-2 gap-2">
                {product.availableStones.map((stone) => (
                  <button
                    key={stone}
                    onClick={() => updateVisual({ stone })}
                    className="flex items-center gap-3 px-3 py-2.5 border transition-all text-left"
                    style={{
                      borderColor: config.stone === stone ? 'var(--color-espresso)' : 'var(--color-hairline)',
                      backgroundColor: config.stone === stone ? 'var(--color-espresso)' : 'var(--color-ivory)',
                    }}
                  >
                    <div
                      className="w-4 h-4 rounded-full flex-shrink-0"
                      style={{ backgroundColor: STONE_COLORS_UI[stone] }}
                    />
                    <span
                      className="text-xs"
                      style={{
                        fontFamily: 'var(--font-sans)',
                        color: config.stone === stone ? 'var(--color-ivory)' : 'var(--color-espresso)',
                      }}
                    >
                      {STONE_LABELS[stone]}
                    </span>
                  </button>
                ))}
              </div>
            </ConfigSection>
          )}

          {/* ─ Stone Cut ───────────────────────────────────── */}
          {product.availableCuts.length > 0 && (
            <ConfigSection title="Stone Cut">
              <div className="flex flex-wrap gap-2">
                {product.availableCuts.map((cut) => (
                  <button
                    key={cut}
                    onClick={() => updateVisual({ cut })}
                    className="px-3 py-2 text-[0.65rem] tracking-wide uppercase font-mono border transition-all"
                    style={{
                      borderColor: config.cut === cut ? 'var(--color-espresso)' : 'var(--color-hairline)',
                      backgroundColor: config.cut === cut ? 'var(--color-espresso)' : 'transparent',
                      color: config.cut === cut ? 'var(--color-ivory)' : 'var(--color-stone)',
                    }}
                  >
                    {CUT_LABELS[cut]}
                  </button>
                ))}
              </div>
            </ConfigSection>
          )}

          {/* ─ Carat Weight ────────────────────────────────── */}
          {product.availableCaratWeights.length > 0 && (
            <ConfigSection title={`Total Carat Weight — ${(config.caratWeight ?? 1).toFixed(2)}ct`}>
              <div className="flex flex-wrap gap-2">
                {product.availableCaratWeights.map((ct) => (
                  <button
                    key={ct}
                    onClick={() => update({ caratWeight: ct })}
                    className="px-3 py-2 text-[0.65rem] tracking-wide font-mono border transition-all"
                    style={{
                      borderColor: config.caratWeight === ct ? 'var(--color-espresso)' : 'var(--color-hairline)',
                      backgroundColor: config.caratWeight === ct ? 'var(--color-espresso)' : 'transparent',
                      color: config.caratWeight === ct ? 'var(--color-ivory)' : 'var(--color-stone)',
                    }}
                  >
                    {Number(ct).toFixed(2)}ct
                  </button>
                ))}
              </div>
            </ConfigSection>
          )}

          {/* ─ Setting Style ───────────────────────────────── */}
          {product.availableSettings.length > 0 && (
            <ConfigSection title="Setting Style">
              <div className="flex flex-wrap gap-2">
                {product.availableSettings.map((setting) => (
                  <button
                    key={setting}
                    onClick={() => updateVisual({ setting })}
                    className="px-3 py-2 text-[0.65rem] tracking-wide uppercase font-mono border transition-all"
                    style={{
                      borderColor: config.setting === setting ? 'var(--color-espresso)' : 'var(--color-hairline)',
                      backgroundColor: config.setting === setting ? 'var(--color-espresso)' : 'transparent',
                      color: config.setting === setting ? 'var(--color-ivory)' : 'var(--color-stone)',
                    }}
                  >
                    {SETTING_LABELS[setting]}
                  </button>
                ))}
              </div>

              {/* Orientation (for pendants) */}
              {product.category === 'PD' && (
                <div className="mt-3">
                  <p className="section-label mb-2">Orientation</p>
                  <div className="flex gap-2">
                    {(['NS', 'EW'] as Orientation[]).map((o) => (
                      <button
                        key={o}
                        onClick={() => update({ orientation: o })}
                        className="px-4 py-2 text-[0.65rem] tracking-widest uppercase font-mono border transition-all"
                        style={{
                          borderColor: config.orientation === o ? 'var(--color-espresso)' : 'var(--color-hairline)',
                          backgroundColor: config.orientation === o ? 'var(--color-espresso)' : 'transparent',
                          color: config.orientation === o ? 'var(--color-ivory)' : 'var(--color-stone)',
                        }}
                      >
                        {o === 'NS' ? 'North–South' : 'East–West'}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </ConfigSection>
          )}

          {/* ─ Ring Size / Chain Length ─────────────────────── */}
          {product.category === 'RG' && (
            <ConfigSection title="Ring Size">
              <div className="flex flex-wrap gap-1.5">
                {RING_SIZES.map((size) => (
                  <button
                    key={size}
                    onClick={() => update({ ringSize: size })}
                    className="w-9 h-9 text-xs font-mono border transition-all"
                    style={{
                      borderColor: config.ringSize === size ? 'var(--color-espresso)' : 'var(--color-hairline)',
                      backgroundColor: config.ringSize === size ? 'var(--color-espresso)' : 'transparent',
                      color: config.ringSize === size ? 'var(--color-ivory)' : 'var(--color-stone)',
                    }}
                  >
                    {size}
                  </button>
                ))}
              </div>
              <button
                onClick={() => setShowSizingKit(true)}
                className="mt-3 flex items-center gap-2 text-[0.65rem] tracking-widest uppercase font-mono transition-opacity hover:opacity-60"
                style={{ color: 'var(--color-champagne)' }}
              >
                <Info size={12} />
                Find Your Size — ₹19 Sizing Kit (redeemable)
              </button>
            </ConfigSection>
          )}

          {(product.category === 'PD' || product.category === 'NK') && (
            <ConfigSection title="Chain Length">
              <div className="flex flex-wrap gap-2">
                {CHAIN_LENGTHS.map((len) => (
                  <button
                    key={len}
                    onClick={() => update({ chainLength: len })}
                    className="px-4 py-2 text-[0.65rem] tracking-widest font-mono border transition-all"
                    style={{
                      borderColor: config.chainLength === len ? 'var(--color-espresso)' : 'var(--color-hairline)',
                      backgroundColor: config.chainLength === len ? 'var(--color-espresso)' : 'transparent',
                      color: config.chainLength === len ? 'var(--color-ivory)' : 'var(--color-stone)',
                    }}
                  >
                    {len}"
                  </button>
                ))}
              </div>
            </ConfigSection>
          )}

          {/* ─ Customer-Selectable Options (generic options for any product) ─ */}
          {customOptions.length > 0 && (
            <ProductOptionsSection
              options={customOptions}
              selectedOptions={selectedOptions}
              errors={optionErrors}
              onChange={handleOptionChange}
            />
          )}

          {/* ─ Descriptive Specifications (if configured) ───────────────────── */}
          {product.specifications &&
            Object.entries(product.specifications).filter(([, v]) => String(v ?? '').trim() !== '').length > 0 && (
              <ConfigSection title="Specifications">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {Object.entries(product.specifications)
                    .filter(([, v]) => String(v ?? '').trim() !== '')
                    .map(([key, val]) => (
                      <div key={key} className="p-3 border" style={{ borderColor: 'var(--color-hairline)', backgroundColor: 'var(--color-ivory)' }}>
                        <p className="section-label mb-1">{key}</p>
                        <p className="text-sm" style={{ color: 'var(--color-espresso)', fontFamily: 'var(--font-sans)' }}>{val}</p>
                      </div>
                    ))}
                </div>
              </ConfigSection>
            )}

          {/* ─ Laser Engraving ─────────────────────────────── */}
          <ConfigSection title="Custom Laser Engraving (optional)">
            <input
              type="text"
              maxLength={30}
              placeholder="E.g. Always & Forever, 14.08.24, initials..."
              className="input-underline"
              value={config.engraving ?? ''}
              onChange={(e) => update({ engraving: e.target.value || undefined })}
            />
            <p className="text-xs mt-1" style={{ color: 'var(--color-stone)', fontFamily: 'var(--font-mono)' }}>
              {30 - (config.engraving?.length ?? 0)} characters remaining
            </p>
          </ConfigSection>

          {/* ─ Currency note ─────────────────────────────────── */}
          <div className="section-label" style={{ color: 'var(--color-stone)' }}>
            Prices shown in {CURRENCY_RATES.find((r) => r.code === currency)?.name ?? 'USD'}
          </div>
        </div>
      </div>

      {/* ── Sticky Bottom Summary Bar ─────────────────────── */}
      <div
        className="fixed bottom-0 left-0 right-0 z-30 px-4 md:px-8 py-4 border-t"
        style={{ backgroundColor: 'var(--color-alabaster)', borderColor: 'var(--color-hairline)', boxShadow: '0 -4px 24px rgba(0,0,0,0.08)' }}
      >
        <div className="max-w-screen-xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-baseline gap-3">
              <span style={{ fontFamily: 'var(--font-serif)', fontSize: '2rem', color: 'var(--color-espresso)', fontWeight: 300 }}>
                {formatPrice(priceUSD, currency)}
              </span>
              <span className="text-xs" style={{ color: 'var(--color-stone)', fontFamily: 'var(--font-mono)' }}>
                or 4× {formatBNPL(priceUSD, currency)}
              </span>
            </div>
            <p className="text-xs mt-0.5" style={{ color: 'var(--color-stone)', fontFamily: 'var(--font-mono)' }}>
              Est. completion: {completion}
            </p>
          </div>

          <div className="flex items-center gap-3">
            {Object.keys(optionErrors).length > 0 && (
              <span className="text-xs font-mono" style={{ color: '#CC2244' }}>
                Please complete required options above
              </span>
            )}
            <button
              onClick={handleSaveClick}
              id="configurator-save-btn"
              className="flex items-center gap-2 px-4 py-3 border text-[0.65rem] tracking-widest uppercase font-mono transition-all hover:border-[var(--color-espresso)]"
              style={{ borderColor: 'var(--color-hairline)', color: 'var(--color-espresso)' }}
            >
              <Bookmark size={14} />
              {savedFeedback ? 'Saved!' : (isAuthenticated ? 'Save Design' : 'Save to My Vault')}
            </button>
            <button
              onClick={handleAddToCart}
              className="flex items-center gap-2 px-6 py-3 text-[0.65rem] tracking-widest uppercase font-mono transition-all hover:opacity-90 active:scale-[0.99]"
              style={{ backgroundColor: 'var(--color-espresso)', color: 'var(--color-ivory)' }}
            >
              <ShoppingBag size={14} />
              {addedFeedback ? <><Check size={14} /> Added!</> : 'Add to Bag'}
            </button>
          </div>
        </div>
      </div>

      {/* Bottom spacer so content isn't hidden behind sticky bar */}
      <div className="h-24" />

      {/* Modals */}
      <AnimatePresence>
        {showSaveModal && <AuthGateSaveModal sku={sku} onClose={() => setShowSaveModal(false)} />}
        {showSizingKit && (
          <SizingKitModal
            onClose={() => setShowSizingKit(false)}
            onAddToCart={() => {
              addToCart('sizing-kit', { ...config, quantity: 1 });
              setShowSizingKit(false);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── Flipkart-style Multi-Image Product Gallery (fit-to-page) ──
function FlipkartProductGallery({
  images,
  activeIdx,
  onSelectIdx,
  productName,
  categoryName,
  placeholderColor,
  isNew,
  isBestseller,
  fallbackNode,
}: {
  images: { label: string; url: string }[];
  activeIdx: number;
  onSelectIdx: (idx: number) => void;
  productName: string;
  categoryName: string;
  placeholderColor: string;
  isNew?: boolean;
  isBestseller?: boolean;
  fallbackNode?: React.ReactNode;
}) {
  const safeIdx = activeIdx < images.length ? activeIdx : 0;
  const activeUrl = images[safeIdx]?.url;

  return (
    <div className="flex flex-col-reverse sm:flex-row gap-3 items-start w-full">
      {/* Thumbnail rail (vertical on desktop, horizontal on mobile) */}
      {images.length > 1 && (
        <div className="flex sm:flex-col gap-2.5 overflow-x-auto sm:overflow-y-auto sm:max-h-[540px] flex-shrink-0 pb-1 sm:pb-0">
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

      {/* Main full-bleed square image container (no empty vertical gaps) */}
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
            fallbackNode ?? (
              <div className="flex flex-col items-center gap-4 p-8 text-center">
                <div
                  className="w-36 h-36 rounded-full"
                  style={{ backgroundColor: placeholderColor + '55' }}
                />
                <span className="section-label" style={{ color: 'var(--color-stone)' }}>
                  {categoryName}
                </span>
              </div>
            )
          }
        />

        {/* Badges */}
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

        {/* Multi-image prev/next arrows + counter */}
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

// ─── Section wrapper ─────────────────────────────────────────
function ConfigSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border-t pt-6" style={{ borderColor: 'var(--color-hairline)' }}>
      <p className="section-label mb-4">{title.toUpperCase()}</p>
      {children}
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
                className="w-full px-3 py-2.5 text-sm border bg-transparent outline-none transition-colors"
                style={{
                  borderColor: err ? '#CC2244' : 'var(--color-hairline)',
                  backgroundColor: 'var(--color-ivory)',
                  color: 'var(--color-espresso)',
                  fontFamily: 'var(--font-sans)',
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
                  const active = val === choice;
                  return (
                    <button
                      key={choice}
                      type="button"
                      onClick={() => onChange(opt.name, active && !opt.required ? '' : choice)}
                      className="px-4 py-2 text-[0.7rem] tracking-widest uppercase font-mono transition-all border"
                      style={{
                        borderColor: active
                          ? 'var(--color-espresso)'
                          : err
                            ? '#CC2244'
                            : 'var(--color-hairline)',
                        backgroundColor: active ? 'var(--color-espresso)' : 'transparent',
                        color: active ? 'var(--color-ivory)' : 'var(--color-stone)',
                      }}
                    >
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
                maxLength={120}
                onChange={(e) => onChange(opt.name, e.target.value)}
                placeholder={opt.placeholder || `Enter ${opt.name.toLowerCase()}...`}
                className="input-underline"
                style={{
                  borderColor: err ? '#CC2244' : undefined,
                }}
              />
            )}

            {err && (
              <p className="mt-1.5 flex items-center gap-1 text-xs font-mono" style={{ color: '#CC2244' }}>
                <AlertCircle size={12} />
                {err}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
