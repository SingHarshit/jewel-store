import { useState } from 'react';
import { ArrowRight, Check, MessageCircle, Mail, Loader2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { customOrdersApi } from '../services/api';

const CATEGORIES = [
  'Handmade Clothing',
  'Crochet & Soft Toys',
  'Beaded Bracelets',
  'Ornaments & Jewelry',
  'Woven Bags & Decor',
  'Gift Hampers / Return Gifts',
  'Other Fancy Item',
];

const BUDGETS = ['Under ₹500', '₹500 – ₹1,500', '₹1,500 – ₹3,500', '₹3,500 – ₹7,500', '₹7,500+ (Bulk / Hamper)'];
const TIMELINES = ['Within 7 days', '1–2 weeks', '2–4 weeks', 'Flexible'];

export default function BespokePage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [quantity, setQuantity] = useState('1');
  const [budget, setBudget] = useState(BUDGETS[1]);
  const [timeline, setTimeline] = useState(TIMELINES[1]);
  const [details, setDetails] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [requestNumber, setRequestNumber] = useState<string | null>(null);

  const buildSummaryMessage = (refNo?: string | null) =>
    [
      `Hi Heliora! Regarding custom order request ${refNo || ''}:`,
      '',
      `Name: ${name.trim()}`,
      `Phone: ${phone.trim() || 'Not provided'}`,
      `Email: ${email.trim()}`,
      `Category: ${category}`,
      `Quantity: ${quantity || '1'}`,
      `Budget: ${budget}`,
      `Timeline: ${timeline}`,
      `Details / Colors / Size: ${details.trim()}`,
    ].join('\n');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || details.trim().length < 5) {
      setError('Please enter your name, email, and at least a short description of what you would like made.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const created = await customOrdersApi.submit({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
        category,
        quantity: Math.max(1, parseInt(quantity, 10) || 1),
        budget,
        timeline,
        details: details.trim(),
      });
      setRequestNumber(created.requestNumber);
    } catch (err: any) {
      const msg =
        err?.response?.data?.error?.message ||
        err?.response?.data?.message ||
        'Could not save your request right now. Please try again or reach us on WhatsApp.';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (requestNumber) {
    const waHref = `https://wa.me/917878894597?text=${encodeURIComponent(buildSummaryMessage(requestNumber))}`;
    const mailHref = `mailto:Helioraelan.pvt.ltd@gmail.com?subject=${encodeURIComponent(`Custom Order ${requestNumber} — ${category}`)}&body=${encodeURIComponent(buildSummaryMessage(requestNumber))}`;

    return (
      <div className="max-w-xl mx-auto px-4 py-16 sm:py-24 text-center space-y-6 animate-fade-up">
        <div
          className="w-16 h-16 rounded-full flex items-center justify-center mx-auto"
          style={{ backgroundColor: '#EAF4EE', border: '1px solid #BCE5CC', color: '#146C3B' }}
        >
          <Check size={28} />
        </div>
        <div>
          <p className="section-label mb-2" style={{ color: 'var(--color-champagne-dark)' }}>
            Request Saved &bull; {requestNumber}
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl" style={{ color: 'var(--color-espresso)', fontWeight: 500 }}>
            We&rsquo;ve received your custom order!
          </h1>
        </div>
        <p className="text-sm leading-relaxed" style={{ color: 'var(--color-stone)' }}>
          Your request is saved with our Jaipur team and a confirmation has been sent to <strong>{email}</strong>.
          We&rsquo;ll reach out shortly with colors, pricing, and delivery timelines. Want to share reference photos? Send them on WhatsApp below!
        </p>
        <div className="flex flex-col sm:flex-row justify-center gap-3 pt-2">
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-lg text-xs font-semibold uppercase tracking-wider text-white"
            style={{ backgroundColor: '#1E8E4E' }}
          >
            <MessageCircle size={15} /> Share Photos on WhatsApp
          </a>
          <a
            href={mailHref}
            className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-lg text-xs font-semibold uppercase tracking-wider border"
            style={{ borderColor: 'var(--color-espresso)', color: 'var(--color-espresso)' }}
          >
            <Mail size={15} /> Email Us
          </a>
        </div>
        <div className="pt-4">
          <Link to="/collections/all" className="text-xs uppercase tracking-widest font-semibold underline" style={{ color: 'var(--color-stone)' }}>
            Continue Shopping
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="animate-fade-up">
      {/* Header */}
      <section className="py-12 sm:py-16 px-4 text-center border-b" style={{ backgroundColor: 'var(--color-ivory)', borderColor: 'var(--color-hairline)' }}>
        <p className="section-label mb-3" style={{ color: 'var(--color-clay)' }}>Made to Match Your Idea</p>
        <h1 className="font-serif text-3xl sm:text-5xl mb-3" style={{ color: 'var(--color-espresso)', fontWeight: 500 }}>
          Custom Handmade Orders
        </h1>
        <p className="max-w-lg mx-auto text-sm sm:text-base leading-relaxed" style={{ color: 'var(--color-stone)' }}>
          Want a crochet item in custom colors, matching beaded bracelets, handmade clothing in your size, or bulk gift hampers? Share your idea and we&rsquo;ll craft it with care.
        </p>
      </section>

      {/* Form */}
      <section className="max-w-2xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
        <form onSubmit={handleSubmit} className="space-y-6 p-5 sm:p-8 rounded-xl border bg-white" style={{ borderColor: 'var(--color-hairline)' }}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="section-label block mb-1.5">Your Name *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Ananya Sharma"
                className="w-full px-3.5 py-2.5 rounded-lg border text-sm outline-none focus:border-[var(--color-champagne)]"
                style={{ borderColor: 'var(--color-hairline)', backgroundColor: '#FAF8F4' }}
              />
            </div>
            <div>
              <label className="section-label block mb-1.5">Email Address *</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3.5 py-2.5 rounded-lg border text-sm outline-none focus:border-[var(--color-champagne)]"
                style={{ borderColor: 'var(--color-hairline)', backgroundColor: '#FAF8F4' }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="section-label block mb-1.5">WhatsApp / Phone</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full px-3.5 py-2.5 rounded-lg border text-sm outline-none focus:border-[var(--color-champagne)]"
                style={{ borderColor: 'var(--color-hairline)', backgroundColor: '#FAF8F4' }}
              />
            </div>
            <div>
              <label className="section-label block mb-1.5">Quantity</label>
              <input
                type="number"
                min={1}
                max={1000}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border text-sm outline-none focus:border-[var(--color-champagne)]"
                style={{ borderColor: 'var(--color-hairline)', backgroundColor: '#FAF8F4' }}
              />
            </div>
          </div>

          <div>
            <label className="section-label block mb-2">Category</label>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className="px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors"
                  style={{
                    borderColor: category === cat ? 'var(--color-espresso)' : 'var(--color-hairline)',
                    backgroundColor: category === cat ? 'var(--color-espresso)' : '#FAF8F4',
                    color: category === cat ? 'var(--color-alabaster)' : 'var(--color-espresso)',
                  }}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="section-label block mb-1.5">Estimated Budget</label>
              <select
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border text-sm outline-none"
                style={{ borderColor: 'var(--color-hairline)', backgroundColor: '#FAF8F4' }}
              >
                {BUDGETS.map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
            </div>
            <div>
              <label className="section-label block mb-1.5">When do you need it?</label>
              <select
                value={timeline}
                onChange={(e) => setTimeline(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border text-sm outline-none"
                style={{ borderColor: 'var(--color-hairline)', backgroundColor: '#FAF8F4' }}
              >
                {TIMELINES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className="section-label block mb-1.5">Tell us what you have in mind *</label>
            <textarea
              rows={4}
              required
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Colors, size, theme, name/gift note, reference idea..."
              className="w-full px-3.5 py-2.5 rounded-lg border text-sm outline-none focus:border-[var(--color-champagne)] resize-y"
              style={{ borderColor: 'var(--color-hairline)', backgroundColor: '#FAF8F4' }}
            />
          </div>

          {error && <p className="text-xs font-medium text-red-700">{error}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-lg text-xs font-semibold uppercase tracking-[0.14em] transition-opacity hover:opacity-90 disabled:opacity-60"
            style={{ backgroundColor: 'var(--color-espresso)', color: 'var(--color-alabaster)' }}
          >
            {submitting ? (
              <>
                <Loader2 size={14} className="animate-spin" /> Submitting Request...
              </>
            ) : (
              <>
                Submit Custom Order Request <ArrowRight size={14} />
              </>
            )}
          </button>

          <p className="text-[0.7rem] text-center" style={{ color: 'var(--color-stone)' }}>
            Direct contact: <strong>+91 78788 94597</strong> (WhatsApp) &middot; <strong>Helioraelan.pvt.ltd@gmail.com</strong>
          </p>
        </form>
      </section>
    </div>
  );
}
