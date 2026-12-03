import React, { useEffect, useRef } from 'react';
import { drawSilkFrame } from '../utils/silkTexture';

interface IntroAndSilkStageProps {
  onOpenSilkModal: () => void;
}

const splitWord = (word: string) =>
  word.split('').map((ch, idx) => (
    <span key={`${word}-${idx}`} className="split-char">
      {ch}
    </span>
  ));

const BIO_LINES = [
  '一名热衷于柔和动效、3D 实时交互与实验排版的数字创作者。',
  '我不做千篇一律的模板网页，只打磨让每次拨动滚轮都有回响、',
  '让人愿意停下来细细滑动的温暖视觉现场。',
];

const PILLAR_ITEMS = [
  {
    code: '01 · FOCUS',
    accentClass: 'text-[#C94F5D]',
    body: 'WebGL / GSAP 动效叙事',
  },
  {
    code: '02 · STYLE',
    accentClass: 'text-[#876960]',
    body: '暖调马卡龙与物理惯性',
  },
  {
    code: '03 · REEL',
    accentClass: 'text-[#876960]',
    body: '向下滑入屏3展开丝绸全屏',
  },
];

export const IntroAndSilkStage: React.FC<IntroAndSilkStageProps> = ({ onOpenSilkModal }) => {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = previewCanvasRef.current;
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
    const renderPreview = (now: number) => {
      const t = (now - start) / 1000;
      drawSilkFrame(ctx, canvas.width, canvas.height, t);
      rafId = requestAnimationFrame(renderPreview);
    };
    rafId = requestAnimationFrame(renderPreview);

    return () => {
      cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <section
      id="zone-intro"
      aria-label="第二屏：态度大字报、逐行宣言与左侧 Silk 小屏预览"
      className="relative z-10 w-full min-h-[195vh]"
    >
      <div
        id="intro-sticky-stage"
        className="sticky top-0 h-screen w-full overflow-hidden flex flex-col justify-center"
      >
        <div className="max-w-7xl w-full mx-auto px-gutter-md md:px-gutter-xl pt-16 flex flex-col gap-gutter-md md:gap-gutter-lg">
          <div
            id="intro-kicker-row"
            className="flex items-center justify-between gap-gutter-md transition-opacity duration-150"
          >
            <span data-design-text-token="mono-sm" className="font-mono text-mono-sm text-[#876960]">
              02 · WHO AM I
            </span>
            <span data-design-text-token="mono-sm" className="font-mono text-mono-sm text-[#876960]">
              CREATIVE TECHNOLOGIST · 2026
            </span>
          </div>

          {/* Diagonal Clip + Skew Kinetic Display Headlines */}
          <div
            id="intro-display-group"
            className="min-w-0 flex flex-col gap-0.5 will-change-transform"
          >
            <h2
              className="intro-display intro-diag-line velocity-skew font-headline font-extrabold text-[#4A342E] uppercase select-none will-change-transform"
              data-diag-index="0"
            >
              {splitWord('DESIGN')}
            </h2>
            <p
              className="intro-display intro-diag-line velocity-skew font-headline font-extrabold text-[#E46B78] uppercase select-none md:pl-20 will-change-transform"
              data-diag-index="1"
            >
              {splitWord('WITH')}
            </p>
            <p
              className="intro-display intro-diag-line velocity-skew font-headline font-extrabold text-[#4A342E] uppercase select-none md:pl-8 will-change-transform"
              data-diag-index="2"
            >
              {splitWord('ATTITUDE')}
            </p>
          </div>

          {/* Bottom Split: Left Mini Screen (Origin for Zone 3 Silk Pull) + Right Masked Bio & Pillars */}
          <div
            id="intro-bio-group"
            className="grid grid-cols-1 md:grid-cols-12 gap-gutter-lg md:gap-gutter-xl pt-gutter-md border-t-2 border-[#EED8CC] items-center"
          >
            {/* Left Column: Featured Reel Mini Screen inside Zone 2 */}
            <div className="md:col-span-5 flex flex-col">
              <div
                id="silk-peel-slot"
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
                className="neo-card w-full max-w-[440px] bg-[#FFFCF9] overflow-hidden flex flex-col relative cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46B78]"
              >
                <div
                  id="silk-slot-chrome"
                  className="px-4 py-2 bg-[#FFB7B2] border-b-2 border-[#EED8CC] flex items-center justify-between transition-opacity duration-150"
                >
                  <span className="font-mono text-[11px] font-bold text-[#4A342E] tracking-wider whitespace-nowrap">
                    FEATURED REEL · SILK
                  </span>
                  <span className="font-mono text-[11px] text-[#4A342E]/75 whitespace-nowrap">
                    64×64 MESH
                  </span>
                </div>
                <div className="p-2.5">
                  <div
                    id="silk-peel-media"
                    className="relative w-full aspect-video rounded-[18px] bg-[#F5C4B8] overflow-hidden"
                  >
                    <canvas
                      ref={previewCanvasRef}
                      width={640}
                      height={360}
                      aria-label="第二屏小屏丝绸动效实时预览"
                      className="w-full h-full block"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Line-by-Line Masked Personal Bio & Pillar Strip */}
            <div className="md:col-span-7 flex flex-col gap-gutter-md">
              <div className="flex flex-col gap-1">
                {BIO_LINES.map((line, idx) => (
                  <span key={`bio-line-${idx}`} className="block overflow-hidden">
                    <span
                      data-bio-line={idx}
                      data-design-text-token="body-lg"
                      className="intro-bio-line block font-body text-body-lg text-[#4A342E] will-change-transform"
                    >
                      {line}
                    </span>
                  </span>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md pt-gutter-sm border-t border-[#EED8CC]/80">
                {PILLAR_ITEMS.map((item, idx) => (
                  <div key={item.code} className="overflow-hidden">
                    <div
                      data-pillar-line={idx}
                      className="intro-pillar-item flex flex-col gap-1 will-change-transform"
                    >
                      <span
                        data-design-text-token="mono-sm"
                        className={`font-mono text-mono-sm font-bold ${item.accentClass}`}
                      >
                        {item.code}
                      </span>
                      <p data-design-text-token="body-md" className="font-body text-body-md text-[#4A342E]">
                        {item.body}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
