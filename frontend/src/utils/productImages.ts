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
 * Resolves a stored image URL for browser rendering.
 * Relative `/api/v1/uploads/...` paths are prefixed with the API origin during local dev
 * when VITE_API_URL points to a different host/port.
 */
export function resolveImageUrl(rawUrl?: string | null): string {
  const trimmed = rawUrl?.trim() ?? '';
  if (!trimmed) return '';
  if (/^\/api\//i.test(trimmed)) {
    const apiBase =
      import.meta.env.VITE_API_URL ||
      (import.meta.env.DEV ? 'http://localhost:5000/api/v1' : '');
    if (/^https?:\/\//i.test(apiBase)) {
      try {
        return `${new URL(apiBase).origin}${trimmed}`;
      } catch {
        return trimmed;
      }
    }
  }
  return trimmed;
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

  if (/^\/api\/v1\/uploads\/[a-zA-Z0-9._-]+$/i.test(trimmed)) {
    return { validFormat: true };
  }

  if (/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(trimmed)) {
    return {
      validFormat: true,
      warning: 'This local image will be uploaded to the server automatically when you save.',
    };
  }

  if (!/^https?:\/\/.+/i.test(trimmed)) {
    return {
      validFormat: false,
      error: 'Upload an image file or enter a URL starting with https:// (or http://).',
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
