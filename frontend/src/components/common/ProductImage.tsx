import { useState } from 'react';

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
  const trimmed = src?.trim() ?? '';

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
