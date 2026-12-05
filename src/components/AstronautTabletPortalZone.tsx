import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ASTRONAUT_DURATION_SEC,
  ASTRONAUT_POSTER_SRC,
  ASTRONAUT_SCRUB_VIDEO_SRC,
  computeLusionCinemaTilt,
  getAstronautActAtTime,
} from '../utils/astronautOdyssey';
import {
  TabletRestRect,
  computeGravityGlyphTransform,
  computePortalApproachReveal,
  computeTabletPortalProgress,
  evaluateTabletPortalState,
  stepSmoothedScrubTime,
} from '../utils/tabletPortalChoreography';

const DEFAULT_REST_RECT: TabletRestRect = {
  left: 96,
  top: 230,
  width: 680,
  height: 382,
};

interface GravityWordLine {
  readonly text: string;
  readonly variant: 'solid-cocoa' | 'hollow-outline' | 'italic-rose';
  readonly offsetClass: string;
}

const GRAVITY_WORDS: readonly GravityWordLine[] = [
  { text: 'DIVE', variant: 'solid-cocoa', offsetClass: 'pl-0' },
  { text: 'INTO', variant: 'hollow-outline', offsetClass: 'pl-6 sm:pl-10 lg:pl-14' },
  { text: 'SWEET.', variant: 'italic-rose', offsetClass: 'pl-2 sm:pl-4 lg:pl-6' },
] as const;

