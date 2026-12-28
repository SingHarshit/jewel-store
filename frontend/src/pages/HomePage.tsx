import { useState, useMemo, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { getPrimaryProductImage, resolveImageUrl } from '../utils/productImages';
import ProductImage from '../components/common/ProductImage';
import PriceDisplay, { getDiscountInfo } from '../components/common/PriceDisplay';
import { useJewelryStore } from '../store/useJewelryStore';

interface HeroSlide {
  id: string;
  categoryName: string;
  categorySlug: string;
  accentColor: string;
  imageUrl?: string;
  productName?: string;
  productPrice?: number;
  compareAtPrice?: number | null;
  productCount: number;
  isConfigurable?: boolean;
  href: string;
}

const HERO_SLIDE_INTERVAL_MS = 3800;

const CRAFT_HIGHLIGHTS = [
  'Handmade Clothing',
  'Crochet & Soft Toys',
  'Beaded Bracelets',
  'Ornaments & Jewelry',
  'Woven Bags & Decor',
  'Festive & Fancy Gifts',
  'Small-Batch Crafted in Jaipur',
  '5–7 Day Delivery Across India',
];

const CRAFT_PILLARS = [
  {
    index: '01',
    tag: 'Wearables & Soft Craft',
    title: 'Clothing & Crochet',
    description:
      'Breathable handmade apparel, cozy crochet decor, soft toys, and everyday woven accessories made slowly in small runs.',
    tone: '#F4EAE0',
    accent: '#B86B4B',
  },
  {
    index: '02',
    tag: 'Everyday Adornments',
    title: 'Beads, Bracelets & Jewelry',
    description:
      'Stretch crystal bracelets, hand-strung beadwork, statement ornaments, and fancy jewelry designed for easy daily styling.',
    tone: '#F0ECE3',
    accent: '#9A7240',
  },
  {
    index: '03',
    tag: 'Packed with Care',
    title: 'Thoughtful Gifting',
    description:
      'Birthday hampers, festive keepsakes, and custom color orders packed safely in Jaipur and shipped across India in 5–7 business days.',
    tone: '#EAEFE9',
    accent: '#4F6D5A',
  },
];

// ─── Standards tabs ───────────────────────────────────────────
const STANDARDS = [
  {
    number: '01',
    title: 'Handmade',
    subtitle: 'Crafted by Real Hands, Not Factories',
    body: 'Every Heliora item is thoughtfully handmade in small batches — whether it is a hand-crocheted pot, a woven bag, beaded decor, or a personalized gift. Small imperfections are what make each piece genuinely one of a kind.',
    details: ['Small-batch handmade production', 'Attention to detail in every stitch & finish', 'Thoughtfully curated materials', 'Made to feel personal and lasting'],
  },
  {
    number: '02',
    title: 'Quality',
    subtitle: 'Checked Before It Leaves Our Hands',
    body: 'Every product goes through a careful quality and finish check before packing. From stitching and bead alignment to durability and presentation, we make sure it arrives ready to love or gift.',
    details: ['Individual item inspection', 'Color & finish verification', 'Sturdy gift-ready packaging', 'Honest descriptions & real photos'],
  },
  {
    number: '03',
    title: 'Shipping',
    subtitle: 'Safe, Insured Delivery Across India',
    body: 'We pack every handmade find securely to prevent transit damage and ship with live tracking directly to your doorstep. Most orders dispatch quickly with careful cushioning and presentation.',
    details: ['Protective multi-layer packing', 'Tracked doorstep delivery', 'Insured against transit damage', 'Email confirmation with full order details'],
  },
  {
    number: '04',
    title: 'Support',
    subtitle: 'Real People, Easy Care & Custom Requests',
    body: 'Have a custom color idea, bulk gifting request, or order question? Reach out directly and we will help you personalize your order with transparent timelines and pricing.',
    details: ['Custom colors & gifting options', 'Responsive order support', 'Care tips included with items', 'Fair resolution for transit issues'],
  },
];

export default function HomePage() {
  const [activeStandard, setActiveStandard] = useState(0);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [slideDirection, setSlideDirection] = useState(1);
  const [isCarouselPaused, setIsCarouselPaused] = useState(false);
  const [heroMediaFailed, setHeroMediaFailed] = useState<string | null>(null);
  const { currency, categories, catalog, cmsSettings } = useJewelryStore();

  const heroHeadline = cmsSettings.heroHeadline?.trim() || 'Made by Hand,\nMade for You.';
  const heroSubheadline = cmsSettings.heroSubheadline?.trim() || 'Clothing, Crochet, Jewelry & Fancy Finds';
  const heroMediaUrl = resolveImageUrl(cmsSettings.heroMediaUrl);
  const isHeroVideo = /\.(mp4|webm|ogg)(\?.*)?$/i.test(heroMediaUrl);
  const showCustomHeroMedia = Boolean(heroMediaUrl) && heroMediaFailed !== heroMediaUrl;

  const activeCategories = useMemo(
    () => categories.filter((c) => c.isActive !== false),
    [categories]
  );
  const activeProducts = useMemo(
    () => catalog.filter((p) => p.isActive !== false),
    [catalog]
  );
  const bestsellers = activeProducts.filter((p) => p.isBestseller).slice(0, 4);
  const featuredProducts = bestsellers.length > 0 ? bestsellers : activeProducts.slice(0, 4);

  // Build sliding flashcard deck covering every active category + featured products
  const heroSlides = useMemo<HeroSlide[]>(() => {
    const slides: HeroSlide[] = [];
    const seenProductIds = new Set<string>();
    const perCategoryProducts = new Map<string, typeof activeProducts>();

    // First pass: guarantee every active category has a featured flashcard
    for (const cat of activeCategories) {
      const catProducts = activeProducts.filter(
        (p) =>
          p.categoryId === cat.id ||
          p.category.toUpperCase() === cat.code.toUpperCase()
      );
      perCategoryProducts.set(cat.id, catProducts);

      const featured = catProducts.find((p) => Boolean(getPrimaryProductImage(p))) ?? catProducts[0];
      if (featured) seenProductIds.add(featured.id);

      const productImg = featured ? getPrimaryProductImage(featured) : undefined;
      const imageUrl = cat.imageUrl?.trim() || productImg || undefined;

      slides.push({
        id: `cat-${cat.id}`,
        categoryName: cat.name,
        categorySlug: cat.slug,
        accentColor: cat.accentColor || '#C5A880',
        imageUrl,
        productName: featured?.name,
        productPrice: featured ? Number(featured.price ?? featured.baseCraftsmanshipFee ?? 0) : undefined,
        compareAtPrice: featured?.compareAtPrice ?? null,
        productCount: catProducts.length,
        isConfigurable: featured?.isConfigurable !== false,
        href: `/collections/${cat.slug}`,
      });
    }

    // Second pass: round-robin additional products that have images so customers see variety
    const extraQueues = activeCategories
      .map((cat) => ({
        cat,
        items: (perCategoryProducts.get(cat.id) ?? []).filter(
          (p) => !seenProductIds.has(p.id) && Boolean(getPrimaryProductImage(p))
        ),
        totalCount: (perCategoryProducts.get(cat.id) ?? []).length,
      }))
      .filter((entry) => entry.items.length > 0);

    let round = 0;
    while (slides.length < 12 && extraQueues.length > 0) {
      let addedInRound = false;
      for (const entry of extraQueues) {
        const product = entry.items[round];
        if (!product || slides.length >= 12) continue;
        addedInRound = true;
        slides.push({
          id: `prod-${product.id}`,
          categoryName: entry.cat.name,
          categorySlug: entry.cat.slug,
          accentColor: entry.cat.accentColor || product.imagePlaceholderColor || '#C5A880',
          imageUrl: getPrimaryProductImage(product),
          productName: product.name,
          productPrice: Number(product.price ?? product.baseCraftsmanshipFee ?? 0),
          compareAtPrice: product.compareAtPrice ?? null,
          productCount: entry.totalCount,
          isConfigurable: false,
          href: `/products/${product.slug}`,
        });
      }
      if (!addedInRound) break;
      round += 1;
    }

    return slides;
  }, [activeCategories, activeProducts]);

  const safeSlideIndex = heroSlides.length > 0 ? activeSlideIndex % heroSlides.length : 0;
  const currentSlide = heroSlides[safeSlideIndex];

  useEffect(() => {
    if (heroSlides.length <= 1 || isCarouselPaused) return;
    const timer = window.setInterval(() => {
      setSlideDirection(1);
      setActiveSlideIndex((prev) => (prev + 1) % heroSlides.length);
    }, HERO_SLIDE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [heroSlides.length, isCarouselPaused]);

  const goToSlide = (nextIndex: number) => {
    if (heroSlides.length === 0) return;
    const normalized = (nextIndex + heroSlides.length) % heroSlides.length;
    setSlideDirection(normalized >= safeSlideIndex ? 1 : -1);
    setActiveSlideIndex(normalized);
  };

  const handleStepSlide = (delta: -1 | 1) => {
    if (heroSlides.length <= 1) return;
    setSlideDirection(delta);
    setActiveSlideIndex((prev) => (prev + delta + heroSlides.length) % heroSlides.length);
  };

  return (
    <div className="animate-fade-up">

      {/* ────────────────────────────────────────────────── */}
      {/* HERO                                              */}
      {/* ────────────────────────────────────────────────── */}
      <section
        className="relative md:min-h-[82vh] flex items-center overflow-hidden"
        style={{ backgroundColor: 'var(--color-espresso)' }}
      >
        {/* Ambient glow */}
        <div
          className="absolute top-0 right-0 w-1/2 h-full opacity-20"
          style={{
            background: 'radial-gradient(ellipse at 80% 40%, #C5A880 0%, transparent 65%)',
          }}
        />

        <div className="max-w-screen-xl mx-auto px-4 sm:px-8 md:px-14 grid grid-cols-1 md:grid-cols-2 gap-8 md:gap-12 items-center w-full py-8 sm:py-14 md:py-20">
          {/* Left — copy */}
          <div className="min-w-0 w-full">
            <p className="section-label mb-4 sm:mb-6" style={{ color: 'var(--color-champagne)' }}>
              Jaipur &middot; Handmade &amp; Fancy Store
            </p>
            <h1
              className="text-4xl sm:text-6xl md:text-7xl lg:text-[4.8rem] leading-[1.02] mb-3 sm:mb-4 whitespace-pre-line break-words"
              style={{ fontFamily: 'var(--font-serif)', color: 'var(--color-alabaster)', fontWeight: 500, letterSpacing: '-0.02em' }}
            >
              {heroHeadline}
            </h1>
            <p
              className="text-lg sm:text-xl md:text-2xl italic mb-4 sm:mb-5"
              style={{ fontFamily: 'var(--font-serif)', color: 'var(--color-champagne)', fontWeight: 400 }}
            >
              {heroSubheadline}
            </p>
            <p
              className="text-sm sm:text-base mb-6 sm:mb-9 max-w-md leading-relaxed"
              style={{ color: 'rgba(243,237,227,0.72)', fontFamily: 'var(--font-sans)', fontWeight: 400 }}
            >
              Handmade clothing, crochet decor, beaded bracelets, ornaments, jewelry, and
              fancy gifts &mdash; crafted in small batches and delivered across India in 5&ndash;7 days.
            </p>
            <div className="flex flex-col sm:flex-row flex-wrap gap-3 sm:gap-4">
              <Link
                to="/collections/all"
                className="w-full sm:w-auto justify-center px-6 sm:px-8 py-3.5 sm:py-4 rounded-lg text-[0.72rem] sm:text-[0.75rem] tracking-[0.14em] uppercase font-mono transition-all hover:opacity-90 flex items-center gap-2"
                style={{ backgroundColor: 'var(--color-champagne)', color: 'var(--color-espresso)' }}
              >
                Shop All Handmade <ArrowRight size={14} />
              </Link>
              <Link
                to="/bespoke"
                className="w-full sm:w-auto justify-center px-6 sm:px-8 py-3.5 sm:py-4 rounded-lg text-[0.72rem] sm:text-[0.75rem] tracking-[0.14em] uppercase font-mono transition-all border border-current flex items-center gap-2"
                style={{ color: 'var(--color-ivory)', borderColor: 'rgba(255,255,255,0.25)' }}
              >
                Custom Orders
              </Link>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-3 gap-4 sm:flex sm:gap-10 mt-9 sm:mt-12 pt-6 border-t" style={{ borderColor: 'rgba(243,237,227,0.12)' }}>
              {[['5–7 Days', 'Pan-India delivery'], ['Small Batch', 'Handmade quality'], ['GST Invoice', 'Official billing']].map(([val, label]) => (
                <div key={label}>
                  <p className="text-lg sm:text-2xl leading-tight" style={{ fontFamily: 'var(--font-serif)', color: 'var(--color-champagne)', fontWeight: 500 }}>{val}</p>
                  <p className="text-[0.56rem] sm:text-[0.64rem] tracking-[0.06em] uppercase mt-1" style={{ color: 'rgba(243,237,227,0.5)', fontFamily: 'var(--font-sans)' }}>{label}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Right — sliding category & product flashcards */}
          <div
            className="relative flex flex-col items-center justify-center w-full min-w-0"
            onMouseEnter={() => setIsCarouselPaused(true)}
            onMouseLeave={() => setIsCarouselPaused(false)}
          >
            {currentSlide ? (
              <div className="w-full min-w-0 max-w-full md:max-w-[470px]">
                {/* Main Flashcard Stage */}
                <div
                  className="relative w-full rounded-xl overflow-hidden shadow-[0_18px_50px_rgba(0,0,0,0.45)] touch-pan-y"
                  style={{
                    border: '1px solid rgba(197,168,128,0.32)',
                    backgroundColor: '#FAF9F6',
                  }}
                >
                  <AnimatePresence mode="wait" initial={false} custom={slideDirection}>
                    <motion.div
                      key={currentSlide.id}
                      custom={slideDirection}
                      initial={{ opacity: 0, x: slideDirection > 0 ? 32 : -32 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: slideDirection > 0 ? -32 : 32 }}
                      transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
                      onPanEnd={(_e, info) => {
                        if (Math.abs(info.offset.x) > Math.abs(info.offset.y) && Math.abs(info.offset.x) > 40) {
                          if (info.offset.x < 0) handleStepSlide(1);
                          else handleStepSlide(-1);
                        }
                      }}
                      className="w-full min-w-0 cursor-pointer select-none"
                    >
                      <Link to={currentSlide.href} className="block group">
                        {/* Image area */}
                        <div
                          className="relative w-full aspect-square overflow-hidden flex items-center justify-center"
                          style={{
                            backgroundColor: currentSlide.imageUrl
                              ? '#FFFFFF'
                              : `${currentSlide.accentColor}26`,
                          }}
                        >
                          {/* Top-left category pill */}
                          <div className="absolute top-3.5 left-3.5 z-10">
                            <span
                              className="px-3 py-1 rounded-full text-[0.62rem] tracking-[0.14em] uppercase font-mono shadow-sm backdrop-blur-sm"
                              style={{
                                backgroundColor: 'rgba(20,20,19,0.82)',
                                color: '#FAF9F6',
                                border: '1px solid rgba(197,168,128,0.35)',
                              }}
                            >
                              {currentSlide.categoryName}
                            </span>
                          </div>

                          {/* Top-right slide counter */}
                          {heroSlides.length > 1 && (
                            <div className="absolute top-3.5 right-3.5 z-10">
                              <span
                                className="px-2.5 py-1 rounded-full text-[0.6rem] tracking-[0.12em] font-mono backdrop-blur-sm"
                                style={{
                                  backgroundColor: 'rgba(250,249,246,0.9)',
                                  color: '#141413',
                                  border: '1px solid rgba(20,20,19,0.1)',
                                }}
                              >
                                {String(safeSlideIndex + 1).padStart(2, '0')} / {String(heroSlides.length).padStart(2, '0')}
                              </span>
                            </div>
                          )}

                          <ProductImage
                            src={currentSlide.imageUrl}
                            alt={currentSlide.productName || currentSlide.categoryName}
                            className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                            fallback={
                              <div className="w-full h-full flex flex-col items-center justify-center gap-4 px-8 text-center">
                                <div
                                  className="w-28 h-28 rounded-full flex items-center justify-center text-3xl"
                                  style={{
                                    backgroundColor: `${currentSlide.accentColor}45`,
                                    border: `1px solid ${currentSlide.accentColor}`,
                                    fontFamily: 'var(--font-serif)',
                                    color: 'var(--color-espresso)',
                                    fontWeight: 300,
                                  }}
                                >
                                  {currentSlide.categoryName.slice(0, 1).toUpperCase()}
                                </div>
                                <p
                                  className="text-xl"
                                  style={{
                                    fontFamily: 'var(--font-serif)',
                                    color: 'var(--color-espresso)',
                                    fontWeight: 300,
                                  }}
                                >
                                  {currentSlide.categoryName}
                                </p>
                              </div>
                            }
                          />
                        </div>

                        {/* Flashcard Footer */}
                        <div
                          className="px-3.5 py-3 sm:px-5 sm:py-4 flex items-center justify-between gap-2.5 sm:gap-4 border-t"
                          style={{
                            backgroundColor: '#FAF9F6',
                            borderColor: 'var(--color-hairline)',
                          }}
                        >
                          <div className="min-w-0 flex-1">
                            <p
                              className="truncate text-[0.95rem] sm:text-lg leading-snug"
                              style={{
                                fontFamily: 'var(--font-serif)',
                                color: 'var(--color-espresso)',
                                fontWeight: 400,
                              }}
                            >
                              {currentSlide.productName || currentSlide.categoryName}
                            </p>
                            <div className="flex items-center gap-1.5 sm:gap-2.5 mt-0.5 flex-wrap">
                              {currentSlide.productPrice !== undefined && currentSlide.productPrice > 0 ? (
                                <PriceDisplay
                                  price={currentSlide.productPrice}
                                  compareAtPrice={currentSlide.compareAtPrice}
                                  currency={currency}
                                  prefix={currentSlide.isConfigurable ? 'From ' : ''}
                                  size="hero"
                                />
                              ) : (
                                <span
                                  className="text-[0.62rem] sm:text-[0.65rem] tracking-[0.1em] uppercase font-mono"
                                  style={{ color: 'var(--color-stone)' }}
                                >
                                  {currentSlide.productCount} {currentSlide.productCount === 1 ? 'Piece' : 'Pieces'}
                                </span>
                              )}
                              {currentSlide.productCount > 0 && currentSlide.productPrice !== undefined && currentSlide.productPrice > 0 && (
                                <span
                                  className="hidden sm:inline text-[0.62rem] tracking-[0.1em] uppercase font-mono"
                                  style={{ color: 'var(--color-stone)' }}
                                >
                                  · {currentSlide.productCount} in {currentSlide.categoryName}
                                </span>
                              )}
                            </div>
                          </div>

                          <span
                            className="flex-shrink-0 inline-flex items-center gap-1 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-md text-[0.58rem] sm:text-[0.62rem] tracking-[0.1em] sm:tracking-[0.12em] uppercase font-mono transition-colors group-hover:opacity-90"
                            style={{
                              backgroundColor: 'var(--color-espresso)',
                              color: 'var(--color-alabaster)',
                            }}
                          >
                            Explore <ArrowRight size={11} />
                          </span>
                        </div>
                      </Link>
                    </motion.div>
                  </AnimatePresence>

                  {/* Left / Right Slide Arrows */}
                  {heroSlides.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          handleStepSlide(-1);
                        }}
                        aria-label="Previous category slide"
                        className="absolute left-2 sm:left-3 top-[40%] -translate-y-1/2 z-20 w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center transition-all hover:scale-105 cursor-pointer shadow-md"
                        style={{
                          backgroundColor: 'rgba(250,249,246,0.9)',
                          color: '#141413',
                          border: '1px solid rgba(20,20,19,0.12)',
                        }}
                      >
                        <ChevronLeft size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          handleStepSlide(1);
                        }}
                        aria-label="Next category slide"
                        className="absolute right-2 sm:right-3 top-[40%] -translate-y-1/2 z-20 w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center transition-all hover:scale-105 cursor-pointer shadow-md"
                        style={{
                          backgroundColor: 'rgba(250,249,246,0.9)',
                          color: '#141413',
                          border: '1px solid rgba(20,20,19,0.12)',
                        }}
                      >
                        <ChevronRight size={16} />
                      </button>
                    </>
                  )}
                </div>

                {/* Progress Indicator Bars */}
                {heroSlides.length > 1 && (
                  <div className="flex items-center justify-center flex-wrap gap-1.5 sm:gap-2 mt-3.5 sm:mt-4 max-w-full">
                    {heroSlides.map((slide, idx) => {
                      const isActive = idx === safeSlideIndex;
                      return (
                        <button
                          key={slide.id}
                          type="button"
                          onClick={() => goToSlide(idx)}
                          aria-label={`Show ${slide.categoryName}`}
                          className="h-1.5 rounded-full overflow-hidden transition-all duration-300 cursor-pointer flex-shrink-0"
                          style={{
                            width: isActive ? 24 : 8,
                            backgroundColor: isActive
                              ? 'rgba(197,168,128,0.35)'
                              : 'rgba(243,241,236,0.22)',
                          }}
                        >
                          {isActive && (
                            <motion.div
                              key={`${slide.id}-${safeSlideIndex}-${isCarouselPaused ? 'p' : 'r'}`}
                              initial={{ width: '0%' }}
                              animate={{ width: isCarouselPaused ? '100%' : '100%' }}
                              transition={{
                                duration: isCarouselPaused ? 0 : HERO_SLIDE_INTERVAL_MS / 1000,
                                ease: 'linear',
                              }}
                              className="h-full rounded-full"
                              style={{ backgroundColor: 'var(--color-champagne)' }}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Quick-Jump Category Pills (horizontal swipe on mobile, wrapped center on desktop) */}
                {activeCategories.length > 1 && (
                  <div
                    className="flex items-center justify-start md:justify-center flex-nowrap md:flex-wrap gap-2 mt-3.5 sm:mt-4 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1"
                    aria-label="Shop by category"
                  >
                    {activeCategories.map((cat) => {
                      const targetIndex = heroSlides.findIndex((s) => s.id === `cat-${cat.id}`);
                      const isSelected = currentSlide.categorySlug === cat.slug;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => targetIndex >= 0 && goToSlide(targetIndex)}
                          className="flex-shrink-0 whitespace-nowrap px-3 py-1.5 rounded-full text-[0.58rem] sm:text-[0.6rem] tracking-[0.1em] sm:tracking-[0.12em] uppercase font-mono transition-all cursor-pointer"
                          style={{
                            backgroundColor: isSelected
                              ? 'var(--color-champagne)'
                              : 'rgba(243,241,236,0.06)',
                            color: isSelected
                              ? 'var(--color-espresso)'
                              : 'rgba(243,241,236,0.68)',
                            border: isSelected
                              ? '1px solid var(--color-champagne)'
                              : '1px solid rgba(243,241,236,0.16)',
                          }}
                        >
                          {cat.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div
                className="relative w-full min-w-0 max-w-full md:max-w-[470px] aspect-square rounded-xl overflow-hidden flex items-center justify-center"
                style={{
                  border: '1px solid rgba(197,168,128,0.28)',
                  backgroundColor: 'rgba(197,168,128,0.05)',
                }}
              >
                {showCustomHeroMedia ? (
                  isHeroVideo ? (
                    <video
                      src={heroMediaUrl}
                      autoPlay
                      loop
                      muted
                      playsInline
                      onError={() => setHeroMediaFailed(heroMediaUrl)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <img
                      src={heroMediaUrl}
                      alt={heroHeadline}
                      onError={() => setHeroMediaFailed(heroMediaUrl)}
                      className="w-full h-full object-cover"
                    />
                  )
                ) : (
                  <p className="section-label" style={{ color: 'var(--color-champagne)' }}>
                    {heroHeadline}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Scroll hint (desktop only) */}
        <div className="hidden md:flex absolute bottom-8 left-1/2 -translate-x-1/2 flex-col items-center gap-2 opacity-30">
          <div className="w-px h-12" style={{ backgroundColor: 'var(--color-champagne)' }} />
          <p className="section-label" style={{ color: 'var(--color-ivory)' }}>scroll</p>
        </div>
      </section>

      {/* ────────────────────────────────────────────────── */}
      {/* CATEGORY SCROLLER                                 */}
      {/* ────────────────────────────────────────────────── */}
      <section
        className="py-12 sm:py-20 px-3 sm:px-4 md:px-8 border-b"
        style={{ borderColor: 'var(--color-hairline)', backgroundColor: 'var(--color-alabaster)' }}
      >
        <div className="max-w-screen-xl mx-auto">
          <div className="flex items-end justify-between gap-3 mb-6 sm:mb-10">
            <h2 className="text-2xl sm:text-[2.5rem] leading-tight" style={{ fontFamily: 'var(--font-serif)', color: 'var(--color-espresso)', fontWeight: 300 }}>
              By Category
            </h2>
            <Link to="/collections/all" className="flex items-center gap-1.5 section-label hover:opacity-60 transition-opacity whitespace-nowrap" style={{ color: 'var(--color-stone)' }}>
              View All <ArrowRight size={12} />
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
            {activeCategories.map((cat) => {
              const catProducts = activeProducts.filter(
                (p) =>
                  p.categoryId === cat.id ||
                  p.category.toUpperCase() === cat.code.toUpperCase()
              );
              const fallbackProdImg = catProducts
                .map((p) => getPrimaryProductImage(p))
                .find(Boolean);
              const displayImg = cat.imageUrl?.trim() || fallbackProdImg || undefined;

              return (
                <Link
                  key={cat.id}
                  to={`/collections/${cat.slug}`}
                  className="group flex flex-col overflow-hidden rounded-lg border transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_12px_28px_rgba(20,20,19,0.08)]"
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderColor: 'var(--color-hairline)',
                  }}
                >
                  <div
                    className="relative aspect-square w-full overflow-hidden flex items-center justify-center"
                    style={{
                      backgroundColor: displayImg
                        ? '#FAF9F6'
                        : (cat.accentColor || '#C5A880') + '22',
                    }}
                  >
                    <ProductImage
                      src={displayImg}
                      alt={cat.name}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      fallback={
                        <div
                          className="w-20 h-20 rounded-full flex items-center justify-center text-2xl transition-transform duration-300 group-hover:scale-105"
                          style={{
                            backgroundColor: (cat.accentColor || '#C5A880') + '45',
                            fontFamily: 'var(--font-serif)',
                            color: 'var(--color-espresso)',
                            fontWeight: 300,
                          }}
                        >
                          {cat.name.slice(0, 1).toUpperCase()}
                        </div>
                      }
                    />
                  </div>
                  <div className="p-4 flex flex-col justify-between flex-1 bg-white border-t" style={{ borderColor: 'var(--color-hairline)' }}>
                    <div>
                      <p
                        className="truncate"
                        style={{ fontFamily: 'var(--font-serif)', fontSize: '1.15rem', color: 'var(--color-espresso)', fontWeight: 400 }}
                      >
                        {cat.name}
                      </p>
                      <p className="text-[0.62rem] tracking-[0.08em] uppercase font-mono mt-0.5" style={{ color: 'var(--color-stone)' }}>
                        {catProducts.length} {catProducts.length === 1 ? 'Product' : 'Products'}
                      </p>
                    </div>
                    <div
                      className="flex items-center gap-1 mt-2.5 text-[0.62rem] tracking-[0.12em] uppercase font-mono transition-colors"
                      style={{ color: 'var(--color-champagne-dark)' }}
                    >
                      {cat.supportsConfigurator ? 'Configure' : 'Shop Now'} <ChevronRight size={12} className="transition-transform group-hover:translate-x-0.5" />
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* ────────────────────────────────────────────────── */}
      {/* BESTSELLERS                                        */}
      {/* ────────────────────────────────────────────────── */}
      <section className="py-12 sm:py-20 px-3 sm:px-4 md:px-8" style={{ backgroundColor: 'var(--color-ivory)' }}>
        <div className="max-w-screen-xl mx-auto">
          <div className="flex items-end justify-between gap-3 mb-6 sm:mb-10">
            <div>
              <p className="section-label mb-1.5 sm:mb-2">Most Loved</p>
              <h2 className="text-2xl sm:text-[2.5rem] leading-tight" style={{ fontFamily: 'var(--font-serif)', color: 'var(--color-espresso)', fontWeight: 300 }}>
                Customer Favourites
              </h2>
            </div>
            <Link to="/collections/all" className="section-label hover:opacity-60 transition-opacity flex items-center gap-1.5 whitespace-nowrap" style={{ color: 'var(--color-stone)' }}>
              View All <ArrowRight size={12} />
            </Link>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
            {featuredProducts.map((product) => {
              const displayPrice = Number(product.price ?? product.baseCraftsmanshipFee ?? 0);
              const productHref = `/products/${product.slug}`;
              const { hasDiscount, discountPercent } = getDiscountInfo(displayPrice, product.compareAtPrice);
              return (
                <Link
                  key={product.id}
                  to={productHref}
                  className="group block rounded-xl overflow-hidden border transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_rgba(20,20,19,0.08)] hover:border-[var(--color-champagne)]"
                  style={{ borderColor: 'var(--color-hairline)', backgroundColor: '#FFFFFF' }}
                >
                  <div
                    className="relative aspect-square flex items-center justify-center overflow-hidden"
                    style={{ backgroundColor: getPrimaryProductImage(product) ? '#FAF9F6' : product.imagePlaceholderColor + '18' }}
                  >
                    {hasDiscount && (
                      <span
                        className="absolute top-3 left-3 z-10 px-2 py-0.5 rounded-full text-[0.6rem] font-bold uppercase tracking-wide shadow-sm"
                        style={{ backgroundColor: '#157A43', color: '#FFFFFF' }}
                      >
                        {discountPercent}% OFF
                      </span>
                    )}
                    <ProductImage
                      src={getPrimaryProductImage(product)}
                      alt={product.name}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      fallback={
                        <div
                          className="w-24 h-24 rounded-full transition-transform group-hover:scale-110"
                          style={{ backgroundColor: product.imagePlaceholderColor + '60' }}
                        />
                      }
                    />
                  </div>
                  <div className="p-2.5 sm:p-4 space-y-1.5 sm:space-y-2">
                    {product.isBestseller && (
                      <p className="text-[0.55rem] sm:text-[0.6rem] uppercase tracking-wider font-semibold" style={{ color: '#8A6F45' }}>★ Bestseller</p>
                    )}
                    <p className="line-clamp-2 text-[0.82rem] sm:text-[0.95rem] font-medium leading-snug" style={{ color: 'var(--color-espresso)' }}>
                      {product.name}
                    </p>
                    <PriceDisplay
                      price={displayPrice}
                      compareAtPrice={product.compareAtPrice}
                      currency={currency}
                      size="card"
                    />
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* ────────────────────────────────────────────────── */}
      {/* OUR STANDARDS — 4-Tab Matrix                      */}
      {/* ────────────────────────────────────────────────── */}
      <section
        id="standards"
        className="py-12 sm:py-20 px-4 md:px-8 border-b"
        style={{ borderColor: 'var(--color-hairline)', backgroundColor: 'var(--color-espresso)' }}
      >
        <div className="max-w-screen-xl mx-auto">
          <p className="section-label mb-2 sm:mb-3" style={{ color: 'var(--color-champagne)' }}>Our Standards</p>
          <h2 className="mb-8 sm:mb-12 text-2xl sm:text-[2.5rem] leading-tight" style={{ fontFamily: 'var(--font-serif)', color: 'var(--color-alabaster)', fontWeight: 300 }}>
            Four Commitments. No Compromise.
          </h2>

          {/* Tab headers */}
          <div
            className="flex gap-4 sm:gap-0 border-b mb-0 overflow-x-auto no-scrollbar"
            style={{ borderColor: 'rgba(255,255,255,0.1)' }}
          >
            {STANDARDS.map((s, i) => (
              <button
                key={s.number}
                onClick={() => setActiveStandard(i)}
                className="flex-shrink-0 min-w-[84px] sm:flex-1 pb-3 sm:pb-4 text-left transition-all"
                style={{
                  borderBottom: `2px solid ${activeStandard === i ? 'var(--color-champagne)' : 'transparent'}`,
                  marginBottom: '-1px',
                }}
              >
                <p className="section-label mb-0.5 sm:mb-1" style={{ color: activeStandard === i ? 'var(--color-champagne)' : 'rgba(255,255,255,0.4)' }}>
                  {s.number}
                </p>
                <p className="text-[0.95rem] sm:text-[1.1rem] whitespace-nowrap" style={{ fontFamily: 'var(--font-serif)', color: activeStandard === i ? 'var(--color-alabaster)' : 'rgba(255,255,255,0.5)', fontWeight: 300 }}>
                  {s.title}
                </p>
              </button>
            ))}
          </div>

          {/* Tab content */}
          <motion.div
            key={activeStandard}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="pt-7 sm:pt-10 grid grid-cols-1 md:grid-cols-2 gap-8 sm:gap-12"
          >
            <div>
              <h3 className="text-4xl mb-4" style={{ fontFamily: 'var(--font-serif)', color: 'var(--color-alabaster)', fontWeight: 300 }}>
                {STANDARDS[activeStandard].subtitle}
              </h3>
              <p className="leading-relaxed" style={{ color: 'rgba(243,241,236,0.65)', fontFamily: 'var(--font-sans)', fontWeight: 300 }}>
                {STANDARDS[activeStandard].body}
              </p>
            </div>
            <div>
              <p className="section-label mb-4" style={{ color: 'var(--color-champagne)' }}>Our Commitments</p>
              <ul className="space-y-3">
                {STANDARDS[activeStandard].details.map((detail) => (
                  <li key={detail} className="flex items-start gap-3">
                    <span className="mt-1 w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ backgroundColor: 'var(--color-champagne)' }} />
                    <span style={{ color: 'rgba(243,241,236,0.8)', fontFamily: 'var(--font-sans)', fontSize: '0.9rem' }}>{detail}</span>
                  </li>
                ))}
              </ul>
              {activeStandard === 0 && (
                <Link
                  to="/bespoke"
                  className="inline-flex items-center gap-2 mt-8 text-[0.72rem] tracking-widest uppercase font-semibold transition-opacity hover:opacity-80"
                  style={{ color: 'var(--color-champagne)' }}
                >
                  Request a Custom Order <ArrowRight size={12} />
                </Link>
              )}
            </div>
          </motion.div>
        </div>
      </section>

      {/* ────────────────────────────────────────────────── */}
      {/* WHAT WE CRAFT — Multi-Category Editorial Band      */}
      {/* ────────────────────────────────────────────────── */}
      <section
        className="py-14 sm:py-20 px-4 md:px-8 border-b"
        style={{ borderColor: 'var(--color-hairline)', backgroundColor: 'var(--color-alabaster)' }}
      >
        <div className="max-w-screen-xl mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-8 sm:mb-12">
            <div>
              <p className="section-label mb-2" style={{ color: 'var(--color-clay)' }}>More Than One Craft</p>
              <h2 className="text-2xl sm:text-[2.6rem] leading-tight" style={{ fontFamily: 'var(--font-serif)', color: 'var(--color-espresso)', fontWeight: 500 }}>
                A Curated House of Handmade Goods
              </h2>
            </div>
            <p className="text-xs sm:text-sm max-w-sm leading-relaxed" style={{ color: 'var(--color-stone)' }}>
              From everyday outfits and crochet companions to beaded bracelets, festive ornaments, and gift boxes.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
            {CRAFT_PILLARS.map((pillar) => (
              <div
                key={pillar.index}
                className="rounded-xl p-6 sm:p-8 border flex flex-col justify-between transition-transform duration-300 hover:-translate-y-0.5"
                style={{ backgroundColor: pillar.tone, borderColor: 'var(--color-hairline)' }}
              >
                <div>
                  <div className="flex items-center justify-between mb-5">
                    <span className="text-[0.62rem] font-semibold uppercase tracking-[0.14em]" style={{ color: pillar.accent }}>
                      {pillar.tag}
                    </span>
                    <span className="text-xl italic" style={{ fontFamily: 'var(--font-serif)', color: pillar.accent }}>
                      {pillar.index}
                    </span>
                  </div>
                  <h3 className="text-2xl sm:text-[1.75rem] mb-2.5 leading-snug" style={{ fontFamily: 'var(--font-serif)', color: 'var(--color-espresso)', fontWeight: 500 }}>
                    {pillar.title}
                  </h3>
                  <p className="text-sm leading-relaxed" style={{ color: 'var(--color-stone)' }}>
                    {pillar.description}
                  </p>
                </div>
                <Link
                  to="/collections/all"
                  className="inline-flex items-center gap-1.5 mt-6 text-[0.68rem] uppercase tracking-[0.12em] font-semibold hover:opacity-70 transition-opacity"
                  style={{ color: 'var(--color-espresso)' }}
                >
                  Browse Collection <ArrowRight size={12} />
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ────────────────────────────────────────────────── */}
      {/* AUTHENTIC CRAFT MARQUEE (replaces fake press)      */}
      {/* ────────────────────────────────────────────────── */}
      <section
        className="py-5 sm:py-6 overflow-hidden border-b"
        style={{ borderColor: 'var(--color-hairline)', backgroundColor: 'var(--color-ivory)' }}
        aria-label="What Heliora offers"
      >
        <div className="overflow-hidden">
          <div className="ticker-track">
            {[...CRAFT_HIGHLIGHTS, ...CRAFT_HIGHLIGHTS].map((label, i) => (
              <div
                key={i}
                className="flex-shrink-0 px-6 sm:px-8 flex items-center gap-6 sm:gap-8"
              >
                <span
                  className="text-sm sm:text-base italic whitespace-nowrap"
                  style={{ fontFamily: 'var(--font-serif)', color: 'var(--color-espresso)', fontWeight: 500 }}
                >
                  {label}
                </span>
                <span className="text-xs" style={{ color: 'var(--color-clay)' }}>&#10022;</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ────────────────────────────────────────────────── */}
      {/* CTA BAND                                          */}
      {/* ────────────────────────────────────────────────── */}
      <section className="py-16 sm:py-24 px-4 text-center" style={{ backgroundColor: 'var(--color-alabaster)' }}>
        <p className="section-label mb-3 sm:mb-4" style={{ color: 'var(--color-clay)' }}>Explore Heliora</p>
        <h2 className="mb-4 sm:mb-6 text-3xl sm:text-5xl leading-tight" style={{ fontFamily: 'var(--font-serif)', color: 'var(--color-espresso)', fontWeight: 500 }}>
          Find something made just right.
        </h2>
        <p className="max-w-md mx-auto mb-8 sm:mb-10 text-sm sm:text-base leading-relaxed" style={{ color: 'var(--color-stone)', fontFamily: 'var(--font-sans)' }}>
          Clothing, crochet, beaded bracelets, ornaments, jewelry &amp; thoughtful gifts &mdash; shipped safely from Jaipur to your doorstep.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            to="/collections/all"
            className="w-full sm:w-auto inline-flex justify-center px-9 py-3.5 rounded-lg text-[0.72rem] tracking-[0.14em] uppercase font-semibold transition-all hover:opacity-90"
            style={{ backgroundColor: 'var(--color-espresso)', color: 'var(--color-ivory)' }}
          >
            Shop All Collections
          </Link>
          <Link
            to="/bespoke"
            className="w-full sm:w-auto inline-flex justify-center px-9 py-3.5 rounded-lg text-[0.72rem] tracking-[0.14em] uppercase font-semibold border transition-all hover:opacity-80"
            style={{ borderColor: 'var(--color-espresso)', color: 'var(--color-espresso)' }}
          >
            Custom Order Request
          </Link>
        </div>
      </section>
    </div>
  );
}
