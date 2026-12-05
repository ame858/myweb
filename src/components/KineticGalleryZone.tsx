import React, { useEffect, useRef } from 'react';
import { SELECTED_WORKS, WorkItem } from '../data/portfolioData';
import { OvenPreheatState } from '../utils/vitrineLab';
import { OvenTeaserStage, VitrineToyStage } from './VitrineToys';

interface KineticGalleryZoneProps {
  onSelectWork: (work: WorkItem, originRect?: DOMRect) => void;
  preheatMap: Record<string, OvenPreheatState>;
  onNudgeOven: (workIndex: string) => void;
}

interface EditorialSlotSpec {
  /** Desktop 12-column grid span & vertical asymmetry offset */
  readonly gridClass: string;
  /** Responsive aspect ratio for sculptural magazine rhythm (alternating cinema wide & tall editorial) */
  readonly aspectClass: string;
  /** Accent numeral color harmonized with each film's studio lighting */
  readonly accentHex: string;
  /** Soft shadow tint beneath each frameless film */
  readonly shadowRgba: string;
}

const EDITORIAL_SLOTS: readonly EditorialSlotSpec[] = [
  // 01 · CLOUD PATISSERIE — Opening wide sunlit cinema frame (left 7 cols)
  {
    gridClass: 'md:col-span-7',
    aspectClass: 'aspect-[4/3] md:aspect-[16/10]',
    accentHex: '#E46B78',
    shadowRgba: 'rgba(186, 112, 102, 0.24)',
  },
  // 02 · MILLE-FEUILLE — Offset tall macro pastry study (right 5 cols, staggered down)
  {
    gridClass: 'md:col-span-5 md:mt-24 lg:mt-32',
    aspectClass: 'aspect-[4/4.3] md:aspect-[4/4.6]',
    accentHex: '#C97B3A',
    shadowRgba: 'rgba(92, 56, 32, 0.26)',
  },
  // 03 · CRÈME BRÛLÉE — Sculpted thermal flame portrait (left 5 cols, pulled up gently)
  {
    gridClass: 'md:col-span-5 md:-mt-10 lg:-mt-16',
    aspectClass: 'aspect-[4/4.3] md:aspect-[4/4.5]',
    accentHex: '#D8772E',
    shadowRgba: 'rgba(156, 82, 28, 0.24)',
  },
  // 04 · GOLD LEAF — Sweeping dark chiaroscuro cinema frame (right 7 cols, staggered)
  {
    gridClass: 'md:col-span-7 md:mt-16 lg:mt-24',
    aspectClass: 'aspect-[4/3] md:aspect-[16/10]',
    accentHex: '#C73E54',
    shadowRgba: 'rgba(136, 32, 48, 0.26)',
  },
  // 05 · ATTITUDE REEL — Monumental closing panorama anchoring the gallery
  {
    gridClass: 'md:col-span-10 md:col-start-2 md:mt-14 lg:mt-20',
    aspectClass: 'aspect-[4/3] md:aspect-[16/9]',
    accentHex: '#D9646B',
    shadowRgba: 'rgba(138, 66, 62, 0.26)',
  },
] as const;

interface EditorialFilmTileProps {
  work: WorkItem;
  slot: EditorialSlotSpec;
  preheat: OvenPreheatState;
  onSelect: (originRect?: DOMRect) => void;
  onNudge: () => void;
}

