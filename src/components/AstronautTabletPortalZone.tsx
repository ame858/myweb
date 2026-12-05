import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ASTRONAUT_DURATION_SEC,
  ASTRONAUT_POSTER_SRC,
  ASTRONAUT_SCRUB_VIDEO_SRC,
  ASTRONAUT_VIDEO_SRC,
  computeLusionCinemaTilt,
  getAstronautActAtTime,
} from '../utils/astronautOdyssey';
import {
  FINALE_WAVE_CONFIG,
  SLOW_CINEMA_CONFIG,
  TabletRestRect,
  computeFinaleHandoffState,
  computeGravityGlyphTransform,
  computePortalApproachReveal,
  computeTabletPortalProgress,
  computeTargetForwardPlaybackRate,
  evaluateTabletPortalState,
  shouldGateDownwardScroll,
  smoothstep,
  stepCinemaPlaybackRate,
} from '../utils/tabletPortalChoreography';

interface AstronautTabletPortalZoneProps {
  onOpenOdysseyModal?: (originRect?: DOMRect) => void;
}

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

interface OdysseyMoteSpec {
  readonly leftPct: number;
  readonly topPct: number;
  readonly sizePx: number;
  readonly dxPx: number;
  readonly durSec: number;
  readonly delaySec: number;
  readonly peakOpacity: number;
  readonly warmGold: boolean;
}

const ODYSSEY_MOTES: readonly OdysseyMoteSpec[] = [
  { leftPct: 12, topPct: 74, sizePx: 4, dxPx: 14, durSec: 7.4, delaySec: -1.2, peakOpacity: 0.52, warmGold: true },
  { leftPct: 21, topPct: 48, sizePx: 6, dxPx: -18, durSec: 9.2, delaySec: -4.1, peakOpacity: 0.36, warmGold: false },
  { leftPct: 29, topPct: 82, sizePx: 3.5, dxPx: 12, durSec: 6.8, delaySec: -2.6, peakOpacity: 0.56, warmGold: true },
  { leftPct: 37, topPct: 34, sizePx: 5, dxPx: 20, durSec: 8.6, delaySec: -5.4, peakOpacity: 0.4, warmGold: false },
  { leftPct: 44, topPct: 68, sizePx: 3, dxPx: -12, durSec: 6.2, delaySec: -0.9, peakOpacity: 0.48, warmGold: true },
  { leftPct: 53, topPct: 26, sizePx: 5.5, dxPx: 16, durSec: 8.9, delaySec: -3.7, peakOpacity: 0.38, warmGold: true },
  { leftPct: 61, topPct: 79, sizePx: 4, dxPx: -15, durSec: 7.1, delaySec: -6.1, peakOpacity: 0.54, warmGold: false },
  { leftPct: 69, topPct: 42, sizePx: 6.5, dxPx: 22, durSec: 9.8, delaySec: -2.1, peakOpacity: 0.34, warmGold: true },
  { leftPct: 76, topPct: 66, sizePx: 3.5, dxPx: -14, durSec: 6.5, delaySec: -4.8, peakOpacity: 0.5, warmGold: true },
  { leftPct: 84, topPct: 32, sizePx: 5, dxPx: 15, durSec: 8.2, delaySec: -1.8, peakOpacity: 0.42, warmGold: false },
  { leftPct: 89, topPct: 76, sizePx: 4, dxPx: -16, durSec: 7.7, delaySec: -3.2, peakOpacity: 0.48, warmGold: true },
  { leftPct: 16, topPct: 28, sizePx: 4.5, dxPx: 13, durSec: 8.4, delaySec: -5.9, peakOpacity: 0.38, warmGold: false },
  { leftPct: 48, topPct: 86, sizePx: 4, dxPx: 11, durSec: 6.9, delaySec: -2.9, peakOpacity: 0.52, warmGold: true },
  { leftPct: 72, topPct: 20, sizePx: 3.5, dxPx: -13, durSec: 7.5, delaySec: -0.4, peakOpacity: 0.46, warmGold: true },
] as const;

const isMobileViewport = (): boolean =>
  typeof window !== 'undefined' && window.innerWidth < 768;

const isWebKitSafari = (): boolean => {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return /Safari/i.test(ua) && !/Chrome|Chromium|Edg|OPR/i.test(ua);
};

function configureInlineMutedVideo(video: HTMLVideoElement | null): void {
  if (!video) return;
  video.defaultMuted = true;
  video.muted = true;
  video.playsInline = true;
  video.setAttribute('muted', '');
  video.setAttribute('playsinline', '');
  video.setAttribute('webkit-playsinline', 'true');
}

/**
 * Mobile (< 768px) Proposal A: Refined single-screen editorial card flow.
 * Eliminates 340vh sticky hijack & sudden fullscreen takeover during fast thumb swipes,
 * loads ONLY the single +faststart 1080p stream on demand, unlocks iOS/WeChat autoplay cleanly,
 * and lets users tap anytime to launch the full-bleed theater modal with audio.
 */
