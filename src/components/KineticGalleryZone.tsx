import React, { useEffect, useRef } from 'react';
import { SELECTED_WORKS, WorkItem } from '../data/portfolioData';
import { getPreloadedBlobUrl } from '../utils/mediaPreloader';
import { OvenPreheatState } from '../utils/vitrineLab';
import { OvenTeaserStage, VitrineToyStage } from './VitrineToys';

interface KineticGalleryZoneProps {
  onSelectWork: (work: WorkItem, originRect?: DOMRect) => void;
  preheatMap: Record<string, OvenPreheatState>;
  onNudgeOven: (workIndex: string) => void;
  mediaReady?: boolean;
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

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function easeOutCubic(t: number): number {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 3);
}

interface EditorialFilmTileProps {
  work: WorkItem;
  slot: EditorialSlotSpec;
  preheat: OvenPreheatState;
  mediaReady: boolean;
  onSelect: (originRect?: DOMRect) => void;
  onNudge: () => void;
  tileRef: (el: HTMLElement | null) => void;
}

const EditorialFilmTile: React.FC<EditorialFilmTileProps> = ({
  work,
  slot,
  preheat,
  mediaReady,
  onSelect,
  onNudge,
  tileRef,
}) => {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  // Instant zero-black-screen RAM playback when preloaded via AtelierPreloader (blob: URL uses 0 network sockets!).
  // Falls back cleanly to socket-releasing lazy streaming if user manually bypassed preloader.
  useEffect(() => {
    const video = videoRef.current;
    const frame = frameRef.current;
    if (!video || !frame || !work.videoSrc) return;

    const cachedBlob = getPreloadedBlobUrl(work.videoSrc);
    const filmSrc = cachedBlob ?? work.videoSrc;
    const isLocalBlob = Boolean(cachedBlob);

    video.defaultMuted = true;
    video.muted = true;
    video.playsInline = true;
    video.setAttribute('muted', '');
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', 'true');

    let isSrcAttached = false;

    const ensureAttached = () => {
      if (!isSrcAttached || video.getAttribute('src') !== filmSrc) {
        video.src = filmSrc;
        isSrcAttached = true;
      }
    };

    const attachAndPlay = () => {
      ensureAttached();
      const p = video.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    };

    const detachAndReleaseSocket = () => {
      if (!video.paused) {
        video.pause();
      }
      // Only tear down src for network URLs — local blob: URLs hold 0 HTTP sockets and keep Frame 1 painted!
      if (!isLocalBlob && isSrcAttached) {
        video.removeAttribute('src');
        video.load();
        isSrcAttached = false;
      }
    };

    // If preloaded into RAM, bind blob: src immediately so Frame 1 is decoded & ready before user even scrolls down!
    if (isLocalBlob) {
      ensureAttached();
    }

    if (typeof IntersectionObserver === 'undefined') {
      attachAndPlay();
      return;
    }

    const playIo = new IntersectionObserver(
      (entries) => {
        const visible = Boolean(entries[0]?.isIntersecting);
        if (visible) {
          attachAndPlay();
        } else if (!video.paused) {
          video.pause();
        }
      },
      { rootMargin: '220px 0px', threshold: 0.02 }
    );

    const socketIo = !isLocalBlob
      ? new IntersectionObserver(
          (entries) => {
            const near = Boolean(entries[0]?.isIntersecting);
            if (!near) {
              detachAndReleaseSocket();
            }
          },
          { rootMargin: '540px 0px', threshold: 0 }
        )
      : null;

    playIo.observe(frame);
    socketIo?.observe(frame);
    return () => {
      playIo.disconnect();
      socketIo?.disconnect();
      detachAndReleaseSocket();
    };
  }, [work.videoSrc, mediaReady]);

  const handleActivate = () => {
    onSelect(frameRef.current?.getBoundingClientRect());
  };

  return (
    <article
      ref={tileRef}
      className={`lusion-card group flex flex-col gap-4 md:gap-5 ${slot.gridClass}`}
      data-lusion-motion={work.motion}
      data-lusion-index={work.index}
    >
      {/* Pure Frameless 1080p Cinema Frame — Zero Badges, Zero Boxy Chrome */}
      <div
        ref={frameRef}
        data-tile-frame="true"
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
        className={`relative w-full ${slot.aspectClass} rounded-[18px] md:rounded-[24px] overflow-hidden cursor-pointer ring-1 ring-[#4A342E]/10 transition-shadow duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46B78]`}
        style={{
          backgroundColor: work.bgHex,
          boxShadow: `0 32px 72px -24px ${slot.shadowRgba}, 0 10px 26px -14px rgba(42, 24, 18, 0.18)`,
        }}
      >
        <div
          data-tile-parallax="true"
          className="lusion-inner-img w-full h-full will-change-transform"
        >
          {work.kind === 'cinema-film' && work.videoSrc ? (
            <video
              ref={videoRef}
              loop
              muted
              playsInline
              preload="none"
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

      {/* Magazine-Grade Kinetic Editorial Credit Line (Masked Curtain Rise + Hairline Draw + Velocity Skew) */}
      <div className="flex flex-col gap-1.5 px-0.5">
        <div className="relative pb-2.5">
          <div className="overflow-hidden py-0.5">
            <div
              data-tile-title-row="true"
              className="flex items-baseline justify-between gap-4 will-change-transform motion-reduce:!opacity-100 motion-reduce:!transform-none"
            >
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
                <h3
                  data-tile-heading="true"
                  className="font-headline font-bold uppercase text-[#4A342E] text-[1.2rem] md:text-[1.6rem] leading-none tracking-[-0.02em] transition-colors duration-300 group-hover:text-[#E46B78]"
                >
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
          </div>

          {/* Scroll-Drawn Editorial Hairline Rule */}
          <div
            data-tile-rule="true"
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-[1px] bg-[#4A342E]/14 origin-left will-change-transform motion-reduce:!transform-none"
          />
        </div>

        <div className="overflow-hidden">
          <p
            data-tile-subtitle="true"
            className="font-mono text-[11px] md:text-[11.5px] tracking-[0.14em] uppercase text-[#876960]/90 will-change-transform motion-reduce:!opacity-100 motion-reduce:!transform-none"
          >
            {work.role}
          </p>
        </div>
      </div>
    </article>
  );
};

export const KineticGalleryZone: React.FC<KineticGalleryZoneProps> = ({
  onSelectWork,
  preheatMap,
  onNudgeOven,
  mediaReady = false,
}) => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);
  const headerRuleRef = useRef<HTMLDivElement | null>(null);
  const headerKickerRef = useRef<HTMLDivElement | null>(null);
  const diagWord0Ref = useRef<HTMLSpanElement | null>(null);
  const diagWord1Ref = useRef<HTMLSpanElement | null>(null);
  const headerDescRef = useRef<HTMLParagraphElement | null>(null);
  const tileRefs = useRef<Array<HTMLElement | null>>([]);

  // Continuous live-viewport 60fps Lusion editorial typography & parallax choreography
  // (100% immune to GSAP ScrollTrigger offset drift under Lenis syncTouch or dynamic mobile address bars)
  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    let rafId = 0;
    let lastNow = performance.now();
    let lastScrollY = window.scrollY || window.pageYOffset || 0;
    let smoothVelSkew = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.004, (now - lastNow) / 1000));
      lastNow = now;

      const secEl = sectionRef.current;
      const vh = window.innerHeight || 844;
      const curScrollY = window.scrollY || window.pageYOffset || 0;
      const scrollVelPxSec = (curScrollY - lastScrollY) / dt;
      lastScrollY = curScrollY;

      const targetSkew = Math.max(-5.5, Math.min(5.5, scrollVelPxSec / -340));
      smoothVelSkew += (targetSkew - smoothVelSkew) * (1 - Math.exp(-9.5 * dt));
      if (Math.abs(smoothVelSkew) < 0.02) smoothVelSkew = 0;

      if (secEl) {
        const secRect = secEl.getBoundingClientRect();
        const nearGallery = secRect.bottom > -vh * 0.4 && secRect.top < vh * 1.4;

        if (nearGallery) {
          // 1. Header Choreography: Hairline draw + Diagonal Clip-Path Skew Wipe on "SELECTED WORKS." + Curtain Desc
          const headerEl = headerRef.current;
          if (headerEl) {
            const hr = headerEl.getBoundingClientRect();
            const headerProg = clamp01((vh * 0.94 - hr.top) / Math.max(120, vh * 0.44));
            const ruleT = easeOutCubic(clamp01(headerProg / 0.62));
            const word0T = easeOutCubic(clamp01((headerProg - 0.04) / 0.66));
            const word1T = easeOutCubic(clamp01((headerProg - 0.16) / 0.68));
            const descT = easeOutCubic(clamp01((headerProg - 0.28) / 0.62));

            if (headerRuleRef.current) {
              headerRuleRef.current.style.transform = `scaleX(${ruleT.toFixed(4)})`;
            }
            if (headerKickerRef.current) {
              headerKickerRef.current.style.opacity = ruleT.toFixed(3);
              headerKickerRef.current.style.transform = `translate3d(0px, ${((1 - ruleT) * 14).toFixed(1)}px, 0px)`;
            }

            const applyDiagWord = (el: HTMLSpanElement | null, t: number, extraSkew: number) => {
              if (!el) return;
              const tx = -36 * (1 - t);
              const ty = 28 * (1 - t);
              const sk = 11 * (1 - t) + extraSkew;
              const rightEdge = t * 116;
              const bottomRight = Math.max(0, t * 110 - 6);
              el.style.opacity = (0.08 + 0.92 * t).toFixed(3);
              el.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0px) skewX(${sk.toFixed(2)}deg)`;
              el.style.clipPath =
                t >= 0.995
                  ? 'none'
                  : `polygon(-8% -20%, ${rightEdge.toFixed(1)}% -20%, ${bottomRight.toFixed(1)}% 125%, -8% 125%)`;
            };

            applyDiagWord(diagWord0Ref.current, word0T, smoothVelSkew);
            applyDiagWord(diagWord1Ref.current, word1T, smoothVelSkew * 1.15);

            if (headerDescRef.current) {
              headerDescRef.current.style.opacity = descT.toFixed(3);
              headerDescRef.current.style.transform = `translate3d(0px, ${((1 - descT) * 105).toFixed(1)}%, 0px)`;
            }
          }

          // 2. Per-Work Editorial Tile Choreography: Frame float + inner parallax + masked curtain typography + hairline draw
          for (let i = 0; i < tileRefs.current.length; i++) {
            const tile = tileRefs.current[i];
            if (!tile) continue;
            const tr = tile.getBoundingClientRect();
            if (tr.bottom < -vh * 0.25 || tr.top > vh * 1.25) continue;

            // Frame reveal as tile rises into view
            const frameRaw = clamp01((vh * 0.96 - tr.top) / Math.max(160, vh * 0.42));
            const frameT = easeOutCubic(frameRaw);
            const frameEl = tile.querySelector<HTMLElement>('[data-tile-frame="true"]');
            if (frameEl) {
              const fy = (1 - frameT) * 32;
              const fScale = 0.962 + 0.038 * frameT;
              frameEl.style.opacity = (0.35 + 0.65 * frameT).toFixed(3);
              frameEl.style.transform = `translate3d(0px, ${fy.toFixed(1)}px, 0px) scale(${fScale.toFixed(4)})`;
            }

            // Inner cinema media gentle scroll parallax
            const parallaxEl = tile.querySelector<HTMLElement>('[data-tile-parallax="true"]');
            if (parallaxEl) {
              const centerDelta = (tr.top + tr.height * 0.5 - vh * 0.5) / Math.max(1, vh);
              const clampedDelta = Math.max(-1, Math.min(1, centerDelta));
              const py = clampedDelta * -16;
              parallaxEl.style.transform = `translate3d(0px, ${py.toFixed(1)}px, 0px) scale(1.06)`;
            }

            // Title row & subtitle masked curtain choreography anchored to the credit band's live position
            const titleRow = tile.querySelector<HTMLElement>('[data-tile-title-row="true"]');
            const headingEl = tile.querySelector<HTMLElement>('[data-tile-heading="true"]');
            const ruleEl = tile.querySelector<HTMLElement>('[data-tile-rule="true"]');
            const subEl = tile.querySelector<HTMLElement>('[data-tile-subtitle="true"]');

            const creditAnchorEl = titleRow?.parentElement ?? tile;
            const creditAnchorY = creditAnchorEl.getBoundingClientRect().top;
            const creditProg = clamp01((vh * 0.96 - creditAnchorY) / Math.max(100, vh * 0.28));
            const titleT = easeOutCubic(clamp01(creditProg / 0.78));
            const ruleT = easeOutCubic(clamp01((creditProg - 0.08) / 0.76));
            const subT = easeOutCubic(clamp01((creditProg - 0.18) / 0.78));

            if (titleRow) {
              const tyPct = (1 - titleT) * 110;
              const skewY = (1 - titleT) * 4.8;
              titleRow.style.opacity = titleT.toFixed(3);
              titleRow.style.transform = `translate3d(0px, ${tyPct.toFixed(1)}%, 0px) skewY(${skewY.toFixed(2)}deg) skewX(${(smoothVelSkew * 0.55).toFixed(2)}deg)`;
            }
            if (headingEl) {
              const extraTrack = (1 - titleT) * 0.075;
              headingEl.style.letterSpacing = `${(-0.02 + extraTrack).toFixed(4)}em`;
            }
            if (ruleEl) {
              ruleEl.style.transform = `scaleX(${ruleT.toFixed(4)})`;
            }
            if (subEl) {
              const subYPct = (1 - subT) * 105;
              subEl.style.opacity = subT.toFixed(3);
              subEl.style.transform = `translate3d(0px, ${subYPct.toFixed(1)}%, 0px)`;
            }
          }
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <section
      id="zone-tape"
      ref={sectionRef}
      data-gallery-layout="asymmetric-editorial"
      aria-label="第四屏：非对称错落杂志画廊与 1080p 甜点影像作品集"
      className="relative z-10 w-full py-20 sm:py-28 md:py-36 bg-transparent overflow-x-clip"
    >
      <div
        id="zone-tape-inner"
        className="relative z-10 w-full max-w-[1520px] mx-auto px-[5vw] will-change-transform origin-top"
      >
        {/* Architectural Gallery Header with Live Diagonal Clip-Path & Velocity Skew Typography */}
        <header ref={headerRef} className="mb-12 sm:mb-16 md:mb-24">
          <div className="relative pt-5 mb-7">
            <div
              ref={headerRuleRef}
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-[1px] bg-[#4A342E]/16 origin-left will-change-transform motion-reduce:!transform-none"
            />
            <div
              ref={headerKickerRef}
              className="flex items-center justify-between gap-4 font-mono text-[10.5px] md:text-[11px] tracking-[0.22em] uppercase text-[#876960] will-change-transform motion-reduce:!opacity-100 motion-reduce:!transform-none"
            >
              <span data-design-text-token="mono-sm">04 · SELECTED WORKS</span>
              <span className="tabular-nums">
                01 — {String(SELECTED_WORKS.length).padStart(2, '0')} · FILM ARCHIVE
              </span>
            </div>
          </div>

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
            <h2
              id="gallery-diag-title"
              data-design-text-token="display-lg"
              className="font-headline font-bold uppercase text-[#4A342E] text-[clamp(2.5rem,6.2vw,5.4rem)] leading-[0.92] tracking-[-0.03em] select-none flex flex-wrap items-baseline gap-x-[0.24em]"
            >
              <span
                ref={diagWord0Ref}
                data-gallery-diag-word="0"
                className="inline-block will-change-transform motion-reduce:!opacity-100 motion-reduce:!transform-none motion-reduce:![clip-path:none]"
              >
                SELECTED
              </span>
              <span
                ref={diagWord1Ref}
                data-gallery-diag-word="1"
                className="inline-block italic font-semibold text-[#E46B78] will-change-transform motion-reduce:!opacity-100 motion-reduce:!transform-none motion-reduce:![clip-path:none]"
              >
                WORKS.
              </span>
            </h2>
            <div className="overflow-hidden max-w-[300px]">
              <p
                ref={headerDescRef}
                className="font-mono text-[10.5px] md:text-[11px] tracking-[0.18em] uppercase leading-relaxed text-[#876960] md:text-right will-change-transform motion-reduce:!opacity-100 motion-reduce:!transform-none"
              >
                FIVE SURREAL PATISSERIE STUDIES.
                <br />
                TAP ANY FRAME TO WATCH.
              </p>
            </div>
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
                mediaReady={mediaReady}
                onSelect={(rect) => onSelectWork(work, rect)}
                onNudge={() => onNudgeOven(work.index)}
                tileRef={(el) => {
                  tileRefs.current[idx] = el;
                }}
              />
            );
          })}
        </div>
      </div>
    </section>
  );
};
