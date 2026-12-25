import { Sparkles, Gem, ShieldCheck, Gift, Truck, CheckCircle2 } from 'lucide-react';

interface DescriptionBlock {
  label: string;
  body: string;
  chips: string[];
}

function extractVibeChips(text: string): string[] {
  const match = /(?:associated with|valued for|linked with|known for|ideal for|features?|perfect for)\s+([^.]+)\./i.exec(
    text + (text.endsWith('.') ? '' : '.')
  );
  if (!match?.[1]) return [];
  return match[1]
    .replace(/\band\b/gi, ',')
    .split(',')
    .map((s) => s.trim().replace(/[.]+$/, ''))
    .filter((s) => s.length >= 3 && s.length <= 24)
    .slice(0, 4);
}

/**
 * Splits marketplace-style product descriptions ("Label: Details. Label 2: Details 2.")
 * into crisp Gen-Z editorial feature cards while falling back gracefully for plain prose.
 */
function parseDescription(raw: string): { blocks: DescriptionBlock[]; plain: string | null } {
  const text = raw.trim();
  if (!text) return { blocks: [], plain: null };

  // Support bullet lists first
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length >= 2) {
    const lineBlocks: DescriptionBlock[] = [];
    for (const line of lines) {
      const cleaned = line.replace(/^[-•*]\s*/, '');
      const colonIdx = cleaned.indexOf(':');
      if (colonIdx > 1 && colonIdx < 48) {
        const label = cleaned.slice(0, colonIdx).trim();
        const body = cleaned.slice(colonIdx + 1).trim();
        if (body) {
          lineBlocks.push({ label, body, chips: extractVibeChips(body) });
          continue;
        }
      }
      lineBlocks.push({ label: 'Highlight', body: cleaned, chips: [] });
    }
    if (lineBlocks.length >= 2) return { blocks: lineBlocks, plain: null };
  }

  // Detect inline "Heading: Sentence." pairs (e.g. "Aries (...): ... Red Jasper: ... Tiger Eye: ...")
  const segments = text.split(/(?<=\.)\s+(?=[A-Z][A-Za-z0-9\s()–—/-]{1,46}:)/);
  if (segments.length >= 2) {
    const blocks: DescriptionBlock[] = [];
    for (const seg of segments) {
      const colonIdx = seg.indexOf(':');
      if (colonIdx > 1 && colonIdx < 56) {
        const label = seg.slice(0, colonIdx).trim();
        const body = seg.slice(colonIdx + 1).trim();
        if (body) {
          blocks.push({ label, body, chips: extractVibeChips(body) });
        }
      }
    }
    if (blocks.length >= 2) return { blocks, plain: null };
  }

  return { blocks: [], plain: text };
}

const ACCENT_STYLES = [
  { bg: '#FFF7F2', border: '#F2DACB', badgeBg: '#FFE8D9', badgeText: '#9A4720' },
  { bg: '#F4F9F5', border: '#D4E9DA', badgeBg: '#E1F4E7', badgeText: '#1A6B3C' },
  { bg: '#FAF6EE', border: '#EADCC2', badgeBg: '#F4E6CB', badgeText: '#7D5C25' },
  { bg: '#F5F4FB', border: '#DDD9F2', badgeBg: '#E9E5FA', badgeText: '#4F3E9E' },
];

export default function ProductDescriptionCard({
  description,
  categoryName,
}: {
  description?: string | null;
  categoryName?: string;
}) {
  const { blocks, plain } = parseDescription(description || '');
  const trustPerks = [
    { icon: <ShieldCheck size={14} />, label: '100% Authentic' },
    { icon: <Gem size={14} />, label: 'Curated Quality' },
    { icon: <Gift size={14} />, label: 'Gift-Ready Pack' },
    { icon: <Truck size={14} />, label: 'Insured Delivery' },
  ];

  return (
    <div className="space-y-4">
      {/* Structured Gen-Z Feature Cards */}
      {blocks.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[0.65rem] font-semibold uppercase tracking-wider"
              style={{
                backgroundColor: '#141413',
                color: '#F3F1EC',
              }}
            >
              <Sparkles size={11} style={{ color: '#C5A880' }} />
              Why You&apos;ll Love It
            </span>
            {categoryName && (
              <span className="text-[0.65rem] uppercase tracking-wider font-mono" style={{ color: 'var(--color-stone)' }}>
                {categoryName} Edition
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2.5">
            {blocks.map((block, idx) => {
              const palette = ACCENT_STYLES[idx % ACCENT_STYLES.length];
              return (
                <div
                  key={`${block.label}-${idx}`}
                  className="rounded-xl p-3.5 border transition-all hover:shadow-sm"
                  style={{
                    backgroundColor: palette.bg,
                    borderColor: palette.border,
                  }}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span
                      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[0.68rem] font-semibold tracking-wide"
                      style={{
                        backgroundColor: palette.badgeBg,
                        color: palette.badgeText,
                      }}
                    >
                      <CheckCircle2 size={11} />
                      {block.label}
                    </span>
                  </div>
                  <p
                    className="text-[0.84rem] leading-relaxed"
                    style={{ color: '#2B2926' }}
                  >
                    {block.body}
                  </p>
                  {block.chips.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2.5">
                      {block.chips.map((chip) => (
                        <span
                          key={chip}
                          className="px-2 py-0.5 rounded-full text-[0.64rem] font-medium capitalize"
                          style={{
                            backgroundColor: 'rgba(255,255,255,0.85)',
                            color: '#46433E',
                            border: `1px solid ${palette.border}`,
                          }}
                        >
                          ✦ {chip}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Plain Prose Editorial Card */}
      {plain && (
        <div
          className="rounded-xl p-4 border-l-[3px] border"
          style={{
            backgroundColor: '#FAF8F3',
            borderColor: 'var(--color-hairline)',
            borderLeftColor: 'var(--color-champagne)',
          }}
        >
          <div className="flex items-center gap-1.5 mb-2 text-[0.65rem] font-semibold uppercase tracking-wider" style={{ color: '#8A6F45' }}>
            <Sparkles size={11} />
            The Story
          </div>
          <p className="text-[0.88rem] leading-relaxed" style={{ color: '#2B2926' }}>
            {plain}
          </p>
        </div>
      )}

      {/* Compact Gen-Z Trust & Perk Pills */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
        {trustPerks.map((perk) => (
          <div
            key={perk.label}
            className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border text-[0.68rem] font-medium"
            style={{
              backgroundColor: '#FFFFFF',
              borderColor: 'var(--color-hairline)',
              color: 'var(--color-espresso)',
            }}
          >
            <span style={{ color: '#A8895E' }}>{perk.icon}</span>
            <span className="truncate">{perk.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
