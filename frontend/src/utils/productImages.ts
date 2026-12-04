import type { JewelryProduct } from '../types/jewelry';

/**
 * Returns the ordered, deduplicated list of non-empty image URLs for a product.
 */
export function getProductGalleryUrls(
  product?: Pick<JewelryProduct, 'galleryImages' | 'studioImageUrl' | 'lifestyleImageUrl'> | null
): string[] {
  if (!product) return [];
  const seen = new Set<string>();
  const urls: string[] = [];

  const pushUrl = (raw?: string | null) => {
    const trimmed = raw?.trim();
    if (!trimmed || seen.has(trimmed)) return;
    seen.add(trimmed);
    urls.push(trimmed);
  };

  if (Array.isArray(product.galleryImages)) {
    for (const u of product.galleryImages) pushUrl(u);
  }
  pushUrl(product.studioImageUrl);
  pushUrl(product.lifestyleImageUrl);

  return urls;
}

/**
 * Returns the primary storefront image URL for a product.
 */
export function getPrimaryProductImage(
  product?: Pick<JewelryProduct, 'galleryImages' | 'studioImageUrl' | 'lifestyleImageUrl'> | null
): string | undefined {
  return getProductGalleryUrls(product)[0];
}

/**
 * Returns all valid non-empty image URLs with display labels for a product gallery.
 */
export function getProductGalleryImages(
  product?: Pick<JewelryProduct, 'galleryImages' | 'studioImageUrl' | 'lifestyleImageUrl'> | null
): { label: string; url: string }[] {
  const urls = getProductGalleryUrls(product);
  return urls.map((url, idx) => ({
    label: idx === 0 ? 'Photo 1' : `Photo ${idx + 1}`,
    url,
  }));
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
      (parsed.hostname.endsWith('.cloudinary.com') && parsed.hostname !== 'res.cloudinary.com')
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