const EditorialFilmTile: React.FC<EditorialFilmTileProps> = ({
  work,
  slot,
  preheat,
  onSelect,
  onNudge,
}) => {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  // Lazy play/pause each 1080p film strictly when near viewport for effortless 60fps on desktop & mobile
  useEffect(() => {
    const video = videoRef.current;
    const frame = frameRef.current;
    if (!video || !frame) return;

    video.defaultMuted = true;
    video.muted = true;
    video.playsInline = true;
    video.setAttribute('muted', '');
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', 'true');

    if (typeof IntersectionObserver === 'undefined') {
      video.play().catch(() => {});
      return;
    }

    const io = new IntersectionObserver(
      (entries) => {
        const visible = Boolean(entries[0]?.isIntersecting);
        if (visible) {
          const p = video.play();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } else if (!video.paused) {
          video.pause();
        }
      },
      { rootMargin: '220px 0px', threshold: 0.05 }
    );
    io.observe(frame);
    return () => io.disconnect();
  }, [work.videoSrc]);

  const handleActivate = () => {
    onSelect(frameRef.current?.getBoundingClientRect());
  };

  return (
    <article
      className={`lusion-card group flex flex-col gap-4 md:gap-5 ${slot.gridClass}`}
      data-lusion-motion={work.motion}
      data-lusion-index={work.index}
    >
      {/* Pure Frameless 1080p Cinema Frame — Zero Badges, Zero Boxy Chrome */}
      <div
        ref={frameRef}
        role="button"
        tabIndex={0}
        data-cursor-label={work.cursorLabel || 'WATCH'}
        aria-label={`全屏观看 ${work.index} ${work.title}：${work.subtitleCn}`}
        onClick={handleActivate}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleActivate();
          }
        }}
        className={`relative w-full ${slot.aspectClass} rounded-[18px] md:rounded-[24px] overflow-hidden cursor-pointer ring-1 ring-[#4A342E]/10 transition-[transform,box-shadow] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] md:group-hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46B78]`}
        style={{
          backgroundColor: work.bgHex,
          boxShadow: `0 32px 72px -24px ${slot.shadowRgba}, 0 10px 26px -14px rgba(42, 24, 18, 0.18)`,
        }}
      >
        <div className="lusion-inner-img w-full h-full will-change-transform">
          {work.kind === 'cinema-film' && work.videoSrc ? (
            <video
              ref={videoRef}
              src={work.videoSrc}
              autoPlay
              loop
              muted
              playsInline
              preload="metadata"
              aria-label={work.imageAlt || work.title}
              className="w-full h-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] md:group-hover:scale-[1.045]"
            />
          ) : work.kind === 'vitrine-toy' && work.toyKind ? (
            <VitrineToyStage toyKind={work.toyKind} />
          ) : (
            <OvenTeaserStage work={work} preheatState={preheat} onNudge={onNudge} />
          )}
        </div>

        {/* Subtle luminous top-edge sheen on hover */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-0 md:group-hover:opacity-100 transition-opacity duration-500"
          style={{
            background:
              'linear-gradient(145deg, rgba(255, 248, 243, 0.16) 0%, rgba(255, 248, 243, 0) 42%)',
          }}
        />
      </div>

      {/* Magazine-Grade Editorial Credit Line (Frameless, Quiet, Crisp Hierarchy) */}
      <div className="flex flex-col gap-1.5 px-0.5">
        <div className="flex items-baseline justify-between gap-4 border-b border-[#4A342E]/10 pb-2.5">
          <button
            type="button"
            onClick={handleActivate}
            data-cursor-label={work.cursorLabel || 'WATCH'}
            className="flex items-baseline gap-3 text-left cursor-pointer focus-visible:outline-none focus-visible:text-[#E46B78]"
          >
            <span
              className="font-headline italic font-semibold text-[1.15rem] md:text-[1.45rem] leading-none tabular-nums"
              style={{ color: slot.accentHex }}
            >
              {work.index}
            </span>
            <h3 className="font-headline font-bold uppercase text-[#4A342E] text-[1.2rem] md:text-[1.6rem] leading-none tracking-[-0.02em] transition-colors duration-300 group-hover:text-[#E46B78]">
              {work.title}
            </h3>
          </button>

          <span className="font-mono text-[10px] md:text-[11px] tracking-[0.16em] uppercase text-[#876960] whitespace-nowrap shrink-0 flex items-center gap-1.5">
            <span className="hidden sm:inline">{work.discipline}</span>
            <span className="sm:hidden">{work.year}</span>
            <span
              aria-hidden="true"
              className="inline-block transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 text-[#E46B78]"
            >
              ↗
            </span>
          </span>
        </div>

        <p className="font-body text-[13px] md:text-[14px] leading-relaxed text-[#876960]">
          {work.subtitleCn}
        </p>
      </div>
    </article>
  );
};

export const KineticGalleryZone: React.FC<KineticGalleryZoneProps> = ({
  onSelectWork,
  preheatMap,
  onNudgeOven,
}) => {
  return (
    <section
      id="zone-tape"
      data-gallery-layout="asymmetric-editorial"
      aria-label="第四屏：非对称错落杂志画廊与 1080p 甜点影像作品集"
      className="relative z-10 w-full py-20 sm:py-28 md:py-36 bg-transparent overflow-x-clip"
    >
      <div
        id="zone-tape-inner"
        className="relative z-10 w-full max-w-[1520px] mx-auto px-[5vw] will-change-transform origin-top"
      >
        {/* Architectural Gallery Header */}
        <header className="mb-12 sm:mb-16 md:mb-24">
          <div className="flex items-center justify-between gap-4 border-t border-[#4A342E]/14 pt-5 mb-7 font-mono text-[10.5px] md:text-[11px] tracking-[0.22em] uppercase text-[#876960]">
            <span data-design-text-token="mono-sm">04 · SELECTED WORKS</span>
            <span className="tabular-nums">
              01 — {String(SELECTED_WORKS.length).padStart(2, '0')} · FILM ARCHIVE
            </span>
          </div>

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
            <h2
              id="gallery-diag-title"
              data-design-text-token="display-lg"
              className="font-headline font-bold uppercase text-[#4A342E] text-[clamp(2.5rem,6.2vw,5.4rem)] leading-[0.92] tracking-[-0.03em] select-none"
            >
              SELECTED{' '}
              <span className="italic font-semibold text-[#E46B78]">WORKS.</span>
            </h2>
            <p className="max-w-[360px] font-body text-[13.5px] md:text-[14.5px] leading-relaxed text-[#876960] md:text-right">
              五支法式甜点超现实 3D 影像切片，轻点任一画幅展开全屏有声影院。
            </p>
          </div>
        </header>

        {/* Proposal 4A: Asymmetric Staggered 12-Col Editorial Gallery (Desktop) / Sculpted Single-Col Flow (Mobile) */}
        <div
          id="lusion-gallery-stage"
          className="grid grid-cols-1 md:grid-cols-12 gap-y-14 sm:gap-y-16 md:gap-x-10 lg:gap-x-14 md:gap-y-12 items-start"
        >
          {SELECTED_WORKS.map((work, idx) => {
            const slot = EDITORIAL_SLOTS[idx] ?? EDITORIAL_SLOTS[0];
            const preheat: OvenPreheatState = preheatMap[work.index] ?? {
              nudges: 0,
              userNudged: false,
            };

            return (
              <EditorialFilmTile
                key={work.index}
                work={work}
                slot={slot}
                preheat={preheat}
                onSelect={(rect) => onSelectWork(work, rect)}
                onNudge={() => onNudgeOven(work.index)}
              />
            );
          })}
        </div>
      </div>
    </section>
  );
};
