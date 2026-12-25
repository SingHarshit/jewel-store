import { useState } from 'react';
import { ArrowRight, Check, AlertCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

type Step = 1 | 2 | 3 | 4 | 5;

const STEPS: { number: Step; title: string; description: string }[] = [
  { number: 1, title: 'Your Vision', description: 'Tell us about the piece you have in mind — the occasion, the person, any reference images or sketches.' },
  { number: 2, title: 'Stone Selection', description: 'Select your preferred gemstone type, origin, and approximate carat weight. Our gemologist will curate options.' },
  { number: 3, title: 'Metal & Craft', description: 'Choose your preferred metal and purity. We\'ll discuss the setting, finish, and any technical constraints.' },
  { number: 4, title: 'Commission Brief', description: 'We\'ll compile your brief and provide a quotation within 48 hours, including a full scope of work.' },
  { number: 5, title: 'Review & Begin', description: 'Review your commission agreement, approve the scope, and your heirloom creation begins.' },
];

const OCCASIONS = ['Engagement', 'Anniversary', 'Self-purchase', 'Wedding', 'Birthday', 'Heirloom Re-set', 'Other'];
const BUDGETS = ['₹10,000–₹25,000', '₹25,000–₹50,000', '₹50,000–₹1,00,000', '₹1,00,000–₹2,50,000', '₹2,50,000+'];
const TIMELINES = ['Within 3 months', '3–6 months', '6–12 months', 'Over 12 months', 'No deadline'];

const TERMS = [
  'I understand this is a bespoke commission with a minimum 8-week lead time',
  'I agree that a 30% deposit is required upon signing the commission agreement',
  'I acknowledge that bespoke pieces are non-returnable once in production',
];

interface BespokeForm {
  name: string;
  email: string;
  phone: string;
  occasion: string;
  vision: string;
  stonePreference: string;
  budgetRange: string;
  timeline: string;
  referenceLink: string;
  engraving: string;
}

type FieldErrors = Partial<Record<keyof BespokeForm | 'terms', string>>;

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function isValidOptionalUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export default function BespokePage() {
  const [currentStep, setCurrentStep] = useState<Step>(1);
  const [submitted, setSubmitted] = useState(false);
  const [commissionRef, setCommissionRef] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitBanner, setSubmitBanner] = useState<string | null>(null);
  const [acceptedTerms, setAcceptedTerms] = useState<boolean[]>(() => TERMS.map(() => false));
  const [form, setForm] = useState<BespokeForm>({
    name: '', email: '', phone: '', occasion: '', vision: '',
    stonePreference: '', budgetRange: '', timeline: '', referenceLink: '', engraving: '',
  });

  const update = (key: keyof BespokeForm, value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
    setSubmitBanner(null);
  };

  const toggleTerm = (idx: number) => {
    setAcceptedTerms((prev) => prev.map((checked, i) => (i === idx ? !checked : checked)));
    setErrors((prev) => {
      if (!prev.terms) return prev;
      const copy = { ...prev };
      delete copy.terms;
      return copy;
    });
    setSubmitBanner(null);
  };

  const validateStep = (step: Step): FieldErrors => {
    const next: FieldErrors = {};
    if (step === 1) {
      if (!form.name.trim()) next.name = 'Please enter your name.';
      if (!form.email.trim()) next.email = 'Please enter your email address.';
      else if (!isValidEmail(form.email)) next.email = 'Please enter a valid email address.';
      if (!form.occasion) next.occasion = 'Please select an occasion.';
      if (!form.vision.trim()) next.vision = 'Please describe your vision for the piece.';
    } else if (step === 2) {
      if (!form.stonePreference.trim()) next.stonePreference = 'Please share your stone preference.';
      if (!isValidOptionalUrl(form.referenceLink)) {
        next.referenceLink = 'Please enter a valid link starting with https:// or http://.';
      }
    } else if (step === 3) {
      if (!form.budgetRange) next.budgetRange = 'Please select a budget range.';
      if (!form.timeline) next.timeline = 'Please select a preferred timeline.';
    }
    return next;
  };

  const getMissingSummary = (): string[] => {
    const missing: string[] = [];
    if (!form.name.trim()) missing.push('Name');
    if (!form.email.trim() || !isValidEmail(form.email)) missing.push('Valid Email');
    if (!form.occasion) missing.push('Occasion');
    if (!form.vision.trim()) missing.push('Vision description');
    if (!form.stonePreference.trim()) missing.push('Stone preference');
    if (!isValidOptionalUrl(form.referenceLink)) missing.push('Valid reference link');
    if (!form.budgetRange) missing.push('Budget range');
    if (!form.timeline) missing.push('Preferred timeline');
    if (!acceptedTerms.every(Boolean)) missing.push('All 3 commission acknowledgments');
    return missing;
  };

  const missingItems = getMissingSummary();
  const canSubmit = missingItems.length === 0;

  const nextStep = () => {
    const stepErrors = validateStep(currentStep);
    if (Object.keys(stepErrors).length > 0) {
      setErrors(stepErrors);
      setSubmitBanner('Please complete the required fields before continuing.');
      return;
    }
    setErrors({});
    setSubmitBanner(null);
    setCurrentStep((s) => Math.min(5, s + 1) as Step);
  };

  const prevStep = () => {
    setErrors({});
    setSubmitBanner(null);
    setCurrentStep((s) => Math.max(1, s - 1) as Step);
  };

  const handleSubmit = () => {
    const allErrors: FieldErrors = {
      ...validateStep(1),
      ...validateStep(2),
      ...validateStep(3),
    };
    if (!acceptedTerms.every(Boolean)) {
      allErrors.terms = 'Please acknowledge and check all three terms before submitting.';
    }

    if (Object.keys(allErrors).length > 0) {
      setErrors(allErrors);
      setSubmitBanner(
        `Please complete the remaining required items before submitting: ${getMissingSummary().join(', ')}.`
      );
      return;
    }

    setErrors({});
    setSubmitBanner(null);
    setCommissionRef(`HRS-BSPK-${Date.now().toString().slice(-6)}`);
    setSubmitted(true);
  };

  return (
    <div className="animate-fade-up">
      {/* Hero */}
      <section
        className="py-24 px-4 md:px-8 border-b"
        style={{ borderColor: 'var(--color-hairline)', backgroundColor: 'var(--color-espresso)' }}
      >
        <div className="max-w-3xl mx-auto text-center">
          <p className="section-label mb-4" style={{ color: 'var(--color-champagne)' }}>Bespoke Commission</p>
          <h1 style={{ fontFamily: 'var(--font-serif)', fontSize: '4rem', color: 'var(--color-alabaster)', fontWeight: 300, lineHeight: 1.1 }}>
            One-of-a-kind.<br />
            <em style={{ color: 'var(--color-champagne)' }}>Crafted entirely for you.</em>
          </h1>
          <p className="mt-6 max-w-xl mx-auto leading-relaxed" style={{ color: 'rgba(243,241,236,0.65)', fontFamily: 'var(--font-sans)' }}>
            For pieces beyond our configurator — heirloom resets, rare stones, or truly one-of-one commissions.
            Our master jeweller works with you from first sketch to final polishing.
          </p>
        </div>
      </section>

      {/* Multi-step form */}
      <section className="py-20 px-4 md:px-8 border-b" style={{ borderColor: 'var(--color-hairline)' }}>
        <div className="max-w-3xl mx-auto">

          {!submitted ? (
            <>
              {/* Progress */}
              <div className="flex items-center gap-2 mb-12">
                {STEPS.map((step) => (
                  <div key={step.number} className="flex items-center gap-2">
                    <div
                      className="w-7 h-7 flex items-center justify-center text-xs font-mono transition-all"
                      style={{
                        backgroundColor: currentStep > step.number ? 'var(--color-espresso)' : currentStep === step.number ? 'var(--color-champagne)' : 'var(--color-ivory)',
                        color: currentStep >= step.number ? (currentStep === step.number ? 'var(--color-espresso)' : 'var(--color-ivory)') : 'var(--color-stone)',
                        border: `1px solid ${currentStep >= step.number ? (currentStep === step.number ? 'var(--color-champagne)' : 'var(--color-espresso)') : 'var(--color-hairline)'}`,
                      }}
                    >
                      {currentStep > step.number ? <Check size={12} /> : step.number}
                    </div>
                    {step.number < 5 && (
                      <div
                        className="h-px w-8 md:w-16"
                        style={{ backgroundColor: currentStep > step.number ? 'var(--color-espresso)' : 'var(--color-hairline)' }}
                      />
                    )}
                  </div>
                ))}
              </div>

              {/* Step header */}
              <div className="mb-8">
                <p className="section-label mb-2" style={{ color: 'var(--color-champagne)' }}>
                  Step {currentStep} of 5
                </p>
                <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '2rem', color: 'var(--color-espresso)', fontWeight: 300 }}>
                  {STEPS[currentStep - 1].title}
                </h2>
                <p className="mt-2" style={{ color: 'var(--color-stone)', fontFamily: 'var(--font-sans)' }}>
                  {STEPS[currentStep - 1].description}
                </p>
              </div>

              {/* Step content */}
              <AnimatePresence mode="wait">
                <motion.div
                  key={currentStep}
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  transition={{ duration: 0.3 }}
                >
                  {currentStep === 1 && (
                    <div className="space-y-6">
                      <div className="grid md:grid-cols-2 gap-4">
                        <div>
                          <label className="section-label block mb-2">Your Name *</label>
                          <input
                            className="input-underline"
                            placeholder="Alexandra Chen"
                            value={form.name}
                            onChange={e => update('name', e.target.value)}
                            required
                          />
                          {errors.name && <p className="text-xs mt-1.5" style={{ color: '#CC2244' }}>{errors.name}</p>}
                        </div>
                        <div>
                          <label className="section-label block mb-2">Email Address *</label>
                          <input
                            className="input-underline"
                            type="email"
                            placeholder="alex@example.com"
                            value={form.email}
                            onChange={e => update('email', e.target.value)}
                            required
                          />
                          {errors.email && <p className="text-xs mt-1.5" style={{ color: '#CC2244' }}>{errors.email}</p>}
                        </div>
                      </div>
                      <div>
                        <label className="section-label block mb-2">Occasion *</label>
                        <div className="flex flex-wrap gap-2">
                          {OCCASIONS.map((occ) => (
                            <button
                              type="button"
                              key={occ}
                              onClick={() => update('occasion', occ)}
                              className="px-4 py-2 text-sm border transition-all font-sans cursor-pointer"
                              style={{
                                borderColor: form.occasion === occ ? 'var(--color-espresso)' : 'var(--color-hairline)',
                                backgroundColor: form.occasion === occ ? 'var(--color-espresso)' : 'transparent',
                                color: form.occasion === occ ? 'var(--color-ivory)' : 'var(--color-stone)',
                              }}
                            >
                              {occ}
                            </button>
                          ))}
                        </div>
                        {errors.occasion && <p className="text-xs mt-1.5" style={{ color: '#CC2244' }}>{errors.occasion}</p>}
                      </div>
                      <div>
                        <label className="section-label block mb-2">Describe Your Vision *</label>
                        <textarea
                          className="input-underline resize-none"
                          rows={4}
                          placeholder="Tell us about the piece — the feeling, the reference, the person it's for..."
                          value={form.vision}
                          onChange={e => update('vision', e.target.value)}
                          required
                        />
                        {errors.vision && <p className="text-xs mt-1.5" style={{ color: '#CC2244' }}>{errors.vision}</p>}
                      </div>
                    </div>
                  )}

                  {currentStep === 2 && (
                    <div className="space-y-6">
                      <div>
                        <label className="section-label block mb-2">Stone Preference *</label>
                        <textarea
                          className="input-underline resize-none"
                          rows={3}
                          placeholder="E.g. natural Ceylon sapphire, oval cut, approximately 2ct, unheated preferred..."
                          value={form.stonePreference}
                          onChange={e => update('stonePreference', e.target.value)}
                          required
                        />
                        {errors.stonePreference && <p className="text-xs mt-1.5" style={{ color: '#CC2244' }}>{errors.stonePreference}</p>}
                      </div>
                      <div>
                        <label className="section-label block mb-2">Reference Image / Moodboard Link (optional)</label>
                        <input
                          className="input-underline"
                          type="url"
                          placeholder="https://pinterest.com/..."
                          value={form.referenceLink}
                          onChange={e => update('referenceLink', e.target.value)}
                        />
                        {errors.referenceLink && <p className="text-xs mt-1.5" style={{ color: '#CC2244' }}>{errors.referenceLink}</p>}
                      </div>
                    </div>
                  )}

                  {currentStep === 3 && (
                    <div className="space-y-6">
                      <div>
                        <label className="section-label block mb-3">Budget Range *</label>
                        <div className="flex flex-wrap gap-2">
                          {BUDGETS.map((b) => (
                            <button
                              type="button"
                              key={b}
                              onClick={() => update('budgetRange', b)}
                              className="px-4 py-2 text-sm font-mono border transition-all cursor-pointer"
                              style={{
                                borderColor: form.budgetRange === b ? 'var(--color-espresso)' : 'var(--color-hairline)',
                                backgroundColor: form.budgetRange === b ? 'var(--color-espresso)' : 'transparent',
                                color: form.budgetRange === b ? 'var(--color-ivory)' : 'var(--color-stone)',
                              }}
                            >
                              {b}
                            </button>
                          ))}
                        </div>
                        {errors.budgetRange && <p className="text-xs mt-1.5" style={{ color: '#CC2244' }}>{errors.budgetRange}</p>}
                      </div>
                      <div>
                        <label className="section-label block mb-3">Preferred Timeline *</label>
                        <div className="flex flex-wrap gap-2">
                          {TIMELINES.map((t) => (
                            <button
                              type="button"
                              key={t}
                              onClick={() => update('timeline', t)}
                              className="px-4 py-2 text-sm font-sans border transition-all cursor-pointer"
                              style={{
                                borderColor: form.timeline === t ? 'var(--color-espresso)' : 'var(--color-hairline)',
                                backgroundColor: form.timeline === t ? 'var(--color-espresso)' : 'transparent',
                                color: form.timeline === t ? 'var(--color-ivory)' : 'var(--color-stone)',
                              }}
                            >
                              {t}
                            </button>
                          ))}
                        </div>
                        {errors.timeline && <p className="text-xs mt-1.5" style={{ color: '#CC2244' }}>{errors.timeline}</p>}
                      </div>
                    </div>
                  )}

                  {currentStep === 4 && (
                    <div className="space-y-6">
                      <div
                        className="p-6"
                        style={{ backgroundColor: 'var(--color-ivory)', border: '1px solid var(--color-hairline)' }}
                      >
                        <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.3rem', color: 'var(--color-espresso)', fontWeight: 300, marginBottom: 12 }}>
                          Your Commission Brief
                        </h3>
                        {[
                          ['Name', form.name.trim()],
                          ['Email', form.email.trim()],
                          ['Occasion', form.occasion],
                          ['Vision', form.vision.trim()],
                          ['Stone Preference', form.stonePreference.trim()],
                          ['Budget', form.budgetRange],
                          ['Timeline', form.timeline],
                        ].map(([label, value]) => (
                          <div key={label} className="flex gap-4 py-2 border-b" style={{ borderColor: 'var(--color-hairline)' }}>
                            <span className="section-label w-36 flex-shrink-0">{label}</span>
                            <span
                              className="text-sm"
                              style={{
                                color: value ? 'var(--color-espresso)' : '#CC2244',
                                fontFamily: 'var(--font-sans)',
                              }}
                            >
                              {value || 'Required — please go back and fill'}
                            </span>
                          </div>
                        ))}
                      </div>
                      <div>
                        <label className="section-label block mb-2">Custom Engraving (optional)</label>
                        <input
                          className="input-underline"
                          placeholder="Special inscription for the piece..."
                          maxLength={40}
                          value={form.engraving}
                          onChange={e => update('engraving', e.target.value)}
                        />
                      </div>
                    </div>
                  )}

                  {currentStep === 5 && (
                    <div className="space-y-4">
                      <div
                        className="p-6 border-l-4"
                        style={{ borderLeftColor: 'var(--color-champagne)', backgroundColor: 'var(--color-ivory)', border: '1px solid var(--color-hairline)' }}
                      >
                        <p style={{ fontFamily: 'var(--font-serif)', fontSize: '1.3rem', color: 'var(--color-espresso)', fontWeight: 300 }}>
                          Ready to begin your commission
                        </p>
                        <p className="text-sm mt-2" style={{ color: 'var(--color-stone)' }}>
                          Submitting this form sends your brief to our master jeweller. We will respond with a
                          personalised quotation within 48 hours, along with initial sketches if appropriate.
                          There is no obligation until you sign the commission agreement.
                        </p>
                      </div>
                      {TERMS.map((term, idx) => (
                        <label key={term} className="flex items-start gap-3 cursor-pointer">
                          <input
                            type="checkbox"
                            className="mt-1 accent-[#C5A880]"
                            checked={acceptedTerms[idx]}
                            onChange={() => toggleTerm(idx)}
                          />
                          <span className="text-sm" style={{ color: 'var(--color-espresso)', fontFamily: 'var(--font-sans)' }}>{term}</span>
                        </label>
                      ))}
                      {errors.terms && (
                        <p className="text-xs flex items-center gap-1.5" style={{ color: '#CC2244' }}>
                          <AlertCircle size={13} />
                          {errors.terms}
                        </p>
                      )}
                      {!canSubmit && !submitBanner && (
                        <div
                          className="p-3 border text-xs font-mono flex items-start gap-2 mt-2"
                          style={{
                            borderColor: 'var(--color-hairline)',
                            backgroundColor: 'var(--color-ivory)',
                            color: 'var(--color-stone)',
                          }}
                        >
                          <AlertCircle size={14} className="flex-shrink-0 mt-0.5" style={{ color: 'var(--color-champagne)' }} />
                          <span>Complete to submit: {missingItems.join(', ')}</span>
                        </div>
                      )}
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>

              {/* Validation banner */}
              {submitBanner && (
                <div
                  className="mt-6 p-3.5 border text-xs font-mono flex items-center gap-2"
                  style={{
                    borderColor: '#CC2244',
                    backgroundColor: 'rgba(204,34,68,0.06)',
                    color: '#CC2244',
                  }}
                >
                  <AlertCircle size={14} className="flex-shrink-0" />
                  <span>{submitBanner}</span>
                </div>
              )}

              {/* Navigation */}
              <div className="flex items-center justify-between mt-10">
                <button
                  type="button"
                  onClick={prevStep}
                  disabled={currentStep === 1}
                  className="px-6 py-3 text-[0.65rem] tracking-widest uppercase font-mono border transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                  style={{ borderColor: 'var(--color-hairline)', color: 'var(--color-stone)' }}
                >
                  Back
                </button>
                {currentStep < 5 ? (
                  <button
                    type="button"
                    onClick={nextStep}
                    className="flex items-center gap-2 px-8 py-3 text-[0.65rem] tracking-widest uppercase font-mono transition-all hover:opacity-90 cursor-pointer"
                    style={{ backgroundColor: 'var(--color-espresso)', color: 'var(--color-ivory)' }}
                  >
                    Continue <ArrowRight size={14} />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSubmit}
                    disabled={!canSubmit}
                    className="flex items-center gap-2 px-8 py-3 text-[0.65rem] tracking-widest uppercase font-mono transition-all hover:opacity-90 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    style={{ backgroundColor: 'var(--color-champagne)', color: 'var(--color-espresso)' }}
                  >
                    Submit Commission Brief <ArrowRight size={14} />
                  </button>
                )}
              </div>
            </>
          ) : (
            /* Success state */
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              className="text-center py-16"
            >
              <div
                className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-6"
                style={{ backgroundColor: 'var(--color-champagne)' }}
              >
                <Check size={28} color="white" />
              </div>
              <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '2.5rem', color: 'var(--color-espresso)', fontWeight: 300 }}>
                Commission Submitted
              </h2>
              <p className="mt-4 max-w-md mx-auto" style={{ color: 'var(--color-stone)', fontFamily: 'var(--font-sans)' }}>
                Thank you, {form.name.trim()}. Our master jeweller will review your brief and respond
                within 48 hours with a personalised quotation. Check your email at {form.email.trim()}.
              </p>
              <div className="mt-8">
                <p className="section-label mb-2" style={{ color: 'var(--color-stone)' }}>Your Commission Reference</p>
                <div className="sku-badge inline-block">{commissionRef}</div>
              </div>
            </motion.div>
          )}
        </div>
      </section>
    </div>
  );
}
