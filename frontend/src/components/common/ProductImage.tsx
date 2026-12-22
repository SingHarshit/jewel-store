import { useState } from 'react';
import { resolveImageUrl } from '../../utils/productImages';

interface ProductImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  fallback: React.ReactNode;
}

export default function ProductImage({
  src,
  alt,
  className = 'w-full h-full object-contain',
  fallback,
}: ProductImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const trimmed = resolveImageUrl(src);

  if (!trimmed || failedSrc === trimmed) {
    return <>{fallback}</>;
  }

  return (
    <img
      src={trimmed}
      alt={alt}
      className={className}
      onError={() => setFailedSrc(trimmed)}
    />
  );
}
