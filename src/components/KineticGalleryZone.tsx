import React, { useEffect, useRef, useState } from 'react';
import { SELECTED_WORKS, WorkItem } from '../data/portfolioData';
import { ResilientImage } from './ResilientImage';

interface KineticGalleryZoneProps {
  onSelectWork: (work: WorkItem) => void;
}

const SLOT_ALPHABET = 'MYUNAMESIGNAL2026KINETICWORKS';

function pickDecoyChar(ch: string, salt: number): string {
  if (!/[A-Z0-9]/i.test(ch)) return ch;
  const upper = ch.toUpperCase();
  for (let attempt = 0; attempt < 6; attempt++) {
    const candidate = SLOT_ALPHABET[(salt + attempt * 5) % SLOT_ALPHABET.length];
    if (candidate !== upper) return candidate;
  }
  return 'X';
}

interface SlotMachineTitleProps {
  title: string;
  rollPhase: number; // toggles 0 <-> 1 on reveal and hover so strip smoothly spins every time
}

const SlotMachineTitle: React.FC<SlotMachineTitleProps> = ({ title, rollPhase }) => {
  const chars = Array.from(title);

  return (
    <h3
      aria-label={title}
      data-design-text-token="headline-lg"
      className="font-headline text-headline-lg-mobile md:text-headline-lg text-[#4A342E] leading-[1.15] flex flex-wrap"
    >
      {chars.map((ch, idx) => {
        if (ch === ' ') {
          return (
            <span key={`space-${idx}`} aria-hidden="true" className="inline-block w-[0.32em]">
              &nbsp;
            </span>
          );
        }

        const isEven = idx % 2 === 0;
        const decoyA = pickDecoyChar(ch, idx * 7 + title.length * 3 + 1);
        const decoyB = pickDecoyChar(ch, idx * 11 + title.length * 5 + 4);
        // Both row 0 and row 3 display the real target character so toggling 0 <-> 1
        // cleanly spins across 2 decoy characters and snaps directly onto the real letter.
        const strip = isEven ? [ch, decoyA, decoyB, ch] : [ch, decoyB, decoyA, ch];
        const targetPercent = isEven
          ? rollPhase % 2 === 1
            ? '-75%'
            : '0%'
          : rollPhase % 2 === 1
            ? '0%'
            : '-75%';

        return (
          <span
            key={`slot-${idx}`}
            aria-hidden="true"
            className="inline-block overflow-hidden h-[1.15em] align-bottom"
          >
            <span
              className="flex flex-col will-change-transform motion-reduce:transition-none"
              style={{
                transform: `translate3d(0, ${targetPercent}, 0)`,
                transition: `transform 620ms cubic-bezier(0.2, 1.18, 0.36, 1) ${idx * 26}ms`,
              }}
            >
              {strip.map((cell, rIdx) => (
                <span key={rIdx} className="block h-[1.15em] leading-[1.15]">
                  {cell}
                </span>
              ))}
            </span>
          </span>
        );
      })}
    </h3>
  );
};

