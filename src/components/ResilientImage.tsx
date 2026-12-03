import React, { useState } from 'react';

interface ResilientImageProps {
  src: string;
  alt: string;
  className?: string;
  id?: string;
  fallbackLabel?: string;
  fallbackBgClass?: string;
}

export const ResilientImage: React.FC<ResilientImageProps> = ({
  src,
  alt,
  className = '',
  id,
  fallbackLabel = 'SIGNAL · VISUAL',
  fallbackBgClass = 'bg-[#FFE5D4] text-[#4A342E]',
}) => {
  const [hasError, setHasError] = useState(false);

  if (hasError) {
    return (
      <div
        className={`w-full h-full flex flex-col items-center justify-center p-6 text-center ${fallbackBgClass}`}
        role="img"
        aria-label={alt}
      >
        <span className="font-headline text-headline-md tracking-tight uppercase">{fallbackLabel}</span>
        <span className="font-mono text-mono-sm opacity-75 mt-2">{alt}</span>
      </div>
    );
  }

  return (
    <img
      id={id}
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      className={className}
      onError={() => setHasError(true)}
    />
  );
};
