import React from 'react';

export const USER_NAME = 'myuname';
export const HERO_LETTERS = Array.from(USER_NAME.toUpperCase());

interface ShatteredHeroZoneProps {
  userName?: string;
}

export const ShatteredHeroZone: React.FC<ShatteredHeroZoneProps> = ({
  userName = USER_NAME,
}) => {
  const letters = Array.from(userName.toUpperCase());

  return (
    <section
      id="zone-hero"
      aria-label={`${userName} 3D 马卡龙与立体大名互动首页`}
      className="relative z-10 max-w-7xl mx-auto px-gutter-md md:px-gutter-xl min-h-[calc(100vh-64px)] flex items-center justify-center select-none"
    >
      <h1 className="sr-only">{userName}</h1>

      {/* Center anchor for unified 3D Macaron Sculpture + Extruded 3D MYUNAME letters */}
      <div
        id="hero-macaron-anchor"
        className="w-full max-w-6xl h-[min(78vh,680px)] flex items-center justify-center pointer-events-none"
      >
        {/* Reduced-motion accessible typographic fallback */}
        <div className="hidden motion-reduce:flex flex-wrap items-center justify-center gap-3">
          {letters.map((ch, idx) => (
            <span
              key={`reduced-hero-${idx}`}
              className="font-headline font-extrabold text-[clamp(3.2rem,11vw,7.5rem)] leading-none text-[#4A342E] drop-shadow-[0_6px_0_#FFB7B2]"
            >
              {ch}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
};