export const AstronautTabletPortalZone: React.FC = () => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const screenSlotRef = useRef<HTMLDivElement | null>(null);
  const tabletTransformRef = useRef<HTMLDivElement | null>(null);
  const screenClipRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoParallaxRef = useRef<HTMLDivElement | null>(null);
  const editorialRef = useRef<HTMLDivElement | null>(null);
  const glyphRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const ribbonWrapRef = useRef<HTMLDivElement | null>(null);
  const ribbonPathRef = useRef<SVGPathElement | null>(null);
  const ribbonHighlightPathRef = useRef<SVGPathElement | null>(null);
  const exitVignetteRef = useRef<HTMLDivElement | null>(null);

  const [isVideoReady, setIsVideoReady] = useState<boolean>(false);
  const [isReducedMotion, setIsReducedMotion] = useState<boolean>(false);

  const restRectRef = useRef<TabletRestRect>(DEFAULT_REST_RECT);
  const durationRef = useRef<number>(ASTRONAUT_DURATION_SEC);
  const smoothedTimeRef = useRef<number>(0.35);
  const lastAppliedSeekRef = useRef<number>(-1);
  const pendingSeekRef = useRef<number | null>(null);

  // Subtle spatial mouse parallax inside full-screen immersion
  const pointerTargetRef = useRef<{ x01: number; y01: number; inside: boolean }>({
    x01: 0.5,
    y01: 0.5,
    inside: false,
  });
  const pointerSmoothRef = useRef<{ x01: number; y01: number; hover: number }>({
    x01: 0.5,
    y01: 0.5,
    hover: 0,
  });

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setIsReducedMotion(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // Measure resting screen slot inside the sticky stage (independent of transformed child)
  const measureRestRect = useCallback(() => {
    const slotEl = screenSlotRef.current;
    const stageEl = stageRef.current;
    if (!slotEl || !stageEl) return;
    const slotRect = slotEl.getBoundingClientRect();
    const stageRect = stageEl.getBoundingClientRect();
    if (slotRect.width > 80 && slotRect.height > 45) {
      restRectRef.current = {
        left: slotRect.left - stageRect.left,
        top: slotRect.top - stageRect.top,
        width: slotRect.width,
        height: slotRect.height,
      };
    }
  }, []);

  useEffect(() => {
    measureRestRect();
    const onResize = () => measureRestRect();
    window.addEventListener('resize', onResize);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && screenSlotRef.current) {
      ro = new ResizeObserver(() => measureRestRect());
      ro.observe(screenSlotRef.current);
    }
    return () => {
      window.removeEventListener('resize', onResize);
      ro?.disconnect();
    };
  }, [measureRestRect]);

  // Coalesced zero-stutter video seek handler (pairs with 180-keyframe 0-B-frame MP4)
  const requestVideoSeek = useCallback((video: HTMLVideoElement, targetSec: number) => {
    const dur =
      Number.isFinite(video.duration) && video.duration > 0.5
        ? video.duration
        : durationRef.current;
    const clamped = Math.max(0, Math.min(dur - 0.03, targetSec));

    if (video.readyState < 1) {
      pendingSeekRef.current = clamped;
      return;
    }

    if (Math.abs(clamped - lastAppliedSeekRef.current) < 0.016 && !video.seeking) {
      return;
    }

    if (video.seeking) {
      pendingSeekRef.current = clamped;
      return;
    }

    lastAppliedSeekRef.current = clamped;
    pendingSeekRef.current = null;
    try {
      video.currentTime = clamped;
    } catch {
      // Ignore transient seek errors prior to metadata readiness
    }
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const handleLoadedMetadata = () => {
      if (Number.isFinite(video.duration) && video.duration > 0.5) {
        durationRef.current = video.duration;
      }
      setIsVideoReady(true);
      if (pendingSeekRef.current !== null) {
        requestVideoSeek(video, pendingSeekRef.current);
      } else {
        requestVideoSeek(video, smoothedTimeRef.current);
      }
    };

    const handleLoadedData = () => setIsVideoReady(true);

    const handleSeeked = () => {
      if (pendingSeekRef.current !== null) {
        const next = pendingSeekRef.current;
        pendingSeekRef.current = null;
        if (Math.abs(next - video.currentTime) > 0.018) {
          requestVideoSeek(video, next);
        }
      }
    };

    video.addEventListener('loadedmetadata', handleLoadedMetadata);
    video.addEventListener('loadeddata', handleLoadedData);
    video.addEventListener('seeked', handleSeeked);

    if (video.readyState >= 1) {
      handleLoadedMetadata();
    }

    return () => {
      video.removeEventListener('loadedmetadata', handleLoadedMetadata);
      video.removeEventListener('loadeddata', handleLoadedData);
      video.removeEventListener('seeked', handleSeeked);
    };
  }, [requestVideoSeek]);

  // Main 60fps scroll-driven Lusion Tablet Portal + Gravity-Dispersed Words + Pure Immersive Scrub Loop
  useEffect(() => {
    if (isReducedMotion) return;

    let rafId = 0;
    let lastTime = performance.now();

    const mainRibbonLen = ribbonPathRef.current?.getTotalLength?.() ?? 2600;
    const hiRibbonLen = ribbonHighlightPathRef.current?.getTotalLength?.() ?? 2600;
    if (ribbonPathRef.current) {
      ribbonPathRef.current.style.strokeDasharray = `${mainRibbonLen}`;
    }
    if (ribbonHighlightPathRef.current) {
      ribbonHighlightPathRef.current.style.strokeDasharray = `${hiRibbonLen}`;
    }

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;

      const secEl = sectionRef.current;
      if (!secEl) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      const rect = secEl.getBoundingClientRect();
      const vw = window.innerWidth || 1440;
      const vh = window.innerHeight || 900;

      const nearViewport = rect.bottom > -vh * 0.8 && rect.top < vh * 2.2;
      const approach = computePortalApproachReveal(rect.top, vh);
      const progress = computeTabletPortalProgress(rect.top, secEl.offsetHeight, vh);
      const state = evaluateTabletPortalState(
        progress,
        restRectRef.current,
        vw,
        vh,
        durationRef.current
      );

      // Expose live portal telemetry for FooterCollectorZone dark spotlight handoff
      secEl.dataset.portalProgress = progress.toFixed(3);
      secEl.dataset.odysseyDark = state.nocturnalDarkness01.toFixed(3);
      secEl.dataset.zoomT = state.zoomT.toFixed(3);

      if (nearViewport) {
        // 1. GPU-only transform on Frameless Cinema Portal Window (merges Zone 4 approach + full-bleed dive + nocturnal exit)
        const combinedY = state.translateYPx + approach.frameTranslateYPx;
        const combinedScale = state.scale * approach.frameScale;
        const combinedOpacity = state.videoOpacity * approach.frameOpacity;
        if (tabletTransformRef.current) {
          tabletTransformRef.current.style.transform = `translate3d(${state.translateXPx}px, ${combinedY.toFixed(2)}px, 0) scale(${combinedScale.toFixed(4)})`;
          tabletTransformRef.current.style.opacity = combinedOpacity.toFixed(4);
        }

        if (screenClipRef.current) {
          screenClipRef.current.style.borderRadius = `${state.screenRadiusPx}px`;
          screenClipRef.current.style.boxShadow =
            state.bezelOpacity > 0.02
              ? `0 30px 68px -18px rgba(74, 52, 46, ${(0.28 * state.bezelOpacity * approach.approach01).toFixed(3)})`
              : 'none';
        }

        if (exitVignetteRef.current) {
          exitVignetteRef.current.style.opacity = state.exitVignetteOpacity.toFixed(4);
        }

        // 2. Per-Glyph Zero-Gravity Dispersion + silky Zone 4 approach glide
        const tSec = now * 0.001;
        const totalEditorialOpacity = state.editorialOpacity * approach.wordsOpacity;
        if (editorialRef.current) {
          editorialRef.current.style.visibility =
            totalEditorialOpacity > 0.005 ? 'visible' : 'hidden';
        }
        glyphRefs.current.forEach((glyphEl, idx) => {
          if (!glyphEl) return;
          const g = computeGravityGlyphTransform(idx, state.editorialScatterT, tSec);
          const ty = g.tyPx + approach.wordsTranslateYPx;
          glyphEl.style.transform = `translate3d(${g.txPx}px, ${ty.toFixed(2)}px, 0) rotate(${g.rotDeg}deg) scale(${g.scale})`;
          glyphEl.style.opacity = (g.opacity * totalEditorialOpacity).toFixed(4);
          glyphEl.style.filter = g.blurPx > 0.12 ? `blur(${g.blurPx}px)` : 'none';
        });

        // 3. Sweeping Sculpted Patisserie Silk Ribbon (draws gracefully during Zone 4 approach, then exits on dive)
        const effectiveRibbonDraw =
          progress > 0 ? state.ribbonDraw01 : approach.ribbonBaseDraw01;
        if (ribbonWrapRef.current) {
          ribbonWrapRef.current.style.opacity = (state.ribbonOpacity * approach.frameOpacity).toFixed(4);
          ribbonWrapRef.current.style.transform = `translate3d(0, ${(-progress * 90).toFixed(1)}px, 0)`;
        }
        if (ribbonPathRef.current) {
          const offset = mainRibbonLen * (1 - effectiveRibbonDraw);
          ribbonPathRef.current.style.strokeDashoffset = `${offset.toFixed(1)}`;
        }
        if (ribbonHighlightPathRef.current) {
          const offset = hiRibbonLen * (1 - effectiveRibbonDraw);
          ribbonHighlightPathRef.current.style.strokeDashoffset = `${offset.toFixed(1)}`;
        }

        // 4. Pure Scroll-Scrubbed 15s Caramel Pudding Kitten Multiverse Video (zero HUD, zero playback bar)
        const video = videoRef.current;
        smoothedTimeRef.current = stepSmoothedScrubTime(
          smoothedTimeRef.current,
          state.videoTimeSec,
          dt,
          durationRef.current
        );
        const displayTimeSec = smoothedTimeRef.current;
        if (video) {
          if (!video.paused) {
            video.pause();
          }
          requestVideoSeek(video, displayTimeSec);
        }

        const actState = getAstronautActAtTime(displayTimeSec, durationRef.current);
        secEl.dataset.videoTime = displayTimeSec.toFixed(2);
        secEl.dataset.actId = actState.act.id;

        // 5. Subtle spatial mouse parallax inside full-screen immersion (calms cleanly during nocturnal spotlight finale)
        const pTarget = pointerTargetRef.current;
        const pSmooth = pointerSmoothRef.current;
        const pAlpha = 1 - Math.exp(-7.5 * dt);
        pSmooth.x01 += (pTarget.x01 - pSmooth.x01) * pAlpha;
        pSmooth.y01 += (pTarget.y01 - pSmooth.y01) * pAlpha;
        const wantHover = pTarget.inside && state.zoomT > 0.6 && progress < 0.90 ? 1 : 0;
        pSmooth.hover += (wantHover - pSmooth.hover) * pAlpha;

        if (videoParallaxRef.current) {
          const tilt = computeLusionCinemaTilt(
            pSmooth.x01,
            pSmooth.y01,
            pSmooth.hover,
            actState.act.povDepthBoost
          );
          videoParallaxRef.current.style.transform = `translate3d(${tilt.mediaShiftXPx}px, ${tilt.mediaShiftYPx}px, 0) scale(${tilt.mediaScale})`;
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [isReducedMotion, requestVideoSeek]);

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const vw = window.innerWidth || 1;
    const vh = window.innerHeight || 1;
    pointerTargetRef.current = {
      x01: e.clientX / vw,
      y01: e.clientY / vh,
      inside: true,
    };
  };

  const handleStagePointerLeave = () => {
    pointerTargetRef.current = { x01: 0.5, y01: 0.5, inside: false };
  };

  let runningGlyphIdx = 0;

  return (
    <section
      id="zone-odyssey"
      ref={sectionRef}
      data-portal-progress="0.000"
      data-odyssey-dark="0.000"
      data-zoom-t="0.000"
      data-video-time="0.35"
      data-act-id="approach"
      aria-label="沉浸式无框视窗入镜与 15 秒焦糖布丁小猫甜点多世界穿越"
      className="relative z-[18] w-full min-h-[340vh] md:min-h-[430vh] motion-reduce:min-h-screen"
    >
      <div
        ref={stageRef}
        onPointerMove={handleStagePointerMove}
        onPointerLeave={handleStagePointerLeave}
        className="sticky top-0 h-screen w-full overflow-hidden flex items-center justify-center"
      >
        {/* Sweeping Sculpted Patisserie Silk Ribbon Backdrop */}
        <div
          ref={ribbonWrapRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 will-change-transform"
        >
          <svg
            viewBox="0 0 1440 900"
            preserveAspectRatio="xMidYMid slice"
            className="w-full h-full opacity-45 lg:opacity-100"
          >
            <defs>
              <linearGradient id="odyssey-silk-grad" x1="0%" y1="15%" x2="100%" y2="85%">
                <stop offset="0%" stopColor="#FF96A4" stopOpacity="0.88" />
                <stop offset="42%" stopColor="#FFC1B4" stopOpacity="0.92" />
                <stop offset="76%" stopColor="#FFE1B6" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#F2A4B0" stopOpacity="0.82" />
              </linearGradient>
              <linearGradient id="odyssey-silk-sheen" x1="10%" y1="0%" x2="90%" y2="100%">
                <stop offset="0%" stopColor="#FFF7F0" stopOpacity="0.72" />
                <stop offset="50%" stopColor="#FFE8D6" stopOpacity="0.38" />
                <stop offset="100%" stopColor="#FFF7F0" stopOpacity="0.65" />
              </linearGradient>
              <filter id="odyssey-ribbon-shadow" x="-15%" y="-15%" width="130%" height="130%">
                <feDropShadow dx="0" dy="18" stdDeviation="20" floodColor="#B86B62" floodOpacity="0.18" />
              </filter>
            </defs>

            <path
              ref={ribbonPathRef}
              d="M -110 790 C 90 740, 220 590, 460 565 C 720 538, 795 720, 1085 620 C 1270 556, 1340 285, 1540 120"
              fill="none"
              stroke="url(#odyssey-silk-grad)"
              strokeWidth="68"
              strokeLinecap="round"
              filter="url(#odyssey-ribbon-shadow)"
            />
            <path
              ref={ribbonHighlightPathRef}
              d="M -110 777 C 90 727, 220 577, 460 552 C 720 525, 795 707, 1085 607 C 1270 543, 1340 272, 1540 107"
              fill="none"
              stroke="url(#odyssey-silk-sheen)"
              strokeWidth="13"
              strokeLinecap="round"
            />
          </svg>
        </div>

        {/* Clean Asymmetric Split: Left Obsidian Tablet Portal + Right Gravity-Dispersed Sculptural Words */}
        <div className="relative z-10 w-full max-w-[1380px] mx-auto px-6 sm:px-10 md:px-14 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          {/* LEFT COLUMN (7 cols): Resting Slot + GPU-Zooming Obsidian Tablet (z-20 so portal expands cleanly over dispersing letters) */}
          <div className="relative z-20 lg:col-span-7 flex items-center justify-center">
            <div
              ref={screenSlotRef}
              className="relative w-full max-w-[740px] aspect-video"
            >
              <div
                ref={tabletTransformRef}
                data-testid="odyssey-tablet-frame"
                className="relative w-full h-full will-change-transform origin-center motion-reduce:!transform-none motion-reduce:!opacity-100"
              >
                {/* Frameless 16:9 Cinema Window (no black bezel — smooth rounded corners morphing to full-bleed 0px) */}
                <div
                  ref={screenClipRef}
                  className="relative w-full h-full overflow-hidden bg-[#F3DFD0]"
                  style={{
                    borderRadius: '20px',
                    boxShadow: '0 30px 68px -18px rgba(74, 52, 46, 0.28)',
                  }}
                >
                  <div
                    ref={videoParallaxRef}
                    className="relative w-full h-full will-change-transform"
                  >
                    <img
                      src={ASTRONAUT_POSTER_SRC}
                      alt="焦糖布丁小猫站在巨型草莓马卡龙上跃入奶油云环的甜点多世界穿越"
                      className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
                        isVideoReady ? 'opacity-0' : 'opacity-100'
                      }`}
                    />
                    <video
                      ref={videoRef}
                      data-testid="odyssey-scrub-video"
                      src={ASTRONAUT_SCRUB_VIDEO_SRC}
                      poster={ASTRONAUT_POSTER_SRC}
                      preload="auto"
                      playsInline
                      muted
                      controls={isReducedMotion}
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  </div>
                  {/* Soft nocturnal radial vignette feathering edges during final dissolve into Zone 6 dark spotlight */}
                  <div
                    ref={exitVignetteRef}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{
                      opacity: 0,
                      background:
                        'radial-gradient(ellipse 64% 66% at 50% 50%, rgba(7,5,5,0) 26%, rgba(7,5,5,0.68) 72%, rgba(7,5,5,0.98) 100%)',
                    }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN (5 cols): Direction 1 — Pure Gravity-Dispersed Giant Sculptural Words */}
          <div
            ref={editorialRef}
            data-testid="odyssey-gravity-words"
            className="relative z-10 lg:col-span-5 flex flex-col items-start justify-center select-none pointer-events-none"
          >
            <h2
              data-design-text-token="display-xl"
              aria-label="DIVE INTO SWEET."
              className="flex flex-col gap-1 sm:gap-1.5 font-headline uppercase leading-[0.90] tracking-[-0.035em] text-[clamp(3.35rem,7.2vw,6.85rem)]"
            >
              {GRAVITY_WORDS.map((word) => (
                <span
                  key={word.text}
                  className={`flex items-baseline whitespace-nowrap ${word.offsetClass} ${
                    word.variant === 'solid-cocoa'
                      ? 'font-bold text-[#4A342E]'
                      : word.variant === 'hollow-outline'
                        ? 'italic font-semibold odyssey-outline-glyph'
                        : 'italic font-semibold text-[#D86573]'
                  }`}
                >
                  {Array.from(word.text).map((ch, localIdx) => {
                    const gIdx = runningGlyphIdx++;
                    return (
                      <span
                        key={`${word.text}-${localIdx}`}
                        ref={(el) => {
                          glyphRefs.current[gIdx] = el;
                        }}
                        aria-hidden="true"
                        className="inline-block will-change-transform motion-reduce:!transform-none motion-reduce:!opacity-100 motion-reduce:!filter-none"
                      >
                        {ch}
                      </span>
                    );
                  })}
                </span>
              ))}
            </h2>
          </div>
        </div>
      </div>
    </section>
  );
};
