import React, { useEffect, useState } from 'react';
import { Droplets } from 'lucide-react';
import { resolveImageUrl } from '../types/store';

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export function SafeImage({ src, alt, className = '', fallbackLabel }: SafeImageProps) {
  const [failed, setFailed] = useState(false);
  const resolvedSrc = resolveImageUrl(src);

  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);

  if (!resolvedSrc || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#F1EFEA] via-[#E9E4DB] to-[#DDD6C9] text-[#615D55] select-none ${className}`}
        role="img"
        aria-label={alt}
      >
        <Droplets className="w-7 h-7 stroke-[1.3] text-[#9A7B3E]/70 mb-2" />
        {fallbackLabel && (
          <span className="font-display text-sm tracking-wide text-[#4E4A42] px-4 text-center line-clamp-2">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
      loading="lazy"
    />
  );
}
