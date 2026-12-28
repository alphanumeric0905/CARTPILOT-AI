import React, { useEffect, useState } from 'react';

// Renders real high-res product images with an instant graceful fallback
// to our local studio SVG artwork if an external host fails or is offline.
export default function SmartImage({ src, fallbackId, alt = 'Product', className = '', loading = 'lazy' }) {
  const fallbackUrl = fallbackId ? `/api/assets/product/${fallbackId}.svg` : '/api/assets/product/generic.svg';
  const [imgSrc, setImgSrc] = useState(src || fallbackUrl);

  useEffect(() => {
    setImgSrc(src || fallbackUrl);
  }, [src, fallbackUrl]);

  return (
    <img
      src={imgSrc}
      alt={alt}
      loading={loading}
      className={className}
      onError={() => {
        if (imgSrc !== fallbackUrl) setImgSrc(fallbackUrl);
      }}
    />
  );
}
