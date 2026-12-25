import { useState, useRef, useMemo, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, Heart } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { COMMUNITY_DESIGNS, PRESS_QUOTES } from '../data/mockCatalog';
import { formatPrice } from '../utils/pricingEngine';
import { getPrimaryProductImage, resolveImageUrl } from '../utils/productImages';
import ProductImage from '../components/common/ProductImage';
import { useJewelryStore } from '../store/useJewelryStore';

interface HeroSlide {
  id: string;
  categoryName: string;
  categorySlug: string;
  accentColor: string;
  imageUrl?: string;
  productName?: string;
  productPrice?: number;
  productCount: number;
  isConfigurable?: boolean;
  href: string;
}

const HERO_SLIDE_INTERVAL_MS = 3800;

// ─── Standards tabs ───────────────────────────────────────────
const STANDARDS = [
  {
    number: '01',
    title: 'Craft',
    subtitle: '3rd-Generation Master Jewellers',
    body: 'Every Heliora piece is handcrafted in our Sydney atelier by third-generation master jewellers with over 60 years of accumulated expertise. We reject mass production categorically. Your piece is touched by human hands at every single stage — from wax model through to final hand polish.',
    details: ['Lost-wax casting', 'Hand-setting by master setters', 'Individual QC by senior craftsmen', 'Traditional hand polishing'],
  },
  {
    number: '02',
    title: 'Quality',
    subtitle: 'D–F Colour · VS2+ Clarity · 8-Stage QC',
    body: 'We source exclusively D, E, and F colour stones at VS2 clarity or above. Every stone is hand-selected by our gemologist from curated lots — never batch purchased. Our lab diamonds are IGI-certified, grown under controlled conditions and optically identical to mined stones.',
    details: ['D–F Colour grading', 'VS2+ Clarity minimum', 'IGI / GIA certified', '8-point quality control sign-off'],
  },
  {
    number: '03',
    title: 'Shipping',
    subtitle: 'Insured Global Delivery via DHL Express',
    body: 'Every Heliora piece ships fully insured at declared value via DHL Express worldwide. Packages are triple-sealed, discreetly marked, and tracked in real-time. We offer complimentary signature-required delivery — because your piece deserves the same security as any vault-worthy object.',
    details: ['Fully insured at declared value', 'DHL Express worldwide', 'Real-time tracking', 'Discreet signature packaging'],
  },
  {
    number: '04',
    title: 'Warranty',
    subtitle: 'Lifetime Warranty & 60-Day Free Resizing',
    body: 'Every Heliora piece carries a lifetime manufacturing warranty against defect. We also offer complimentary resizing within 60 days of delivery, and annual inspection services to maintain your piece\'s condition. Your piece is an heirloom — we treat it accordingly.',
    details: ['Lifetime manufacturing warranty', '60-day complimentary resize', 'Annual inspection available', 'Digital certificate of authenticity'],
  },
];

