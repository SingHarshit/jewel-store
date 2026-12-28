import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link } from 'react-router-dom';
import { CheckCircle, Shield, Truck, Sparkles, ArrowRight } from 'lucide-react';

const STANDARDS = [
  {
    id: 'craft',
    number: '01',
    icon: Sparkles,
    title: 'Handmade',
    subtitle: 'Small-Batch Craft from Jaipur',
    body: [
      'Heliora brings together handmade clothing, crochet decor, soft toys, beaded bracelets, ornaments, jewelry, and thoughtful gifts — each curated and crafted in small batches rather than mass-produced on factory lines.',
      'From stitch tension and fabric feel to bead alignment and festive finishing, every piece carries the warmth of real human hands.',
    ],
    details: [
      { label: 'Clothing & crochet', desc: 'Hand-crocheted accents, soft toys, woven bags, and everyday wearables.' },
      { label: 'Beads & bracelets', desc: 'Stretch crystal bracelets, charms, and custom color combinations.' },
      { label: 'Ornaments & jewelry', desc: 'Fancy everyday pieces, festive accessories, and statement finds.' },
      { label: 'Small-batch releases', desc: 'Fresh styles added regularly with genuine photos and honest pricing.' },
    ],
    accentColor: '#C49B66',
  },
  {
    id: 'quality',
    number: '02',
    icon: CheckCircle,
    title: 'Quality',
    subtitle: 'Checked Piece by Piece Before Packing',
    body: [
      'Before any order leaves our Jaipur workspace, every single item is inspected for finish, color accuracy, durability, and secure fittings.',
      'We photograph real products clearly and list honest descriptions so what arrives at your door matches what you fell in love with online.',
    ],
    details: [
      { label: 'Finish & stitch check', desc: 'Seams, crochet loops, clasps, and stretch cords inspected individually.' },
      { label: 'Color & count match', desc: 'Verified against your order variants, options, and gift notes.' },
      { label: 'Safe cushioning', desc: 'Protective wrapping so delicate ornaments and beads travel intact.' },
      { label: 'Gift-ready look', desc: 'Clean, neat presentation ready for birthdays, festivals, and surprises.' },
    ],
    accentColor: '#6D8C7B',
  },
  {
    id: 'shipping',
    number: '03',
    icon: Truck,
    title: 'Shipping',
    subtitle: 'Delivered Across India in 5 to 7 Business Days',
    body: [
      'Every confirmed order is carefully packed in Jaipur and dispatched to your doorstep across India with an estimated delivery window of 5 to 7 business days.',
      'As soon as your payment goes through, you receive an instant order confirmation email with your official GST Tax Invoice PDF — and tracking updates are always available inside your account.',
    ],
    details: [
      { label: '5–7 business days delivery', desc: 'Reliable doorstep delivery across serviceable Indian pin codes.' },
      { label: 'Official GST Tax Invoice', desc: 'Automatically emailed as a PDF by Heliora Elan Private Limited.' },
      { label: 'Zero hidden shipping fees', desc: 'Prices shown on the store include applicable GST with free shipping.' },
      { label: 'Live order tracking', desc: 'Check your order status anytime under Account → My Orders.' },
    ],
    accentColor: '#8A9AA8',
  },
  {
    id: 'support',
    number: '04',
    icon: Shield,
    title: 'Care & Support',
    subtitle: 'Direct Help on Email & WhatsApp',
    body: [
      'No endless chatbots — reach our team directly for custom color requests, bulk gifting inquiries, or order updates on email or WhatsApp.',
      'If an item ever arrives damaged in transit, message us with a quick photo and we will make it right promptly.',
    ],
    details: [
      { label: 'Email support', desc: 'Helioraelan.pvt.ltd@gmail.com for order help and invoices.' },
      { label: 'Official WhatsApp', desc: '+91 78788 94597 for quick questions and custom orders.' },
      { label: 'Custom & bulk gifting', desc: 'Personalized hampers for birthdays, weddings, and return gifts.' },
      { label: 'Simple care guidance', desc: 'Store jewelry dry and gently hand-wash delicate crochet or apparel.' },
    ],
    accentColor: '#B86B4B',
  },
];

