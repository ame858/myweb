import React, { useEffect, useRef } from 'react';
import { drawKineticReelFrame, getSharedReelTimeSec } from '../utils/kineticReelCanvas';

interface IntroAndSilkStageProps {
  onOpenSilkModal: () => void;
}

const splitWord = (word: string) =>
  word.split('').map((ch, idx) => (
    <span key={`${word}-${idx}`} className="split-char">
      {ch === ' ' ? '\u00A0' : ch}
    </span>
  ));

const BIO_LINES = [
  '一名把设计、动效、3D 与代码揉在一起的数字创作者，',
  '专注于打磨视觉克制、手感丝滑的实时网页交互现场。',
  '从每一次滚轮的微弱阻尼，到整屏展开的态度快闪片，',
  '只做让人愿意停下来多看两眼、忍不住去点的作品。',
];

export const IntroAndSilkStage: React.FC<IntroAndSilkStageProps> = ({ onOpenSilkModal }) => {
  const sourceCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = sourceCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const drawStatic = () => {
      const st = drawKineticReelFrame(ctx, canvas.width, canvas.height, 0.85);
      canvas.setAttribute('data-scene-index', String(st.sceneIndex));
    };

    if (prefersReducedMotion) {
      drawStatic();
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(drawStatic);
      }
      return;
    }

    let rafId = 0;
    let lastDrawMs = 0;
    let firstFrameDrawn = false;

    const renderLoop = (now: number) => {
      // Keep rendering smoothly whenever Zone 2 (mini-screen) or Zone 3 (fullscreen silk morph) is near viewport
      const vh = window.innerHeight || 900;
      const introEl = document.getElementById('zone-intro');
      const reelEl = document.getElementById('zone-reel');
      const introRect = introEl?.getBoundingClientRect();
      const reelRect = reelEl?.getBoundingClientRect();
      const inActiveZones =
        (!!introRect && introRect.bottom > -240 && introRect.top < vh + 240) ||
        (!!reelRect && reelRect.bottom > -240 && reelRect.top < vh + 240);

      if (!firstFrameDrawn || (inActiveZones && now - lastDrawMs >= 15)) {
        lastDrawMs = now;
        firstFrameDrawn = true;
        const st = drawKineticReelFrame(
          ctx,
          canvas.width,
          canvas.height,
          getSharedReelTimeSec(now)
        );
        canvas.setAttribute('data-scene-index', String(st.sceneIndex));
      }

      rafId = requestAnimationFrame(renderLoop);
    };

    rafId = requestAnimationFrame(renderLoop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <section
      id="zone-intro"
      aria-label="第二屏：大尺幅宣言标题、右侧简介与左下角态度快闪片视窗"
      className="relative z-10 w-full min-h-[138vh]"
    >
      <div
        id="intro-sticky-stage"
        className="sticky top-0 h-screen w-full overflow-hidden flex flex-col justify-between px-[5vw] pt-[4.5vh] pb-[4vh]"
      >
        <div className="w-full max-w-[1680px] mx-auto flex-1 flex flex-col justify-between gap-6 md:gap-8">
          {/* Upper ~45% Viewport: Monumental 2-Line Editorial Headline (Lusion Screen-Fill Proportion) */}
          <div
            id="intro-display-group"
            className="min-w-0 flex flex-col gap-1 md:gap-2 pt-[1vh] will-change-transform"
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

          {/* Lower ~46% Viewport: Generous ~44vw Bottom-Left Media Window + Airy Right Editorial Copy & Single CTA */}
          <div
            id="intro-bio-group"
            className="grid grid-cols-1 md:grid-cols-12 gap-y-6 md:gap-x-[5vw] items-start pb-[1vh]"
          >
            {/* Left Column (~44vw): Large Uncluttered Rounded Media Window (Origin for Zone 3 Silk Pull) */}
            <div className="md:col-span-6 flex flex-col justify-end">
              <div
                id="silk-peel-slot"
                role="button"
                tabIndex={0}
                data-cursor-label="PLAY"
                aria-label="播放 12 秒个人态度动态排版快闪片"
                onClick={onOpenSilkModal}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onOpenSilkModal();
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
                    width={1280}
                    height={720}
                    data-testid="kinetic-reel-source-canvas"
                    aria-label="第二屏左下角个人态度动态排版快闪片预览"
                    className="w-full h-full object-cover block"
                  />
                </div>
              </div>
            </div>

            {/* Right Column (~44vw): Clean Airy 4-Line Manifesto Paragraph + Single Tactile CTA */}
            <div className="md:col-span-6 flex flex-col items-start justify-center md:pt-[2vh] gap-7 md:gap-9">
              <div className="flex flex-col gap-1 max-w-[560px]">
                {BIO_LINES.map((line, idx) => (
                  <span key={`bio-line-${idx}`} className="block overflow-hidden">
                    <span
                      data-bio-line={idx}
                      className="intro-bio-line block font-body text-[clamp(1.05rem,1.42vw,1.38rem)] leading-[1.62] tracking-[0.01em] text-[#4A342E] will-change-transform"
                    >
                      {line}
                    </span>
                  </span>
                ))}
              </div>

              <div className="overflow-hidden py-1">
                <div
                  data-pillar-line={0}
                  className="intro-pillar-item will-change-transform"
                >
                  <button
                    type="button"
                    onClick={onOpenSilkModal}
                    data-cursor-label="PLAY"
                    className="neo-btn inline-flex items-center gap-3 px-6 py-3 bg-[#FFFCF9] text-[#4A342E] font-mono text-xs font-bold tracking-[0.12em] uppercase cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46B78]"
                  >
                    <span aria-hidden="true" className="text-[#E46B78] text-[10px] leading-none">
                      ▶
                    </span>
                    <span>WATCH ATTITUDE REEL</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