export default function HomePage() {
  const [activeStandard, setActiveStandard] = useState(0);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [slideDirection, setSlideDirection] = useState(1);
  const [isCarouselPaused, setIsCarouselPaused] = useState(false);
  const [heroMediaFailed, setHeroMediaFailed] = useState<string | null>(null);
  const carouselRef = useRef<HTMLDivElement>(null);
  const { currency, categories, catalog, cmsSettings } = useJewelryStore();
  const navigate = useNavigate();

  const heroHeadline = cmsSettings.heroHeadline?.trim() || 'Helioraelan';
  const heroSubheadline = cmsSettings.heroSubheadline?.trim() || 'Made with Art, Worn with Grace.';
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
        const isConfig = product.isConfigurable !== false;
        slides.push({
          id: `prod-${product.id}`,
          categoryName: entry.cat.name,
          categorySlug: entry.cat.slug,
          accentColor: entry.cat.accentColor || product.imagePlaceholderColor || '#C5A880',
          imageUrl: getPrimaryProductImage(product),
          productName: product.name,
          productPrice: Number(product.price ?? product.baseCraftsmanshipFee ?? 0),
          productCount: entry.totalCount,
          isConfigurable: isConfig,
          href: isConfig ? `/configure/${product.slug}` : `/products/${product.slug}`,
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
        className="relative min-h-[86vh] flex items-center overflow-hidden"
        style={{ backgroundColor: 'var(--color-espresso)' }}
      >
        {/* Ambient glow */}
        <div
          className="absolute top-0 right-0 w-1/2 h-full opacity-20"
          style={{
            background: 'radial-gradient(ellipse at 80% 40%, #C5A880 0%, transparent 65%)',
          }}
        />

        <div className="max-w-screen-xl mx-auto px-6 sm:px-8 md:px-14 grid md:grid-cols-2 gap-12 items-center w-full py-16 md:py-20">
          {/* Left — copy */}
          <div>
            <p className="section-label mb-6" style={{ color: 'var(--color-champagne)' }}>
              Heliora · Fine Jewellery &amp; Atelier
            </p>
            <h1
              className="text-6xl md:text-8xl leading-[0.95] mb-4 whitespace-pre-line"
              style={{ fontFamily: 'var(--font-serif)', color: 'var(--color-alabaster)', fontWeight: 300, letterSpacing: '-0.03em' }}
            >
              {heroHeadline}
            </h1>
            <p
              className="text-xl md:text-2xl italic mb-6"
              style={{ fontFamily: 'var(--font-serif)', color: 'var(--color-champagne)', fontWeight: 300 }}
            >
              {heroSubheadline}
            </p>
            <p
              className="text-lg mb-10 max-w-md leading-relaxed"
              style={{ color: 'rgba(243,241,236,0.65)', fontFamily: 'var(--font-sans)', fontWeight: 300 }}
            >
              Every decision yours. Every step visible. Fine jewellery configured to your
              exact specifications — crafted by third-generation master jewellers.
            </p>
            <div className="flex flex-wrap gap-4">
              <Link
                to="/configure/signature-5-stone-ring"
                className="px-8 py-4 text-[0.75rem] tracking-[0.15em] uppercase font-mono transition-all hover:opacity-90"
                style={{ backgroundColor: 'var(--color-champagne)', color: 'var(--color-espresso)' }}
              >
                Design Yours
              </Link>
              <Link
                to="/collections/all"
                className="px-8 py-4 text-[0.75rem] tracking-[0.15em] uppercase font-mono transition-all border border-current flex items-center gap-2"
                style={{ color: 'var(--color-ivory)', borderColor: 'rgba(255,255,255,0.25)' }}
              >
                Explore Collection <ArrowRight size={14} />
              </Link>
            </div>

            {/* Stats */}
            <div className="flex gap-10 mt-14">
              {[['3+', 'Generations of craft'], ['D–F', 'Colour grading'], ['8', 'Stage QC process']].map(([val, label]) => (
                <div key={label}>
                  <p style={{ fontFamily: 'var(--font-serif)', color: 'var(--color-champagne)', fontSize: '2rem', fontWeight: 300 }}>{val}</p>
                  <p className="text-[0.62rem] tracking-[0.1em] uppercase mt-0.5" style={{ color: 'rgba(255,255,255,0.4)', fontFamily: 'var(--font-mono)' }}>{label}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Right — sliding category & product flashcards */}
          <div
            className="relative flex flex-col items-center justify-center w-full"
            onMouseEnter={() => setIsCarouselPaused(true)}
            onMouseLeave={() => setIsCarouselPaused(false)}
          >
            {currentSlide ? (
              <div className="w-full max-w-[440px] sm:max-w-[470px]">
                {/* Main Flashcard Stage */}
                <div
                  className="relative w-full rounded-xl overflow-hidden shadow-[0_24px_70px_rgba(0,0,0,0.5)]"
                  style={{
                    border: '1px solid rgba(197,168,128,0.32)',
                    backgroundColor: '#FAF9F6',
                  }}
                >
                  <AnimatePresence mode="wait" initial={false} custom={slideDirection}>
                    <motion.div
                      key={currentSlide.id}
                      custom={slideDirection}
                      initial={{ opacity: 0, x: slideDirection > 0 ? 56 : -56 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: slideDirection > 0 ? -56 : 56 }}
                      transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
                      onPanEnd={(_e, info) => {
                        if (info.offset.x < -45) handleStepSlide(1);
                        else if (info.offset.x > 45) handleStepSlide(-1);
                      }}
                      className="w-full cursor-pointer select-none"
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
                          className="px-5 py-4 flex items-center justify-between gap-4 border-t"
                          style={{
                            backgroundColor: '#FAF9F6',
                            borderColor: 'var(--color-hairline)',
                          }}
                        >
                          <div className="min-w-0">
                            <p
                              className="truncate text-lg leading-snug"
                              style={{
                                fontFamily: 'var(--font-serif)',
                                color: 'var(--color-espresso)',
                                fontWeight: 400,
                              }}
                            >
                              {currentSlide.productName || currentSlide.categoryName}
                            </p>
                            <div className="flex items-center gap-2.5 mt-0.5 flex-wrap">
                              {currentSlide.productPrice !== undefined && currentSlide.productPrice > 0 ? (
                                <span
                                  className="text-sm font-medium"
                                  style={{ color: 'var(--color-espresso)' }}
                                >
                                  {currentSlide.isConfigurable
                                    ? `From ${formatPrice(currentSlide.productPrice, currency)}`
                                    : formatPrice(currentSlide.productPrice, currency)}
                                </span>
                              ) : (
                                <span
                                  className="text-[0.65rem] tracking-[0.12em] uppercase font-mono"
                                  style={{ color: 'var(--color-stone)' }}
                                >
                                  {currentSlide.productCount} {currentSlide.productCount === 1 ? 'Piece' : 'Pieces'}
                                </span>
                              )}
                              {currentSlide.productCount > 0 && currentSlide.productPrice !== undefined && currentSlide.productPrice > 0 && (
                                <span
                                  className="text-[0.62rem] tracking-[0.1em] uppercase font-mono"
                                  style={{ color: 'var(--color-stone)' }}
                                >
                                  · {currentSlide.productCount} in {currentSlide.categoryName}
                                </span>
                              )}
                            </div>
                          </div>

                          <span
                            className="flex-shrink-0 inline-flex items-center gap-1 px-3.5 py-2 rounded-md text-[0.62rem] tracking-[0.12em] uppercase font-mono transition-colors group-hover:opacity-90"
                            style={{
                              backgroundColor: 'var(--color-espresso)',
                              color: 'var(--color-alabaster)',
                            }}
                          >
                            Explore <ArrowRight size={12} />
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
                        className="absolute left-3 top-[42%] -translate-y-1/2 z-20 w-9 h-9 rounded-full flex items-center justify-center transition-all hover:scale-105 cursor-pointer shadow-md"
                        style={{
                          backgroundColor: 'rgba(250,249,246,0.9)',
                          color: '#141413',
                          border: '1px solid rgba(20,20,19,0.12)',
                        }}
                      >
                        <ChevronLeft size={18} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          handleStepSlide(1);
                        }}
                        aria-label="Next category slide"
                        className="absolute right-3 top-[42%] -translate-y-1/2 z-20 w-9 h-9 rounded-full flex items-center justify-center transition-all hover:scale-105 cursor-pointer shadow-md"
                        style={{
                          backgroundColor: 'rgba(250,249,246,0.9)',
                          color: '#141413',
                          border: '1px solid rgba(20,20,19,0.12)',
                        }}
                      >
                        <ChevronRight size={18} />
                      </button>
                    </>
                  )}
                </div>

                {/* Progress Indicator Bars */}
                {heroSlides.length > 1 && (
                  <div className="flex items-center justify-center gap-2 mt-4">
                    {heroSlides.map((slide, idx) => {
                      const isActive = idx === safeSlideIndex;
                      return (
                        <button
                          key={slide.id}
                          type="button"
                          onClick={() => goToSlide(idx)}
                          aria-label={`Show ${slide.categoryName}`}
                          className="h-1.5 rounded-full overflow-hidden transition-all duration-300 cursor-pointer"
                          style={{
                            width: isActive ? 32 : 10,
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

                {/* Quick-Jump Category Pills */}
                {activeCategories.length > 1 && (
                  <div
                    className="flex items-center justify-center flex-wrap gap-2 mt-4"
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
                          className="px-3 py-1 rounded-full text-[0.6rem] tracking-[0.12em] uppercase font-mono transition-all cursor-pointer"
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
                className="relative w-full max-w-[440px] sm:max-w-[470px] aspect-square rounded-xl overflow-hidden flex items-center justify-center"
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

        {/* Scroll hint */}
        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 opacity-30">
          <div className="w-px h-12" style={{ backgroundColor: 'var(--color-champagne)' }} />
          <p className="section-label" style={{ color: 'var(--color-ivory)' }}>scroll</p>
        </div>
      </section>

      {/* ────────────────────────────────────────────────── */}
      {/* CATEGORY SCROLLER                                 */}
      {/* ────────────────────────────────────────────────── */}
      <section
        className="py-20 px-4 md:px-8 border-b"
        style={{ borderColor: 'var(--color-hairline)', backgroundColor: 'var(--color-alabaster)' }}
      >
        <div className="max-w-screen-xl mx-auto">
          <div className="flex items-end justify-between mb-10">
            <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '2.5rem', color: 'var(--color-espresso)', fontWeight: 300 }}>
              By Category
            </h2>
            <Link to="/collections/all" className="flex items-center gap-2 section-label hover:opacity-60 transition-opacity" style={{ color: 'var(--color-stone)' }}>
              View All <ArrowRight size={12} />
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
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
      <section className="py-20 px-4 md:px-8" style={{ backgroundColor: 'var(--color-ivory)' }}>
        <div className="max-w-screen-xl mx-auto">
          <div className="flex items-end justify-between mb-10">
            <div>
              <p className="section-label mb-2">Most Authored</p>
              <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '2.5rem', color: 'var(--color-espresso)', fontWeight: 300 }}>
                Community Favourites
              </h2>
            </div>
            <Link to="/collections/all" className="section-label hover:opacity-60 transition-opacity flex items-center gap-2" style={{ color: 'var(--color-stone)' }}>
              Full Collection <ArrowRight size={12} />
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {featuredProducts.map((product) => {
              const displayPrice = product.price ?? product.baseCraftsmanshipFee;
              const isConfigurable = product.isConfigurable !== false;
              const productHref = isConfigurable ? `/configure/${product.slug}` : `/products/${product.slug}`;
              return (
                <Link
                  key={product.id}
                  to={productHref}
                  className="group block border transition-all hover:border-[var(--color-champagne)]"
                  style={{ borderColor: 'var(--color-hairline)', backgroundColor: 'var(--color-alabaster)' }}
                >
                  <div
                    className="aspect-square flex items-center justify-center overflow-hidden p-2"
                    style={{ backgroundColor: getPrimaryProductImage(product) ? '#FFFFFF' : product.imagePlaceholderColor + '18' }}
                  >
                    <ProductImage
                      src={getPrimaryProductImage(product)}
                      alt={product.name}
                      className="w-full h-full object-contain transition-transform duration-500 group-hover:scale-105"
                      fallback={
                        <div
                          className="w-24 h-24 rounded-full transition-transform group-hover:scale-110"
                          style={{ backgroundColor: product.imagePlaceholderColor + '60' }}
                        />
                      }
                    />
                  </div>
                  <div className="p-4">
                    {product.isBestseller && (
                      <p className="section-label mb-1" style={{ color: 'var(--color-champagne)' }}>Bestseller</p>
                    )}
                    <p style={{ fontFamily: 'var(--font-serif)', fontSize: '1.1rem', color: 'var(--color-espresso)', fontWeight: 300 }}>
                      {product.name}
                    </p>
                    <p className="text-xs mt-1 line-clamp-2" style={{ color: 'var(--color-stone)' }}>{product.shortDescription}</p>
                    <p className="mt-3" style={{ fontFamily: 'var(--font-serif)', fontSize: '1.15rem', color: 'var(--color-espresso)' }}>
                      {isConfigurable ? `From ${formatPrice(displayPrice, currency)}` : formatPrice(displayPrice, currency)}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* ────────────────────────────────────────────────── */}
      {/* AUTHORED BY YOU — Community Carousel              */}
      {/* ────────────────────────────────────────────────── */}
      <section
        className="py-20 border-t border-b"
        style={{ borderColor: 'var(--color-hairline)', backgroundColor: 'var(--color-alabaster)' }}
      >
        <div className="max-w-screen-xl mx-auto px-4 md:px-8">
          <div className="flex items-end justify-between mb-10">
            <div>
              <p className="section-label mb-2" style={{ color: 'var(--color-champagne)' }}>Authored By You</p>
              <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '2.5rem', color: 'var(--color-espresso)', fontWeight: 300 }}>
                The Community's Designs
              </h2>
            </div>
          </div>
        </div>

        {/* Horizontal scroll carousel */}
        <div
          ref={carouselRef}
          className="overflow-x-auto pb-4 px-4 md:px-8"
          style={{ scrollbarWidth: 'none' }}
        >
          <div className="flex gap-4 w-max max-w-none">
            {COMMUNITY_DESIGNS.map((design) => (
              <div
                key={design.id}
                className="w-72 flex-shrink-0 border group"
                style={{ borderColor: 'var(--color-hairline)', backgroundColor: 'var(--color-ivory)' }}
              >
                {/* Visual */}
                <div
                  className="h-48 flex items-center justify-center relative overflow-hidden"
                  style={{ backgroundColor: design.accentColor + '18' }}
                >
                  <div
                    className="w-20 h-20 rounded-full"
                    style={{ backgroundColor: design.accentColor + '50' }}
                  />
                  {/* Timestamp overlay */}
                  <div className="absolute top-3 right-3">
                    <span className="font-mono text-[0.6rem] tracking-widest" style={{ color: 'var(--color-stone)' }}>
                      {design.timestamp}
                    </span>
                  </div>
                </div>

                {/* Info */}
                <div className="p-4">
                  <p className="section-label mb-1" style={{ color: 'var(--color-champagne)' }}>
                    {design.authorHandle}
                  </p>
                  <div className="sku-badge mb-2">{design.sku}</div>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--color-stone)' }}>
                    {design.description}
                  </p>
                  <div className="flex items-center justify-between mt-4">
                    <div className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--color-stone)', fontFamily: 'var(--font-mono)' }}>
                      <Heart size={12} />
                      <span>{design.likes.toLocaleString()}</span>
                    </div>
                    <button
                      onClick={() => navigate(`/configure/${catalog.find(p => p.id === design.productId)?.slug}?sku=${design.sku}`)}
                      className="text-[0.65rem] tracking-widest uppercase font-mono px-3 py-1.5 transition-all border hover:bg-[var(--color-espresso)] hover:text-[var(--color-ivory)] hover:border-[var(--color-espresso)]"
                      style={{ borderColor: 'var(--color-champagne)', color: 'var(--color-champagne)' }}
                    >
                      Configure This
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ────────────────────────────────────────────────── */}
      {/* OUR STANDARDS — 4-Tab Matrix                      */}
      {/* ────────────────────────────────────────────────── */}
      <section
        id="standards"
        className="py-20 px-4 md:px-8 border-b"
        style={{ borderColor: 'var(--color-hairline)', backgroundColor: 'var(--color-espresso)' }}
      >
        <div className="max-w-screen-xl mx-auto">
          <p className="section-label mb-3" style={{ color: 'var(--color-champagne)' }}>Our Standards</p>
          <h2 className="mb-12" style={{ fontFamily: 'var(--font-serif)', fontSize: '2.5rem', color: 'var(--color-alabaster)', fontWeight: 300 }}>
            Four Commitments. No Compromise.
          </h2>

          {/* Tab headers */}
          <div
            className="flex border-b mb-0"
            style={{ borderColor: 'rgba(255,255,255,0.1)' }}
          >
            {STANDARDS.map((s, i) => (
              <button
                key={s.number}
                onClick={() => setActiveStandard(i)}
                className="flex-1 pb-4 text-left transition-all"
                style={{
                  borderBottom: `2px solid ${activeStandard === i ? 'var(--color-champagne)' : 'transparent'}`,
                  marginBottom: '-1px',
                }}
              >
                <p className="section-label mb-1" style={{ color: activeStandard === i ? 'var(--color-champagne)' : 'rgba(255,255,255,0.4)' }}>
                  {s.number}
                </p>
                <p style={{ fontFamily: 'var(--font-serif)', fontSize: '1.1rem', color: activeStandard === i ? 'var(--color-alabaster)' : 'rgba(255,255,255,0.5)', fontWeight: 300 }}>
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
            className="pt-10 grid md:grid-cols-2 gap-12"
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
                  className="inline-flex items-center gap-2 mt-8 text-[0.7rem] tracking-widest uppercase font-mono transition-colors"
                  style={{ color: 'var(--color-champagne)' }}
                >
                  Commission a Bespoke Piece <ArrowRight size={12} />
                </Link>
              )}
            </div>
          </motion.div>
        </div>
      </section>

      {/* ────────────────────────────────────────────────── */}
      {/* PRESS TICKER                                       */}
      {/* ────────────────────────────────────────────────── */}
      <section
        className="py-14 overflow-hidden border-b"
        style={{ borderColor: 'var(--color-hairline)', backgroundColor: 'var(--color-ivory)' }}
      >
        <p className="section-label text-center mb-8">As Seen In</p>
        <div className="overflow-hidden">
          <div className="ticker-track">
            {[...PRESS_QUOTES, ...PRESS_QUOTES].map((quote, i) => (
              <div
                key={i}
                className="flex-shrink-0 px-10 py-2 flex items-center gap-8"
              >
                <span
                  className="text-[0.65rem] tracking-[0.2em] uppercase"
                  style={{ fontFamily: 'var(--font-mono)', color: 'var(--color-champagne)', whiteSpace: 'nowrap' }}
                >
                  {quote.publication}
                </span>
                <span
                  className="max-w-xs text-sm italic"
                  style={{ fontFamily: 'var(--font-serif)', color: 'var(--color-stone)', whiteSpace: 'nowrap' }}
                >
                  "{quote.quote.slice(0, 60)}..."
                </span>
                <span style={{ color: 'var(--color-hairline)' }}>·</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ────────────────────────────────────────────────── */}
      {/* CTA BAND                                          */}
      {/* ────────────────────────────────────────────────── */}
      <section className="py-24 px-4 text-center" style={{ backgroundColor: 'var(--color-alabaster)' }}>
        <p className="section-label mb-4">Begin Your Commission</p>
        <h2 className="mb-6" style={{ fontFamily: 'var(--font-serif)', fontSize: '3.5rem', color: 'var(--color-espresso)', fontWeight: 300 }}>
          What will you author?
        </h2>
        <p className="max-w-md mx-auto mb-10 leading-relaxed" style={{ color: 'var(--color-stone)', fontFamily: 'var(--font-sans)' }}>
          Configure your piece online. Approve the 3D CAD render. Receive your heirloom.
        </p>
        <Link
          to="/configure/signature-5-stone-ring"
          className="inline-flex px-10 py-4 text-[0.75rem] tracking-[0.15em] uppercase font-mono transition-all hover:opacity-90"
          style={{ backgroundColor: 'var(--color-espresso)', color: 'var(--color-ivory)' }}
        >
          Start Configuring
        </Link>
      </section>
    </div>
  );
}