const QC_POINTS = [
  { n: '01', title: 'Stitch & Cord Strength', desc: 'Crochet loops, seams, clasps, and bracelet elastic tested for daily wear.' },
  { n: '02', title: 'Color Accuracy', desc: 'Matched carefully against product listing photos and requested shade.' },
  { n: '03', title: 'Surface & Finish', desc: 'Clean beads, smooth edges, neat knots, and polished ornament details.' },
  { n: '04', title: 'Quantity & Variants', desc: 'Every size, option, charm, and gift note double-checked before sealing.' },
  { n: '05', title: 'Protective Packing', desc: 'Bubble/tissue cushioning so fragile fancy items stay safe in transit.' },
  { n: '06', title: 'Presentation', desc: 'Tidily packed and ready to unwrap or gift directly.' },
  { n: '07', title: 'GST Billing', desc: 'Accurate GST Tax Invoice generated automatically for every order.' },
  { n: '08', title: 'Address Verification', desc: 'Recipient phone, PIN code, and street checked prior to dispatch.' },
];

export default function StandardsPage() {
  const [activeTab, setActiveTab] = useState(0);
  const active = STANDARDS[activeTab];

  return (
    <div className="animate-fade-up">
      {/* Hero */}
      <section
        className="relative py-16 sm:py-24 overflow-hidden"
        style={{ backgroundColor: 'var(--color-espresso)' }}
      >
        <div
          className="absolute inset-0 opacity-15"
          style={{ background: 'radial-gradient(ellipse at 60% 40%, #C49B66 0%, transparent 70%)' }}
        />
        <div className="relative max-w-screen-xl mx-auto px-4 sm:px-8 md:px-16 text-center">
          <p className="section-label mb-4 sm:mb-6" style={{ color: 'var(--color-champagne)' }}>
            HELIORA ELAN PRIVATE LIMITED &middot; JAIPUR
          </p>
          <h1
            className="font-serif text-3xl sm:text-5xl md:text-6xl mb-5 sm:mb-6 leading-tight"
            style={{ color: 'var(--color-alabaster)', fontWeight: 500 }}
          >
            Our Promise.<br />
            <span className="italic" style={{ color: 'var(--color-champagne)' }}>Honest Craft, Delivered with Care.</span>
          </h1>
          <p
            className="max-w-xl mx-auto text-sm sm:text-base leading-relaxed"
            style={{ color: 'rgba(243,237,227,0.72)' }}
          >
            Handmade clothing, crochet, beaded bracelets, ornaments, jewelry, and fancy gifts — packed carefully in Jaipur and delivered across India in 5 to 7 business days.
          </p>
        </div>
      </section>

      {/* Tabs Section */}
      <section className="py-14 sm:py-20" style={{ backgroundColor: 'var(--color-alabaster)' }}>
        <div className="max-w-screen-xl mx-auto px-4 sm:px-8 md:px-16">
          <div
            className="flex gap-2 sm:gap-0 border-b mb-10 sm:mb-14 overflow-x-auto no-scrollbar"
            style={{ borderColor: 'var(--color-hairline)' }}
          >
            {STANDARDS.map((s, i) => (
              <button
                key={s.id}
                onClick={() => setActiveTab(i)}
                className="flex-shrink-0 min-w-[120px] sm:flex-1 py-4 px-3 sm:px-4 text-left transition-luxury relative"
                style={{
                  borderBottom: `2px solid ${activeTab === i ? s.accentColor : 'transparent'}`,
                  marginBottom: -1,
                }}
              >
                <span className="section-label block mb-1" style={{ color: activeTab === i ? s.accentColor : 'var(--color-stone)' }}>
                  {s.number}
                </span>
                <span className="font-serif text-lg sm:text-xl whitespace-nowrap" style={{ color: activeTab === i ? 'var(--color-espresso)' : 'var(--color-stone)' }}>
                  {s.title}
                </span>
              </button>
            ))}
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={active.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
              className="grid grid-cols-1 md:grid-cols-2 gap-10 md:gap-16 items-start"
            >
              <div className="space-y-5 min-w-0">
                <div className="flex items-center gap-3">
                  <div
                    className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0"
                    style={{ backgroundColor: `${active.accentColor}22`, color: active.accentColor }}
                  >
                    <active.icon size={18} />
                  </div>
                  <p className="section-label" style={{ color: active.accentColor }}>{active.title}</p>
                </div>
                <h2 className="font-serif text-3xl sm:text-4xl leading-snug" style={{ color: 'var(--color-espresso)', fontWeight: 500 }}>
                  {active.subtitle}
                </h2>
                {active.body.map((para, idx) => (
                  <p key={idx} className="text-sm sm:text-base leading-relaxed" style={{ color: 'var(--color-stone)' }}>
                    {para}
                  </p>
                ))}
              </div>

              <div className="space-y-3 min-w-0">
                {active.details.map((d) => (
                  <div
                    key={d.label}
                    className="p-4 sm:p-5 rounded-lg border"
                    style={{ backgroundColor: '#FFFFFF', borderColor: 'var(--color-hairline)' }}
                  >
                    <p className="text-sm font-semibold mb-1" style={{ color: 'var(--color-espresso)' }}>
                      {d.label}
                    </p>
                    <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--color-stone)' }}>
                      {d.desc}
                    </p>
                  </div>
                ))}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </section>

      {/* 8-Point Packing Check */}
      <section className="py-14 sm:py-20 border-t" style={{ backgroundColor: 'var(--color-ivory)', borderColor: 'var(--color-hairline)' }}>
        <div className="max-w-screen-xl mx-auto px-4 sm:px-8 md:px-16">
          <div className="mb-10">
            <p className="section-label mb-2" style={{ color: 'var(--color-clay)' }}>Before Dispatch</p>
            <h2 className="font-serif text-3xl sm:text-4xl md:text-5xl" style={{ color: 'var(--color-espresso)', fontWeight: 500 }}>
              Our 8-Point Packing Check
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            {QC_POINTS.map((point) => (
              <div
                key={point.n}
                className="p-5 rounded-lg border"
                style={{ backgroundColor: '#FFFFFF', borderColor: 'var(--color-hairline)' }}
              >
                <span className="font-serif italic text-lg block mb-2" style={{ color: 'var(--color-clay)' }}>
                  {point.n}
                </span>
                <p className="text-sm font-semibold mb-1.5" style={{ color: 'var(--color-espresso)' }}>
                  {point.title}
                </p>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--color-stone)' }}>
                  {point.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Closing CTA */}
      <section className="py-16 sm:py-20 text-center" style={{ backgroundColor: 'var(--color-espresso)' }}>
        <div className="max-w-screen-xl mx-auto px-4 sm:px-8 md:px-16">
          <h2 className="font-serif text-3xl sm:text-4xl md:text-5xl mb-5" style={{ color: 'var(--color-alabaster)', fontWeight: 500 }}>
            Ready to discover your next favourite?
          </h2>
          <p className="text-sm sm:text-base max-w-md mx-auto mb-8" style={{ color: 'rgba(243,237,227,0.68)' }}>
            Browse handmade clothing, crochet, beaded bracelets, ornaments, jewelry, and gift sets — or ask for a custom order.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              to="/collections/all"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-lg text-xs uppercase tracking-[0.14em] font-semibold"
              style={{ backgroundColor: 'var(--color-champagne)', color: 'var(--color-espresso)' }}
            >
              Shop Collections <ArrowRight size={14} />
            </Link>
            <Link
              to="/bespoke"
              className="w-full sm:w-auto inline-flex items-center justify-center px-8 py-3.5 rounded-lg text-xs uppercase tracking-[0.14em] font-semibold border"
              style={{ borderColor: 'rgba(243,237,227,0.28)', color: 'var(--color-alabaster)' }}
            >
              Custom Order
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
