import { Tag, Sparkles } from 'lucide-react';
import { formatPrice, formatBNPL } from '../../utils/pricingEngine';
import type { Currency } from '../../types/jewelry';

interface PriceDisplayProps {
  price: number;
  compareAtPrice?: number | null;
  currency: Currency;
  prefix?: string;
  size?: 'card' | 'hero' | 'detail';
  showBnpl?: boolean;
  showSavingsBar?: boolean;
}

export function getDiscountInfo(price: number, compareAtPrice?: number | null) {
  const selling = Number(price) || 0;
  const mrp = compareAtPrice !== null && compareAtPrice !== undefined ? Number(compareAtPrice) : 0;
  if (!Number.isFinite(mrp) || mrp <= selling || selling <= 0) {
    return { hasDiscount: false, mrp: 0, discountPercent: 0, savings: 0 };
  }
  const savings = mrp - selling;
  const discountPercent = Math.round((savings / mrp) * 100);
  return {
    hasDiscount: discountPercent >= 1,
    mrp,
    discountPercent,
    savings,
  };
}

export default function PriceDisplay({
  price,
  compareAtPrice,
  currency,
  prefix = '',
  size = 'card',
  showBnpl = false,
  showSavingsBar = false,
}: PriceDisplayProps) {
  const { hasDiscount, mrp, discountPercent, savings } = getDiscountInfo(price, compareAtPrice);

  if (size === 'detail') {
    return (
      <div className="space-y-3">
        <div className="flex items-center flex-wrap gap-3">
          <span
            className="text-3xl sm:text-4xl font-semibold tracking-tight"
            style={{ color: 'var(--color-espresso)' }}
          >
            {prefix}{formatPrice(price, currency)}
          </span>

          {hasDiscount && (
            <>
              <span
                className="text-lg line-through decoration-1"
                style={{ color: '#8C877E' }}
              >
                {formatPrice(mrp, currency)}
              </span>
              <span
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold tracking-wide"
                style={{
                  backgroundColor: '#E8F7EE',
                  color: '#157A43',
                  border: '1px solid #BCE5CC',
                }}
              >
                <Tag size={11} />
                {discountPercent}% OFF
              </span>
            </>
          )}
        </div>

        <div className="flex items-center flex-wrap gap-3 text-xs" style={{ color: 'var(--color-stone)' }}>
          <span>Inclusive of all taxes</span>
          {showBnpl && (
            <>
              <span className="opacity-40">•</span>
              <span>or 4× {formatBNPL(price, currency)} interest-free</span>
            </>
          )}
        </div>

        {hasDiscount && showSavingsBar && (
          <div
            className="rounded-xl p-3 border"
            style={{
              background: 'linear-gradient(135deg, #F0FBF4 0%, #FAF7F0 100%)',
              borderColor: '#C9E9D5',
            }}
          >
            <div className="flex items-center justify-between gap-2 text-xs mb-2">
              <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: '#146C3B' }}>
                <Sparkles size={13} />
                You save {formatPrice(savings, currency)} on this drop
              </span>
              <span className="font-mono text-[0.65rem] uppercase tracking-wider font-semibold" style={{ color: '#157A43' }}>
                {discountPercent}% Lower than MRP
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: '#DDF2E5' }}>
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${Math.min(100, Math.max(12, discountPercent))}%`,
                  background: 'linear-gradient(90deg, #1E9E57 0%, #C5A880 100%)',
                }}
              />
            </div>
          </div>
        )}
      </div>
    );
  }

  if (size === 'hero') {
    return (
      <div className="flex items-center flex-wrap gap-2">
        <span className="text-sm font-semibold" style={{ color: 'var(--color-espresso)' }}>
          {prefix}{formatPrice(price, currency)}
        </span>
        {hasDiscount && (
          <>
            <span className="text-xs line-through" style={{ color: '#8C877E' }}>
              {formatPrice(mrp, currency)}
            </span>
            <span
              className="px-1.5 py-0.5 rounded text-[0.6rem] font-bold tracking-wide"
              style={{ backgroundColor: '#E8F7EE', color: '#157A43' }}
            >
              {discountPercent}% OFF
            </span>
          </>
        )}
      </div>
    );
  }

  // Default: 'card' (Flipkart-style compact discount row)
  return (
    <div className="space-y-1">
      <div className="flex items-baseline flex-wrap gap-2">
        <span className="text-base font-semibold" style={{ color: 'var(--color-espresso)' }}>
          {prefix}{formatPrice(price, currency)}
        </span>
        {hasDiscount && (
          <>
            <span className="text-xs line-through" style={{ color: '#8C877E' }}>
              {formatPrice(mrp, currency)}
            </span>
            <span className="text-[0.7rem] font-semibold" style={{ color: '#157A43' }}>
              {discountPercent}% off
            </span>
          </>
        )}
      </div>
      {hasDiscount && (
        <div className="w-full h-1 rounded-full overflow-hidden" style={{ backgroundColor: '#EDF2EE' }}>
          <div
            className="h-full rounded-full"
            style={{
              width: `${Math.min(100, Math.max(15, discountPercent))}%`,
              background: 'linear-gradient(90deg, #1E9E57 0%, #3BB273 100%)',
            }}
          />
        </div>
      )}
    </div>
  );
}
