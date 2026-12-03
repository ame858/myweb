import React, { useEffect, useRef } from 'react';
import { drawSilkFrame } from '../utils/silkTexture';

interface SilkReelStageProps {
  onOpenSilkModal: () => void;
}

export const SilkReelStage: React.FC<SilkReelStageProps> = ({ onOpenSilkModal }) => {
  const fallbackCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = fallbackCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      drawSilkFrame(ctx, canvas.width, canvas.height, 1.4);
      return;
    }

    let rafId = 0;
    const start = performance.now();
    const renderFallback = (now: number) => {
      const t = (now - start) / 1000;
      drawSilkFrame(ctx, canvas.width, canvas.height, t);
      rafId = requestAnimationFrame(renderFallback);
    };
    rafId = requestAnimationFrame(renderFallback);

    return () => {
      cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <section
      id="zone-reel"
      aria-label="第三屏：从第二屏小屏丝绸抽离展开的全屏视界"
      className="relative w-full min-h-[165vh]"
    >
      <div
        id="reel-sticky-stage"
        role="button"
        tabIndex={0}
        data-cursor-label="SILK"
        onClick={onOpenSilkModal}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpenSilkModal();
          }
        }}
        className="sticky top-0 h-screen w-full overflow-hidden flex flex-col justify-end cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#E46B78]"
      >
        {/* Static/Reduced-Motion or non-WebGL Canvas Backdrop */}
        <canvas
          id="reel-fallback-canvas"
          ref={fallbackCanvasRef}
          width={1280}
          height={720}
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover z-0 pointer-events-none opacity-0"
        />

        {/* Editorial Caption Overlay appearing above WebGL Silk (z-30 > lusion-webgl-canvas z-20) once Zone 3 arrives */}
        <div
          id="reel-stage-overlay"
          className="relative z-30 w-full px-gutter-md md:px-gutter-xl pb-10 md:pb-14 pt-20 bg-gradient-to-t from-[#3B2520]/55 via-[#3B2520]/20 to-transparent opacity-0 pointer-events-none will-change-transform"
        >
          <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-end justify-between gap-gutter-md">
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-3 font-mono text-mono-sm text-[#FFF8F3]/90">
                <span>03 · FEATURED REEL</span>
                <span aria-hidden="true">·</span>
                <span>WEBGL 64×64 SILK MORPH</span>
              </div>
              <h2
                data-design-text-token="display-lg"
                className="font-headline text-display-lg-mobile md:text-display-lg text-[#FFF8F3] uppercase tracking-tight"
              >
                FLUID MOTION SILK
              </h2>
            </div>

            <div className="flex items-center gap-4">
              <span className="neo-btn px-5 py-2.5 bg-[#FFF8F3] text-[#4A342E] font-mono text-xs font-bold tracking-wider whitespace-nowrap shrink-0">
                INSPECT REEL ↗
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
