import React, { useEffect, useRef } from 'react';
import { drawKineticReelFrame } from '../utils/kineticReelCanvas';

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

    const drawStatic = () => {
      drawKineticReelFrame(ctx, canvas.width, canvas.height, 0.85);
    };

    drawStatic();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(drawStatic);
    }
  }, []);

  return (
    <section
      id="zone-reel"
      aria-label="第三屏：带留白呼吸感的圆角影院舞台"
      className="relative w-full min-h-[135vh] -mt-[34vh]"
    >
      <div
        id="reel-sticky-stage"
        className="sticky top-0 z-30 h-screen w-full overflow-hidden flex items-center justify-center px-[5vw] py-[8vh] pointer-events-none"
      >
        {/* Framed Cinema Target Anchor (true 16:9 bounded by 86vw, 1180px, and 76vh) preserving warm cream breathing margins */}
        <div
          id="reel-target-frame"
          role="button"
          tabIndex={0}
          data-cursor-label="PLAY"
          aria-label="打开 12 秒个人态度快闪片完整播放器"
          onClick={onOpenSilkModal}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onOpenSilkModal();
            }
          }}
          className="relative w-[min(86vw,1180px,calc(76vh*16/9))] aspect-video rounded-[28px] overflow-hidden flex flex-col justify-end cursor-pointer pointer-events-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46B78]"
        >
          {/* Static/Reduced-Motion or non-WebGL Kinetic Canvas Backdrop */}
          <canvas
            id="reel-fallback-canvas"
            ref={fallbackCanvasRef}
            width={1280}
            height={720}
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover z-0 pointer-events-none opacity-0"
          />

          {/* Editorial Caption Overlay clipped neatly inside the 28px rounded cinema frame */}
          <div
            id="reel-stage-overlay"
            className="relative z-30 w-full px-6 md:px-10 pb-6 md:pb-8 pt-16 bg-gradient-to-t from-[#2A1814]/82 via-[#2A1814]/38 to-transparent opacity-0 pointer-events-none will-change-transform"
          >
            <div className="w-full flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2.5 font-mono text-[11px] md:text-mono-sm text-[#FFF8F3]/88">
                  <span>03 · PERSONAL MANIFESTO</span>
                  <span aria-hidden="true">·</span>
                  <span>12S KINETIC REEL</span>
                </div>
                <h2 className="font-headline text-[clamp(1.65rem,3.1vw,2.75rem)] leading-[1.06] tracking-[-0.02em] font-bold text-[#FFF8F3] uppercase">
                  ATTITUDE IN MOTION
                </h2>
              </div>

              <div className="flex items-center">
                <span className="neo-btn px-5 py-2.5 bg-[#FFF8F3] text-[#4A342E] font-mono text-xs font-bold tracking-wider whitespace-nowrap shrink-0">
                  OPEN PLAYER ↗
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
