import type { JewelryProduct } from '../types/jewelry';

/**
 * Returns the primary storefront image URL for a product,
 * falling back from studioImageUrl to lifestyleImageUrl.
 */
export function getPrimaryProductImage(
  product?: Pick<JewelryProduct, 'studioImageUrl' | 'lifestyleImageUrl'> | null
): string | undefined {
  const studio = product?.studioImageUrl?.trim();
  if (studio) return studio;
  const lifestyle = product?.lifestyleImageUrl?.trim();
  if (lifestyle) return lifestyle;
  return undefined;
}

/**
 * Returns all valid non-empty image URLs for a product gallery.
 */
export function getProductGalleryImages(
  product?: Pick<JewelryProduct, 'studioImageUrl' | 'lifestyleImageUrl'> | null
): { label: string; url: string }[] {
  const result: { label: string; url: string }[] = [];
  const studio = product?.studioImageUrl?.trim();
  const lifestyle = product?.lifestyleImageUrl?.trim();
  if (studio) result.push({ label: 'Studio Photo', url: studio });
  if (lifestyle && lifestyle !== studio) result.push({ label: 'Lifestyle Photo', url: lifestyle });
  return result;
}

/**
 * Validates an optional image URL string and returns an advisory or error message if problematic.
 */
export function inspectImageUrl(rawUrl: string): {
  validFormat: boolean;
  warning?: string;
  error?: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed) return { validFormat: true };

  if (!/^https?:\/\/.+/i.test(trimmed)) {
    return {
      validFormat: false,
      error: 'URL must start with https:// (or http://). Pasting a URL links an already-hosted image.',
    };
  }

  try {
    const parsed = new URL(trimmed);
    if (
      parsed.hostname === 'cloudinary.com' ||
      parsed.hostname.endsWith('.cloudinary.com') && parsed.hostname !== 'res.cloudinary.com'
    ) {
      return {
        validFormat: true,
        warning:
          'This looks like a Cloudinary dashboard link rather than a direct res.cloudinary.com image delivery URL.',
      };
    }
    if (parsed.protocol === 'http:') {
      return {
        validFormat: true,
        warning: 'Using http:// may be blocked on HTTPS storefronts; prefer https://.',
      };
    }
    return { validFormat: true };
  } catch {
    return {
      validFormat: false,
      error: 'Please enter a valid URL (e.g. https://res.cloudinary.com/.../image.jpg).',
    };
  }
}
