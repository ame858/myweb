import React, { useEffect, useRef } from 'react';
import {
  drawKineticReelFrame,
  getSharedReelTimeSec,
} from '../utils/kineticReelCanvas';

interface IntroAndSilkStageProps {
  onOpenSilkModal: (originRect?: DOMRect) => void;
}

const splitWord = (word: string) =>
  word.split('').map((ch, idx) => (
    <span key={`${word}-${idx}`} className="split-char">
      {ch === ' ' ? '\u00A0' : ch}
    </span>
  ));

const BIO_LINES = [
  '我是茗芸啊么，',
  '三文鱼海胆寿司以及北海道牛乳布丁',
];

export const IntroAndSilkStage: React.FC<IntroAndSilkStageProps> = ({ onOpenSilkModal }) => {
  const sourceCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = sourceCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Initial crisp frame immediately
    let frameRev = 1;
    drawKineticReelFrame(ctx, 1120, 630, 0.85);
    canvas.dataset.frameRev = String(frameRev);
    if (prefersReducedMotion) return;

    let rafId = 0;
    let lastDrawMs = 0;

    const tick = (nowMs: number) => {
      // Sleep completely when user is far away (Zone 1 top idle or Zone 4/5) or when Zone 3 native canvas took over
      const introEl = document.getElementById('zone-intro');
      const reelFrame = document.getElementById('reel-target-frame');
      const silkCanvas = document.getElementById('silk-webgl-canvas');
      const vh = window.innerHeight || 900;

      const introRect = introEl?.getBoundingClientRect();
      const silkActive = silkCanvas ? silkCanvas.style.visibility === 'visible' : false;
      const zone3Dominant =
        !silkActive &&
        Boolean(reelFrame) &&
        Number.parseFloat(reelFrame!.style.opacity || '0') > 0.5;
      const introNearViewport =
        Boolean(introRect) && introRect!.bottom > -120 && introRect!.top < vh + 180;

      if (!zone3Dominant && (introNearViewport || silkActive)) {
        // Smooth 30fps cap keeps CPU/memory effortless while staying synced for zero-flash handoffs
        if (nowMs - lastDrawMs >= 28) {
          lastDrawMs = nowMs;
          drawKineticReelFrame(ctx, 1120, 630, getSharedReelTimeSec(nowMs));
          frameRev += 1;
          canvas.dataset.frameRev = String(frameRev);
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  return (
    <section
      id="zone-intro"
      aria-label="第二屏：大尺幅宣言标题、右侧简介与左下角文字态度短片视窗"
      className="relative z-10 w-full min-h-[138vh]"
    >
      <div
        id="intro-sticky-stage"
        className="sticky top-0 h-screen w-full overflow-hidden flex flex-col justify-center px-[5vw] py-[5vh]"
      >
        <div className="w-full max-w-[1680px] mx-auto flex flex-col justify-center gap-7 md:gap-11">
          {/* Upper Editorial Headline (tightly paired with lower media & sculptural bio) */}
          <div
            id="intro-display-group"
            className="min-w-0 flex flex-col gap-1 md:gap-1.5 will-change-transform"
          >
            <h2
              className="intro-display intro-diag-line velocity-skew font-headline font-bold text-[#4A342E] select-none md:pl-[15vw] will-change-transform"
              data-diag-index="0"
            >
              {splitWord('Design ')}
              <span className="italic font-semibold text-[#E46B78]">{splitWord('With')}</span>
            </h2>
            <p
              className="intro-display intro-diag-line velocity-skew font-headline font-bold text-[#4A342E] select-none will-change-transform"
              data-diag-index="1"
            >
              {splitWord('Sweet Attitude')}
            </p>
          </div>

          {/* Lower Composition: Bottom-Left Kinetic Text Intro Canvas (Origin for Zone 3 Silk Peel) + Expressive Chinese Bio */}
          <div
            id="intro-bio-group"
            className="grid grid-cols-1 md:grid-cols-12 gap-y-6 md:gap-x-[5vw] items-center"
          >
            {/* Left Column: 12s Kinetic Typography Intro Canvas (feeds lightweight 32x32 Silk Peel) */}
            <div className="md:col-span-6 flex flex-col justify-center">
              <div
                id="silk-peel-slot"
                role="button"
                tabIndex={0}
                data-cursor-label="PLAY"
                aria-label="展开全屏观看 MYUNAME 12 秒文字态度动态介绍"
                onClick={(e) => onOpenSilkModal(e.currentTarget.getBoundingClientRect())}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onOpenSilkModal(e.currentTarget.getBoundingClientRect());
                  }
                }}
                className="w-full max-w-[640px] rounded-[24px] overflow-hidden border border-[#EED8CC]/90 bg-[#341F1A] shadow-[0_22px_48px_-14px_rgba(164,96,78,0.22)] relative cursor-pointer transition-transform duration-300 ease-out hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46B78]"
              >
                <div
                  id="silk-peel-media"
                  className="relative w-full aspect-video bg-[#341F1A] overflow-hidden"
                >
                  <canvas
                    id="silk-source-canvas"
                    ref={sourceCanvasRef}
                    width={1120}
                    height={630}
                    aria-label="MYUNAME 12 秒文字态度动态介绍预览"
                    className="w-full h-full object-cover block"
                  />
                </div>
              </div>
            </div>

            {/* Right Column: Large Expressive Chinese Editorial Signature */}
            <div className="md:col-span-6 flex flex-col items-start justify-center">
              <div className="flex flex-col gap-2.5 max-w-[600px]">
                {BIO_LINES.map((line, idx) => (
                  <span key={`bio-line-${idx}`} className="block overflow-hidden">
                    <span
                      data-bio-line={idx}
                      className={`intro-bio-line block font-cn-editorial leading-[1.36] tracking-[0.04em] will-change-transform ${
                        idx === 0
                          ? 'text-[clamp(1.9rem,3.1vw,2.95rem)] text-[#4A342E]'
                          : 'text-[clamp(1.45rem,2.3vw,2.2rem)] text-[#E46B78]'
                      }`}
                    >
                      {line}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