const MobileOdysseyCardSection: React.FC<{
  onOpenOdysseyModal?: (originRect?: DOMRect) => void;
}> = ({ onOpenOdysseyModal }) => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [shouldLoad, setShouldLoad] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isEnded, setIsEnded] = useState<boolean>(false);
  const [actLabel, setActLabel] = useState<string>('CREAM RING LEAP');
  const inViewRef = useRef<boolean>(false);

  const tryPlaySafe = useCallback(() => {
    const video = videoRef.current;
    if (!video || !inViewRef.current) return;
    configureInlineMutedVideo(video);
    try {
      video.playbackRate = 0.78;
    } catch {
      // Ignore unsupported rate clamps
    }
    if (video.ended || video.currentTime >= FINALE_WAVE_CONFIG.loopEndSec) {
      return;
    }
    const p = video.play();
    if (p && typeof p.then === 'function') {
      p.then(() => setIsPlaying(true)).catch(() => {});
    }
  }, []);

  // Lazy load when within 1.5 viewports, play smoothly when visible, pause when scrolled away
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setShouldLoad(true);
      inViewRef.current = true;
      return;
    }

    const loadIo = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setShouldLoad(true);
          loadIo.disconnect();
        }
      },
      { rootMargin: '900px 0px' }
    );
    loadIo.observe(el);

    const playIo = new IntersectionObserver(
      (entries) => {
        const visible = Boolean(entries[0]?.isIntersecting);
        inViewRef.current = visible;
        const video = videoRef.current;
        if (visible) {
          setShouldLoad(true);
          tryPlaySafe();
        } else if (video && !video.paused) {
          video.pause();
          setIsPlaying(false);
        }
      },
      { threshold: 0.25 }
    );
    playIo.observe(el);

    return () => {
      loadIo.disconnect();
      playIo.disconnect();
    };
  }, [tryPlaySafe]);

  // Unlock iOS Safari / WeChat autoplay on the user's first touch anywhere on the page
  useEffect(() => {
    const unlock = () => {
      if (inViewRef.current) {
        tryPlaySafe();
      }
    };
    window.addEventListener('touchstart', unlock, { passive: true });
    window.addEventListener('pointerdown', unlock, { passive: true });
    return () => {
      window.removeEventListener('touchstart', unlock);
      window.removeEventListener('pointerdown', unlock);
    };
  }, [tryPlaySafe]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !shouldLoad) return;
    configureInlineMutedVideo(video);

    const handleTimeUpdate = () => {
      const dur =
        Number.isFinite(video.duration) && video.duration > 0.5
          ? video.duration
          : ASTRONAUT_DURATION_SEC;
      const t = video.currentTime;
      setActLabel(getAstronautActAtTime(t, dur).act.label);
      if (sectionRef.current) {
        sectionRef.current.dataset.videoTime = t.toFixed(2);
      }

      if (t >= Math.min(FINALE_WAVE_CONFIG.loopEndSec, dur - 0.06)) {
        if (!video.paused) video.pause();
        setIsEnded(true);
        setIsPlaying(false);
      }
    };

    const handleCanPlay = () => {
      if (inViewRef.current && !isEnded) {
        tryPlaySafe();
      }
    };

    const handlePlaying = () => setIsPlaying(true);

    video.addEventListener('timeupdate', handleTimeUpdate);
    video.addEventListener('canplay', handleCanPlay);
    video.addEventListener('playing', handlePlaying);

    if (video.readyState >= 2 && inViewRef.current && !isEnded) {
      tryPlaySafe();
    }

    return () => {
      video.removeEventListener('timeupdate', handleTimeUpdate);
      video.removeEventListener('canplay', handleCanPlay);
      video.removeEventListener('playing', handlePlaying);
    };
  }, [shouldLoad, isEnded, tryPlaySafe]);

  const handleReplay = (e: React.MouseEvent) => {
    e.stopPropagation();
    const video = videoRef.current;
    if (!video) return;
    setIsEnded(false);
    try {
      video.currentTime = 0;
    } catch {
      // Ignore
    }
    inViewRef.current = true;
    tryPlaySafe();
  };

  const handleOpenFullscreen = () => {
    onOpenOdysseyModal?.(cardRef.current?.getBoundingClientRect());
  };

  return (
    <section
      id="zone-odyssey"
      ref={sectionRef}
      data-portal-mode="mobile-poster"
      data-portal-progress="0.000"
      data-odyssey-dark="0.000"
      data-video-time="0.00"
      aria-label="布丁小猫 15 秒一镜到底无框竖版电影海报"
      className="relative z-[18] w-full py-12 sm:py-16 px-[4.5vw]"
    >
      {/* Proposal 5A: Pure Frameless 4:5 Editorial Cinema Poster (zero white box, zero pill buttons, zero progress bar) */}
      <div
        ref={cardRef}
        role="button"
        tabIndex={0}
        data-testid="odyssey-tablet-frame"
        aria-label="轻点全屏有声观看焦糖布丁小猫 15 秒一镜到底短片"
        onClick={handleOpenFullscreen}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleOpenFullscreen();
          }
        }}
        className="group relative w-full max-w-[520px] mx-auto aspect-[4/5] rounded-[22px] overflow-hidden bg-[#180E0B] shadow-[0_34px_76px_-22px_rgba(20,10,8,0.48)] ring-1 ring-white/15 cursor-pointer active:scale-[0.992] transition-transform duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46B78]"
      >
        <img
          src={ASTRONAUT_POSTER_SRC}
          alt="焦糖布丁小猫甜点多世界穿越封面"
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
            isPlaying || isEnded ? 'opacity-0' : 'opacity-100'
          }`}
        />
        <video
          ref={videoRef}
          data-testid="odyssey-cinema-video"
          src={shouldLoad ? ASTRONAUT_VIDEO_SRC : undefined}
          poster={ASTRONAUT_POSTER_SRC}
          autoPlay
          muted
          playsInline
          preload={shouldLoad ? 'auto' : 'metadata'}
          className="w-full h-full object-cover block"
        />

        {/* Delicate floating gold-leaf motes for cinema atmosphere */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden opacity-65"
        >
          {ODYSSEY_MOTES.slice(0, 8).map((mote, idx) => (
            <span
              key={`mobile-mote-${idx}`}
              className="odyssey-mote"
              style={
                {
                  left: `${mote.leftPct}%`,
                  top: `${mote.topPct}%`,
                  width: `${mote.sizePx}px`,
                  height: `${mote.sizePx}px`,
                  '--mote-dx': `${mote.dxPx}px`,
                  '--mote-dur': `${mote.durSec}s`,
                  '--mote-delay': `${mote.delaySec}s`,
                  '--mote-peak': `${mote.peakOpacity}`,
                  background: mote.warmGold
                    ? 'radial-gradient(circle, rgba(255, 244, 214, 0.94) 0%, rgba(246, 202, 134, 0.5) 55%, transparent 100%)'
                    : 'radial-gradient(circle, rgba(255, 250, 245, 0.9) 0%, rgba(255, 206, 198, 0.45) 55%, transparent 100%)',
                } as React.CSSProperties
              }
            />
          ))}
        </div>

        {/* Soft top & bottom cinema gradient scrims for crisp editorial typography contrast */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-28"
          style={{
            background:
              'linear-gradient(180deg, rgba(16, 9, 8, 0.56) 0%, rgba(16, 9, 8, 0) 100%)',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[46%]"
          style={{
            background:
              'linear-gradient(0deg, rgba(16, 9, 8, 0.88) 0%, rgba(16, 9, 8, 0.44) 52%, rgba(16, 9, 8, 0) 100%)',
          }}
        />

        {/* Whisper-quiet top magazine metadata */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 px-5 pt-5 flex items-center justify-between font-mono text-[10px] tracking-[0.22em] uppercase text-[#FFF6EC]/80">
          <span>05 · SWEET ODYSSEY</span>
          <span>15S ONE-TAKE</span>
        </div>

        {/* Pure frameless bottom editorial title & typographic micro-cue */}
        <div className="absolute inset-x-0 bottom-0 z-10 px-5 pb-6 flex flex-col gap-2.5 text-left">
          <h2 className="pointer-events-none font-headline uppercase leading-[0.92] tracking-[-0.03em] text-[clamp(2.15rem,9.8vw,2.95rem)] text-[#FFF8F3]">
            DIVE INTO{' '}
            <span className="italic font-semibold text-[#FFB7B2]">SWEET.</span>
          </h2>

          <div className="flex items-center justify-between gap-3 pt-1 border-t border-[#FFF6EC]/18 font-mono text-[10px] tracking-[0.18em] uppercase text-[#F2DDD4]/82">
            <span className="truncate">
              {isEnded ? 'TAP FOR SOUND ↗' : `${actLabel} · TAP FOR SOUND ↗`}
            </span>
            {isEnded && (
              <button
                type="button"
                onClick={handleReplay}
                className="shrink-0 text-[#FFE2BE] underline underline-offset-4 decoration-[#FFE2BE]/45 cursor-pointer py-0.5"
              >
                REPLAY ↺
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

export const AstronautTabletPortalZone: React.FC<AstronautTabletPortalZoneProps> = ({
  onOpenOdysseyModal,
}) => {
  const [isMobile, setIsMobile] = useState<boolean>(isMobileViewport);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  if (isMobile) {
    return <MobileOdysseyCardSection onOpenOdysseyModal={onOpenOdysseyModal} />;
  }

  return <DesktopOdysseyPortalSection />;
};

const DesktopOdysseyPortalSection: React.FC = () => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const screenSlotRef = useRef<HTMLDivElement | null>(null);
  const slotShadowRef = useRef<HTMLDivElement | null>(null);
  const portalLayerRef = useRef<HTMLDivElement | null>(null);
  const mediaFramingRef = useRef<HTMLDivElement | null>(null);
  const scrubVideoRef = useRef<HTMLVideoElement | null>(null);
  const cinemaVideoRef = useRef<HTMLVideoElement | null>(null);
  const videoParallaxRef = useRef<HTMLDivElement | null>(null);
  const motesLayerRef = useRef<HTMLDivElement | null>(null);
  const scrollCueRef = useRef<HTMLDivElement | null>(null);
  const editorialRef = useRef<HTMLDivElement | null>(null);
  const glyphRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const ribbonWrapRef = useRef<HTMLDivElement | null>(null);
  const ribbonPathRef = useRef<SVGPathElement | null>(null);
  const ribbonHighlightPathRef = useRef<SVGPathElement | null>(null);
  const exitVignetteRef = useRef<HTMLDivElement | null>(null);

  const [isVideoReady, setIsVideoReady] = useState<boolean>(false);
  const [shouldLoadMedia, setShouldLoadMedia] = useState<boolean>(false);
  const [shouldLoadScrub, setShouldLoadScrub] = useState<boolean>(false);
  const [isReducedMotion, setIsReducedMotion] = useState<boolean>(false);

  const restRectRef = useRef<TabletRestRect>(DEFAULT_REST_RECT);
  const durationRef = useRef<number>(ASTRONAUT_DURATION_SEC);
  const maxSafeRateRef = useRef<number>(isWebKitSafari() ? 2.0 : SLOW_CINEMA_CONFIG.maxForwardRate);

  // Coalesced seek refs for the all-I-frame rewind track
  const lastAppliedSeekRef = useRef<number>(-1);
  const pendingSeekRef = useRef<number | null>(null);

  // Slow-play + scroll-down boost + scroll-up rewind + soft finale gate state
  const prevProgressRef = useRef<number>(-1);
  const currentRateRef = useRef<number>(SLOW_CINEMA_CONFIG.baseRate);
  const wheelBoostRef = useRef<number>(0);
  const isRewindingRef = useRef<boolean>(false);
  const lastUpwardScrollMsRef = useRef<number>(0);
  const rewindTimeRef = useRef<number>(0.35);
  const waitingCinemaSyncRef = useRef<boolean>(false);
  const finaleHeldRef = useRef<boolean>(false);
  const finaleHoldMixRef = useRef<number>(0);
  const liveProgressRef = useRef<number>(0);
  const portalActiveRef = useRef<boolean>(false);
  const lastRateAppliedMsRef = useRef<number>(0);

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

  // Lazy-load the primary 1080p stream when user approaches Zone 5 so initial page load stays light
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setShouldLoadMedia(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setShouldLoadMedia(true);
          io.disconnect();
        }
      },
      { rootMargin: '1400px 0px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Measure resting screen slot inside the sticky stage (independent of clipped fullscreen portal layer)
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
      if (stageRef.current) {
        ro.observe(stageRef.current);
      }
    }
    return () => {
      window.removeEventListener('resize', onResize);
      ro?.disconnect();
    };
  }, [measureRestRect]);

  // Coalesced zero-stutter seek handler for the 179-keyframe all-I-frame rewind track
  const requestRewindSeek = useCallback((video: HTMLVideoElement, targetSec: number) => {
    const dur =
      Number.isFinite(video.duration) && video.duration > 0.5
        ? video.duration
        : durationRef.current;
    const clamped = Math.max(0.02, Math.min(dur - 0.04, targetSec));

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
    const scrubVideo = scrubVideoRef.current;
    const cinemaVideo = cinemaVideoRef.current;
    configureInlineMutedVideo(cinemaVideo);
    configureInlineMutedVideo(scrubVideo);

    const handleCinemaReady = () => {
      if (cinemaVideo && Number.isFinite(cinemaVideo.duration) && cinemaVideo.duration > 0.5) {
        durationRef.current = cinemaVideo.duration;
      }
      setIsVideoReady(true);
    };

    const handleScrubReady = () => {
      setIsVideoReady(true);
      if (scrubVideo && pendingSeekRef.current !== null) {
        requestRewindSeek(scrubVideo, pendingSeekRef.current);
      }
    };

    const handleScrubSeeked = () => {
      if (scrubVideo && pendingSeekRef.current !== null) {
        const next = pendingSeekRef.current;
        pendingSeekRef.current = null;
        if (Math.abs(next - scrubVideo.currentTime) > 0.018) {
          requestRewindSeek(scrubVideo, next);
        }
      }
    };

    cinemaVideo?.addEventListener('loadedmetadata', handleCinemaReady);
    cinemaVideo?.addEventListener('loadeddata', handleCinemaReady);
    cinemaVideo?.addEventListener('canplay', handleCinemaReady);
    scrubVideo?.addEventListener('loadedmetadata', handleScrubReady);
    scrubVideo?.addEventListener('loadeddata', handleScrubReady);
    scrubVideo?.addEventListener('seeked', handleScrubSeeked);

    if (cinemaVideo && cinemaVideo.readyState >= 1) {
      handleCinemaReady();
    } else if (scrubVideo && scrubVideo.readyState >= 1) {
      handleScrubReady();
    }

    return () => {
      cinemaVideo?.removeEventListener('loadedmetadata', handleCinemaReady);
      cinemaVideo?.removeEventListener('loadeddata', handleCinemaReady);
      cinemaVideo?.removeEventListener('canplay', handleCinemaReady);
      scrubVideo?.removeEventListener('loadedmetadata', handleScrubReady);
      scrubVideo?.removeEventListener('loadeddata', handleScrubReady);
      scrubVideo?.removeEventListener('seeked', handleScrubSeeked);
    };
  }, [requestRewindSeek, shouldLoadMedia, shouldLoadScrub]);

  // Capture-phase wheel listener: channels downward wheel into cinema fast-forward when nearing Zone 5 exit before finale
  useEffect(() => {
    if (isReducedMotion) return;

    const handleWheel = (e: WheelEvent) => {
      if (!portalActiveRef.current) return;
      const cinemaVideo = cinemaVideoRef.current;
      if (!cinemaVideo || cinemaVideo.readyState < 2) return;

      if (e.deltaY > 0) {
        const impulse = Math.min(maxSafeRateRef.current, (e.deltaY / 110) * 1.45);
        wheelBoostRef.current = Math.min(
          maxSafeRateRef.current,
          Math.max(wheelBoostRef.current, impulse)
        );

        if (
          shouldGateDownwardScroll(
            liveProgressRef.current,
            cinemaVideo.currentTime,
            cinemaVideo.readyState >= 2
          )
        ) {
          e.preventDefault();
          e.stopPropagation();
          wheelBoostRef.current = Math.min(
            maxSafeRateRef.current,
            wheelBoostRef.current + Math.min(1.6, (e.deltaY / 100) * 0.95)
          );
        }
      } else if (e.deltaY < 0) {
        // Lazily arm the all-I-frame rewind video only once the user actually scrolls upward in Zone 5
        setShouldLoadScrub(true);
      }
    };

    const handleGestureUnlock = () => {
      const cinemaVideo = cinemaVideoRef.current;
      if (portalActiveRef.current && cinemaVideo && cinemaVideo.paused && !finaleHeldRef.current && !isRewindingRef.current) {
        configureInlineMutedVideo(cinemaVideo);
        const p = cinemaVideo.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    };

    window.addEventListener('wheel', handleWheel, { passive: false, capture: true });
    window.addEventListener('pointerdown', handleGestureUnlock, { passive: true });
    window.addEventListener('touchstart', handleGestureUnlock, { passive: true });
    return () => {
      window.removeEventListener('wheel', handleWheel, true);
      window.removeEventListener('pointerdown', handleGestureUnlock);
      window.removeEventListener('touchstart', handleGestureUnlock);
    };
  }, [isReducedMotion]);

  // Main 60fps loop: Fullscreen clip-path: inset(...) Portal + Slow Cinema Play / Scroll-Down Boost / Scroll-Up Rewind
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
      const stageEl = stageRef.current;
      if (!secEl || !stageEl) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      const rect = secEl.getBoundingClientRect();
      const stageW = stageEl.clientWidth || window.innerWidth || 1440;
      const stageH = stageEl.clientHeight || window.innerHeight || 900;

      const nearViewport = rect.bottom > -stageH * 0.4 && rect.top < stageH * 1.4;
      const approach = computePortalApproachReveal(rect.top, stageH);
      const progress = computeTabletPortalProgress(rect.top, secEl.offsetHeight, stageH);
      const state = evaluateTabletPortalState(
        progress,
        restRectRef.current,
        stageW,
        stageH,
        durationRef.current
      );

      // Compute seamless spotlight baton pass driven by #zone-footer's actual arrival
      const footerEl = progress > 0.55 ? document.getElementById('zone-footer') : null;
      const footerTop = footerEl ? footerEl.getBoundingClientRect().top : stageH * 2;
      const handoff = computeFinaleHandoffState(footerTop, stageH);

      const cinemaVideo = cinemaVideoRef.current;
      const scrubVideo = scrubVideoRef.current;

      if (prevProgressRef.current < 0) {
        prevProgressRef.current = progress;
      }
      const deltaProgress = progress - prevProgressRef.current;
      prevProgressRef.current = progress;
      const scrollVelPerSec = deltaProgress / dt;

      const portalActive = nearViewport && approach.approach01 > 0.08 && handoff.handoffOpacity > 0.015;
      liveProgressRef.current = progress;
      portalActiveRef.current = portalActive;

      wheelBoostRef.current *= Math.exp(-4.5 * dt);
      if (wheelBoostRef.current < 0.02) {
        wheelBoostRef.current = 0;
      }

      if (portalActive) {
        if (scrollVelPerSec < SLOW_CINEMA_CONFIG.rewindTriggerVel) {
          wheelBoostRef.current = 0;
          finaleHeldRef.current = false;
          if (!isRewindingRef.current) {
            isRewindingRef.current = true;
            waitingCinemaSyncRef.current = false;
            const anchorSec =
              cinemaVideo && cinemaVideo.readyState >= 1
                ? cinemaVideo.currentTime
                : rewindTimeRef.current;
            rewindTimeRef.current = anchorSec;
            if (scrubVideo) {
              requestRewindSeek(scrubVideo, anchorSec);
            }
          }
          lastUpwardScrollMsRef.current = now;
        }

        if (isRewindingRef.current) {
          if (deltaProgress < 0) {
            rewindTimeRef.current = Math.max(
              0.04,
              rewindTimeRef.current + deltaProgress * SLOW_CINEMA_CONFIG.rewindTimeGain
            );
          }

          if (cinemaVideo && !cinemaVideo.paused) {
            cinemaVideo.pause();
          }
          if (scrubVideo && scrubVideo.readyState >= 1) {
            if (!scrubVideo.paused) scrubVideo.pause();
            requestRewindSeek(scrubVideo, rewindTimeRef.current);
            if (cinemaVideo && scrubVideo.readyState >= 2) {
              cinemaVideo.style.opacity = '0';
            }
          } else if (cinemaVideo && cinemaVideo.readyState >= 1) {
            // Fallback rewind directly on primary +faststart video while scrub track finishes warming up
            requestRewindSeek(cinemaVideo, rewindTimeRef.current);
          }

          const shouldReleaseRewind =
            deltaProgress > 0.0004 ||
            now - lastUpwardScrollMsRef.current > SLOW_CINEMA_CONFIG.rewindReleaseMs;
          if (shouldReleaseRewind) {
            isRewindingRef.current = false;
            waitingCinemaSyncRef.current = true;
            currentRateRef.current = SLOW_CINEMA_CONFIG.baseRate;
            if (cinemaVideo && cinemaVideo.readyState >= 1) {
              try {
                cinemaVideo.currentTime = rewindTimeRef.current;
              } catch {
                // Ignore transient seek errors
              }
              try {
                cinemaVideo.playbackRate = SLOW_CINEMA_CONFIG.baseRate;
              } catch {
                // Ignore
              }
              const p = cinemaVideo.play();
              if (p && typeof p.catch === 'function') p.catch(() => {});
            }
          }
        } else if (cinemaVideo) {
          const lagSec =
            cinemaVideo.readyState >= 1
              ? Math.max(0, state.videoTimeSec - cinemaVideo.currentTime)
              : 0;
          const rawTargetRate = computeTargetForwardPlaybackRate(
            scrollVelPerSec,
            wheelBoostRef.current,
            lagSec
          );
          const clampedTargetRate = Math.min(maxSafeRateRef.current, rawTargetRate);
          currentRateRef.current = stepCinemaPlaybackRate(
            currentRateRef.current,
            clampedTargetRate,
            dt
          );

          if (cinemaVideo.readyState >= 1) {
            if (
              progress >= 0.94 &&
              cinemaVideo.currentTime < SLOW_CINEMA_CONFIG.gateReleaseTimeSec
            ) {
              try {
                cinemaVideo.currentTime = FINALE_WAVE_CONFIG.loopStartSec;
              } catch {
                // Ignore transient seek errors
              }
            }

            const holdEndSec = Math.min(
              FINALE_WAVE_CONFIG.loopEndSec,
              (Number.isFinite(cinemaVideo.duration) && cinemaVideo.duration > 1
                ? cinemaVideo.duration
                : durationRef.current) - 0.06
            );

            if (cinemaVideo.currentTime >= holdEndSec || cinemaVideo.ended) {
              finaleHeldRef.current = true;
              if (!cinemaVideo.paused) {
                cinemaVideo.pause();
              }
            } else {
              finaleHeldRef.current = false;
              // Throttle playbackRate mutations (~15Hz) so WebKit/Chromium decoders stay silky smooth
              if (
                now - lastRateAppliedMsRef.current > 65 &&
                Math.abs(cinemaVideo.playbackRate - currentRateRef.current) > 0.03
              ) {
                lastRateAppliedMsRef.current = now;
                try {
                  cinemaVideo.playbackRate = currentRateRef.current;
                } catch {
                  // Ignore unsupported rate clamps
                }
              }

              if (cinemaVideo.paused) {
                configureInlineMutedVideo(cinemaVideo);
                const playPromise = cinemaVideo.play();
                if (playPromise && typeof playPromise.catch === 'function') {
                  playPromise.catch(() => {});
                }
              }
            }

            const cinemaVisible =
              cinemaVideo.readyState >= 2 &&
              (!waitingCinemaSyncRef.current || !cinemaVideo.seeking);
            if (cinemaVisible) {
              waitingCinemaSyncRef.current = false;
              cinemaVideo.style.opacity = '1';
              rewindTimeRef.current = cinemaVideo.currentTime;
            }
          }
        }
      } else {
        isRewindingRef.current = false;
        waitingCinemaSyncRef.current = false;
        finaleHeldRef.current = false;
        wheelBoostRef.current = 0;
        currentRateRef.current = SLOW_CINEMA_CONFIG.baseRate;
        if (cinemaVideo && !cinemaVideo.paused) {
          cinemaVideo.pause();
        }
        if (scrubVideo && !scrubVideo.paused) {
          scrubVideo.pause();
        }
      }

      const wantHoldMix = portalActive && finaleHeldRef.current && !isRewindingRef.current ? 1 : 0;
      finaleHoldMixRef.current +=
        (wantHoldMix - finaleHoldMixRef.current) * (1 - Math.exp(-(wantHoldMix ? 3.2 : 10.0) * dt));
      if (Math.abs(finaleHoldMixRef.current - wantHoldMix) < 0.003) {
        finaleHoldMixRef.current = wantHoldMix;
      }

      const effectiveTimeSec = isRewindingRef.current
        ? rewindTimeRef.current
        : cinemaVideo && cinemaVideo.readyState >= 1
          ? cinemaVideo.currentTime
          : rewindTimeRef.current;

      const isGated = Boolean(
        portalActive &&
          cinemaVideo &&
          shouldGateDownwardScroll(progress, effectiveTimeSec, cinemaVideo.readyState >= 2)
      );
      secEl.dataset.cinemaGated = isGated ? 'true' : 'false';
      secEl.dataset.finaleHeld = finaleHeldRef.current ? 'true' : 'false';

      const videoDark01 = smoothstep(11.35, 11.95, effectiveTimeSec) * state.zoomT;
      const effectiveDark01 = Math.max(state.nocturnalDarkness01, videoDark01);

      secEl.dataset.portalProgress = progress.toFixed(3);
      secEl.dataset.odysseyDark = effectiveDark01.toFixed(3);
      secEl.dataset.zoomT = state.zoomT.toFixed(3);
      secEl.dataset.playbackMode = isRewindingRef.current ? 'rewind' : 'forward';
      secEl.dataset.playbackRate = currentRateRef.current.toFixed(2);
      secEl.dataset.videoTime = effectiveTimeSec.toFixed(2);

      const actState = getAstronautActAtTime(effectiveTimeSec, durationRef.current);
      secEl.dataset.actId = actState.act.id;

      if (nearViewport) {
        const tSec = now * 0.001;

        const combinedOpacity = state.videoOpacity * approach.frameOpacity * handoff.handoffOpacity;
        if (portalLayerRef.current) {
          if (state.zoomT >= 0.998 && approach.approach01 >= 0.999) {
            portalLayerRef.current.style.clipPath = 'none';
          } else {
            portalLayerRef.current.style.clipPath = `inset(${state.clipInsetTopPx}px ${state.clipInsetRightPx}px ${state.clipInsetBottomPx}px ${state.clipInsetLeftPx}px round ${state.clipRadiusPx}px)`;
          }
          portalLayerRef.current.style.opacity = combinedOpacity.toFixed(4);
          portalLayerRef.current.style.backgroundColor =
            effectiveDark01 > 0.35 ? '#070505' : '#F3DFD0';
          portalLayerRef.current.style.transform =
            approach.approach01 < 0.999
              ? `translate3d(0px, ${approach.frameTranslateYPx}px, 0px)`
              : 'none';

          if (handoff.bottomFeather01 > 0.005) {
            const solidStopPct = (96 - handoff.bottomFeather01 * 38).toFixed(1);
            const maskVal = `linear-gradient(to bottom, #000 0%, #000 ${solidStopPct}%, transparent 100%)`;
            portalLayerRef.current.style.maskImage = maskVal;
            portalLayerRef.current.style.webkitMaskImage = maskVal;
          } else {
            portalLayerRef.current.style.maskImage = 'none';
            portalLayerRef.current.style.webkitMaskImage = 'none';
          }
        }

        if (slotShadowRef.current) {
          const shadowAlpha = state.bezelOpacity * approach.approach01;
          slotShadowRef.current.style.opacity = shadowAlpha.toFixed(4);
          slotShadowRef.current.style.transform =
            approach.approach01 < 0.999
              ? `translate3d(0px, ${approach.frameTranslateYPx}px, 0px)`
              : 'none';
        }

        if (mediaFramingRef.current) {
          const safeScale = Math.max(state.innerScale, state.zoomT > 0.9 ? 1.016 : state.innerScale);
          mediaFramingRef.current.style.transform = `translate3d(${state.innerTranslateXPx}px, ${state.innerTranslateYPx}px, 0px) scale(${safeScale.toFixed(4)})`;
        }

        if (exitVignetteRef.current) {
          const vig = Math.max(state.exitVignetteOpacity, handoff.handoffVignette);
          exitVignetteRef.current.style.opacity = vig.toFixed(4);
        }

        if (motesLayerRef.current) {
          const moteAlpha =
            state.zoomT * (0.56 + 0.34 * finaleHoldMixRef.current) * handoff.handoffOpacity;
          motesLayerRef.current.style.opacity = moteAlpha.toFixed(4);
        }

        if (scrollCueRef.current) {
          const cueAlpha =
            finaleHoldMixRef.current * (1 - handoff.bottomFeather01) * handoff.handoffOpacity;
          scrollCueRef.current.style.opacity = cueAlpha.toFixed(4);
          const cueBob = Math.sin(tSec * 2.2) * 3.5;
          scrollCueRef.current.style.transform = `translate3d(-50%, ${cueBob.toFixed(2)}px, 0px)`;
        }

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

        const pTarget = pointerTargetRef.current;
        const pSmooth = pointerSmoothRef.current;
        const pAlpha = 1 - Math.exp(-7.5 * dt);
        pSmooth.x01 += (pTarget.x01 - pSmooth.x01) * pAlpha;
        pSmooth.y01 += (pTarget.y01 - pSmooth.y01) * pAlpha;
        const wantHover = pTarget.inside && state.zoomT > 0.6 && handoff.bottomFeather01 < 0.2 ? 1 : 0;
        pSmooth.hover += (wantHover - pSmooth.hover) * pAlpha;

        if (videoParallaxRef.current) {
          const tilt = computeLusionCinemaTilt(
            pSmooth.x01,
            pSmooth.y01,
            pSmooth.hover,
            actState.act.povDepthBoost
          );
          const holdW = finaleHoldMixRef.current * (1 - handoff.bottomFeather01 * 0.6);
          const holdFloatX = Math.sin(tSec * 0.85) * 4.5 * holdW;
          const holdFloatY = Math.cos(tSec * 1.15) * 4.0 * holdW;
          const holdScale = 1 + (0.012 + 0.008 * Math.sin(tSec * 1.0)) * holdW;
          const totalX = tilt.mediaShiftXPx + holdFloatX;
          const totalY = tilt.mediaShiftYPx + holdFloatY;
          const totalScale = tilt.mediaScale * holdScale;
          videoParallaxRef.current.style.transform = `translate3d(${totalX.toFixed(2)}px, ${totalY.toFixed(2)}px, 0) scale(${totalScale.toFixed(4)})`;
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [isReducedMotion, requestRewindSeek]);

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
      data-portal-mode="desktop-portal"
      data-portal-progress="0.000"
      data-odyssey-dark="0.000"
      data-zoom-t="0.000"
      data-playback-mode="forward"
      data-playback-rate="0.65"
      data-video-time="0.35"
      data-act-id="approach"
      aria-label="沉浸式全屏剪裁传送门入镜与 15 秒焦糖布丁小猫甜点多世界穿越"
      className="relative z-[18] w-full min-h-[430vh] motion-reduce:min-h-screen"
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

        {/* Clean Asymmetric Split: Left Portal Slot Anchor + Right Gravity-Dispersed Sculptural Words */}
        <div className="relative z-10 w-full max-w-[1380px] mx-auto px-6 sm:px-10 md:px-14 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          <div className="relative z-10 lg:col-span-7 flex items-center justify-center">
            <div
              ref={screenSlotRef}
              className="relative w-full max-w-[740px] aspect-video"
            >
              <div
                ref={slotShadowRef}
                aria-hidden="true"
                className="w-full h-full rounded-[24px] pointer-events-none will-change-[opacity,transform]"
                style={{
                  boxShadow: '0 30px 68px -18px rgba(74, 52, 46, 0.26)',
                }}
              />
              {isReducedMotion && (
                <div className="absolute inset-0 rounded-[24px] overflow-hidden bg-[#F3DFD0]">
                  <video
                    src={ASTRONAUT_VIDEO_SRC}
                    poster={ASTRONAUT_POSTER_SRC}
                    preload="metadata"
                    playsInline
                    muted
                    controls
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
            </div>
          </div>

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

        {/* Full-Bleed Portal Layer clipped via synchronized four-edge clip-path: inset(...) + zero-seam bottom feather */}
        {!isReducedMotion && (
          <div
            ref={portalLayerRef}
            data-testid="odyssey-tablet-frame"
            className="absolute inset-0 z-20 overflow-hidden bg-[#F3DFD0] pointer-events-none will-change-[clip-path,opacity,transform]"
            style={{
              clipPath: `inset(${DEFAULT_REST_RECT.top}px ${DEFAULT_REST_RECT.left}px ${DEFAULT_REST_RECT.top}px ${DEFAULT_REST_RECT.left}px round 24px)`,
            }}
          >
            <div
              ref={mediaFramingRef}
              className="relative w-full h-full will-change-transform origin-center"
            >
              <div
                ref={videoParallaxRef}
                className="relative w-full h-full will-change-transform origin-center"
              >
                <img
                  src={ASTRONAUT_POSTER_SRC}
                  alt="焦糖布丁小猫站在巨型草莓马卡龙上跃入奶油云环的甜点多世界穿越"
                  className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
                    isVideoReady ? 'opacity-0' : 'opacity-100'
                  }`}
                />
                {/* Lazily loaded all-I-frame rewind track: only fetched once user scrolls upward inside Zone 5 */}
                <video
                  ref={scrubVideoRef}
                  data-testid="odyssey-scrub-video"
                  src={shouldLoadScrub ? ASTRONAUT_SCRUB_VIDEO_SRC : undefined}
                  poster={ASTRONAUT_POSTER_SRC}
                  preload={shouldLoadScrub ? 'auto' : 'none'}
                  playsInline
                  muted
                  className="absolute inset-0 w-full h-full object-cover"
                />
                {/* Primary top layer: +faststart native 1080p film for silky 0.65x slow-play & scroll-down speed boost */}
                <video
                  ref={cinemaVideoRef}
                  data-testid="odyssey-cinema-video"
                  src={shouldLoadMedia ? ASTRONAUT_VIDEO_SRC : undefined}
                  poster={ASTRONAUT_POSTER_SRC}
                  autoPlay
                  preload={shouldLoadMedia ? 'auto' : 'metadata'}
                  playsInline
                  muted
                  className="absolute inset-0 w-full h-full object-cover transition-opacity duration-150"
                  style={{ opacity: 1 }}
                />
              </div>
            </div>

            {/* Subtle Floating Gold-Leaf & Warm Cream Atmospheric Motes */}
            <div
              ref={motesLayerRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 overflow-hidden"
              style={{ opacity: 0 }}
            >
              {ODYSSEY_MOTES.map((mote, idx) => (
                <span
                  key={`odyssey-mote-${idx}`}
                  className="odyssey-mote"
                  style={
                    {
                      left: `${mote.leftPct}%`,
                      top: `${mote.topPct}%`,
                      width: `${mote.sizePx}px`,
                      height: `${mote.sizePx}px`,
                      '--mote-dx': `${mote.dxPx}px`,
                      '--mote-dur': `${mote.durSec}s`,
                      '--mote-delay': `${mote.delaySec}s`,
                      '--mote-peak': `${mote.peakOpacity}`,
                      background: mote.warmGold
                        ? 'radial-gradient(circle, rgba(255, 244, 214, 0.96) 0%, rgba(246, 202, 134, 0.55) 55%, transparent 100%)'
                        : 'radial-gradient(circle, rgba(255, 250, 245, 0.92) 0%, rgba(255, 206, 198, 0.48) 55%, transparent 100%)',
                      boxShadow: mote.warmGold
                        ? '0 0 10px rgba(255, 218, 152, 0.55)'
                        : '0 0 8px rgba(255, 228, 222, 0.4)',
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>

            {/* Minimal champagne-gold scroll prompt gently fading in once kitten settles into its final wave */}
            <div
              ref={scrollCueRef}
              aria-hidden="true"
              className="pointer-events-none absolute bottom-8 left-1/2 z-30 flex items-center gap-2 font-mono text-[11px] tracking-[0.26em] uppercase text-[#FFE6C4]/75 select-none"
              style={{ opacity: 0, transform: 'translate3d(-50%, 0px, 0px)' }}
            >
              <span>SCROLL</span>
              <span className="text-[#FF9AA6]">↓</span>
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
        )}
      </div>
    </section>
  );
};