export const KineticGalleryZone: React.FC<KineticGalleryZoneProps> = ({ onSelectWork }) => {
  const cardRefs = useRef<Array<HTMLElement | null>>([]);
  const [rollPhases, setRollPhases] = useState<number[]>(() => SELECTED_WORKS.map(() => 0));
  const revealedRef = useRef<boolean[]>(SELECTED_WORKS.map(() => false));

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion || typeof IntersectionObserver === 'undefined') {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const idxAttr = entry.target.getAttribute('data-slot-idx');
          if (idxAttr === null) return;
          const idx = Number(idxAttr);
          if (Number.isNaN(idx) || revealedRef.current[idx]) return;
          revealedRef.current[idx] = true;
          setRollPhases((prev) => prev.map((v, i) => (i === idx ? v + 1 : v)));
        });
      },
      { threshold: 0.25 }
    );

    cardRefs.current.forEach((el) => {
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, []);

  const triggerCardSlotHover = (idx: number) => {
    setRollPhases((prev) => prev.map((v, i) => (i === idx ? v + 1 : v)));
  };

  return (
    <section
      id="zone-tape"
      aria-label="第四屏：双栏强阻尼作品展览区与老虎机作品名"
      className="relative z-10 w-full text-[#4A342E] py-section overflow-hidden border-y-2 border-[#EED8CC] bg-[#FFEFE6]/75"
    >
      {/* Zone 04 Header + Live Depth Telemetry */}
      <div className="relative z-10 max-w-7xl mx-auto px-gutter-md md:px-gutter-xl pb-gutter-xl flex flex-col md:flex-row md:items-end justify-between gap-gutter-md">
        <div>
          <span data-design-text-token="mono-sm" className="font-mono text-mono-sm text-[#876960] block mb-gutter-xs">
            04 · DUAL-COLUMN KINETIC GALLERY
          </span>
          <h2
            id="gallery-diag-title"
            data-design-text-token="display-lg"
            className="font-headline text-display-lg-mobile md:text-display-lg text-[#4A342E] leading-none will-change-transform"
          >
            SELECTED WORKS.
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <span
            id="tape-velocity-badge"
            data-design-text-token="mono-sm"
            className="neo-btn px-4 py-1.5 rounded-full bg-[#FFE8A3] text-[#4A342E] font-mono text-mono-sm tabular-nums"
          >
            DEPTH WARP · 0%
          </span>
        </div>
      </div>

      {/* Counter-Scrolling Kinetic Marquee (Soft Cream Ribbon) */}
      <div className="relative z-10 py-3 mb-section overflow-hidden border-y-2 border-[#EED8CC] bg-[#FFFCF9]">
        <div className="animate-marquee-left items-center gap-gutter-xl">
          <div className="flex items-center gap-gutter-xl shrink-0 pr-gutter-xl">
            <span
              data-design-text-token="headline-lg"
              className="font-headline text-headline-lg-mobile md:text-headline-lg text-[#E46B78]"
            >
              FAST SCROLL = CONCAVE 3D DEPTH
            </span>
            <span className="material-symbols-outlined text-[#4A342E] text-headline-md" aria-hidden="true">
              deployed_code
            </span>
            <span
              data-design-text-token="headline-lg"
              className="font-headline text-headline-lg-mobile md:text-headline-lg text-[#4A342E]"
            >
              SLOW SCROLL = DAMPED ALTERNATING REVEAL
            </span>
            <span className="material-symbols-outlined text-[#E46B78] text-headline-md" aria-hidden="true">
              bolt
            </span>
          </div>
          <div className="flex items-center gap-gutter-xl shrink-0 pr-gutter-xl" aria-hidden="true">
            <span className="font-headline text-headline-lg-mobile md:text-headline-lg text-[#E46B78]">
              FAST SCROLL = CONCAVE 3D DEPTH
            </span>
            <span className="material-symbols-outlined text-[#4A342E] text-headline-md">deployed_code</span>
            <span className="font-headline text-headline-lg-mobile md:text-headline-lg text-[#4A342E]">
              SLOW SCROLL = DAMPED ALTERNATING REVEAL
            </span>
            <span className="material-symbols-outlined text-[#E46B78] text-headline-md">bolt</span>
          </div>
        </div>
      </div>

      {/* Vertical 2-Column Staggered 3D Perspective Exhibition Grid */}
      <div id="lusion-gallery-stage" className="tape-reel-stage relative z-10 max-w-7xl mx-auto px-gutter-md md:px-gutter-xl">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
          {SELECTED_WORKS.map((work, idx) => (
            <div
              key={work.index}
              className={`lusion-warp-cell relative ${work.staggered ? 'md:mt-12' : ''}`}
              data-lusion-index={work.index}
            >
              {work.sticker && (
                <span
                  className={`neo-sticker px-3.5 py-1.5 rounded-full font-mono text-mono-sm font-bold pointer-events-none select-none ${
                    work.sticker === 'LIVE'
                      ? 'bg-[#FFB7B2] text-[#4A342E]'
                      : 'bg-[#FFE8A3] text-[#4A342E]'
                  }`}
                  data-design-text-token="mono-sm"
                >
                  {work.sticker}
                </span>
              )}
              <article
                ref={(el) => {
                  cardRefs.current[idx] = el;
                }}
                data-slot-idx={idx}
                data-lusion-motion={work.motion}
                data-cursor-label={work.cursorLabel}
                role="button"
                tabIndex={0}
                onMouseEnter={() => triggerCardSlotHover(idx)}
                onClick={() => onSelectWork(work)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectWork(work);
                  }
                }}
                className="neo-card lusion-card isolate relative w-full bg-[#FFFCF9] overflow-hidden flex flex-col group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46B78]"
              >
                <div className="w-full h-full flex flex-col">
                  <div
                    className={`relative z-20 px-5 py-2.5 ${work.headerBgClass} border-b-2 border-[#EED8CC] flex items-center justify-between gap-gutter-sm`}
                  >
                    <span data-design-text-token="mono-sm" className={`font-mono text-mono-sm font-bold ${work.headerTextClass}`}>
                      {work.kicker}
                    </span>
                    <span className={`w-3 h-3 rounded-full ${work.dotClass}`} aria-hidden="true" />
                  </div>
                  <div className="relative z-20 px-5 pt-4 pb-2 bg-[#FFFCF9]">
                    <SlotMachineTitle title={work.title} rollPhase={rollPhases[idx] ?? 0} />
                  </div>

                  <div className="p-3 pt-1">
                    {work.kind === 'cover' && work.imageSrc ? (
                      <div
                        className="lusion-webgl-target relative z-10 w-full h-72 md:h-[360px] rounded-[20px] bg-[#FBE5D8] overflow-hidden"
                        data-webgl-kind="cover"
                        data-webgl-bg={work.bgHex}
                      >
                        <ResilientImage
                          src={work.imageSrc}
                          alt={work.imageAlt || work.title}
                          fallbackLabel={work.title}
                          className="lusion-inner-img w-full h-full object-cover"
                        />
                      </div>
                    ) : (
                      <div
                        className="lusion-webgl-target relative z-10 w-full h-72 md:h-[360px] rounded-[20px] flex items-center justify-center p-gutter-xl text-center overflow-hidden"
                        style={{ backgroundColor: work.bgHex }}
                        data-webgl-kind="poster"
                        data-webgl-bg={work.bgHex}
                        data-webgl-num={work.posterNum}
                        data-webgl-sub=""
                      >
                        <span
                          className={`lusion-inner-img font-headline text-display-xl select-none ${
                            work.posterTextClass || 'text-[#4A342E]'
                          }`}
                        >
                          {work.posterNum}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
