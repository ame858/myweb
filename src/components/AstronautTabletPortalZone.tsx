import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ASTRONAUT_DURATION_SEC,
  ASTRONAUT_POSTER_SRC,
  ASTRONAUT_REVERSE_VIDEO_SRC,
  ASTRONAUT_SILENT_VIDEO_SRC,
  ASTRONAUT_VIDEO_SRC,
  computeLusionCinemaTilt,
  getAstronautActAtTime,
  preloadKittenReverseVideoBlob,
  preloadKittenVideoBlob,
} from '../utils/astronautOdyssey';
import { getPreloadedBlobUrl } from '../utils/mediaPreloader';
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
  mediaReady?: boolean;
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

const isWebKitOrTouch = (): boolean => {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  const safari = /Safari/i.test(ua) && !/Chrome|Chromium|Edg|OPR/i.test(ua);
  const mobile = /Mobi|Android|iPhone|iPad|iPod|MicroMessenger/i.test(ua);
  return safari || mobile;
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

export const AstronautTabletPortalZone: React.FC<AstronautTabletPortalZoneProps> = ({
  mediaReady = false,
}) => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const screenSlotRef = useRef<HTMLDivElement | null>(null);
  const slotShadowRef = useRef<HTMLDivElement | null>(null);
  const portalLayerRef = useRef<HTMLDivElement | null>(null);
  const mediaFramingRef = useRef<HTMLDivElement | null>(null);
  const reverseVideoRef = useRef<HTMLVideoElement | null>(null);
  const cinemaVideoRef = useRef<HTMLVideoElement | null>(null);
  const videoParallaxRef = useRef<HTMLDivElement | null>(null);
  const motesLayerRef = useRef<HTMLDivElement | null>(null);
  const scrollCueRef = useRef<HTMLDivElement | null>(null);
  const gateBarWrapRef = useRef<HTMLDivElement | null>(null);
  const gateBarFillRef = useRef<HTMLDivElement | null>(null);
  const editorialRef = useRef<HTMLDivElement | null>(null);
  const tabletMetaTopRef = useRef<HTMLDivElement | null>(null);
  const tabletMetaBottomRef = useRef<HTMLDivElement | null>(null);
  const glyphRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const ribbonWrapRef = useRef<HTMLDivElement | null>(null);
  const ribbonPathRef = useRef<SVGPathElement | null>(null);
  const ribbonHighlightPathRef = useRef<SVGPathElement | null>(null);
  const exitVignetteRef = useRef<HTMLDivElement | null>(null);

  const [isMobile, setIsMobile] = useState<boolean>(isMobileViewport);
  const [isVideoReady, setIsVideoReady] = useState<boolean>(false);
  const [cinemaBlobSrc, setCinemaBlobSrc] = useState<string | null>(null);
  const [reverseBlobSrc, setReverseBlobSrc] = useState<string | null>(null);
  const [isReducedMotion, setIsReducedMotion] = useState<boolean>(false);

  const isMobileRef = useRef<boolean>(isMobile);
  isMobileRef.current = isMobile;

  const restRectRef = useRef<TabletRestRect>(DEFAULT_REST_RECT);
  const durationRef = useRef<number>(ASTRONAUT_DURATION_SEC);
  const maxSafeRateRef = useRef<number>(
    isMobileViewport() || isWebKitOrTouch() ? 2.4 : SLOW_CINEMA_CONFIG.maxForwardRate
  );

  // Coalesced seek refs for rewind
  const lastAppliedSeekRef = useRef<number>(-1);
  const pendingSeekRef = useRef<number | null>(null);

  // Play-call guards: NEVER hammer video.play() 60 times/sec while seeking/buffering!
  const playPendingRef = useRef<boolean>(false);
  const lastPlayAttemptMsRef = useRef<number>(0);
  const revPlayPendingRef = useRef<boolean>(false);
  const lastRevPlayAttemptMsRef = useRef<number>(0);

  // Direction-flip hysteresis & explicit wheel intent (prevents Lenis residual inertia ping-pong thrashing!)
  const lastDirectionFlipMsRef = useRef<number>(0);
  const lastWheelDirRef = useRef<-1 | 0 | 1>(0);
  const lastWheelMsRef = useRef<number>(0);

  // Slow-play + scroll-down boost + scroll-up rewind + soft finale gate state
  const prevProgressRef = useRef<number>(-1);
  const currentRateRef = useRef<number>(SLOW_CINEMA_CONFIG.baseRate);
  const wheelBoostRef = useRef<number>(0);
  const reverseBoostRef = useRef<number>(0);
  const reverseRateRef = useRef<number>(1.0);
  const isRewindingRef = useRef<boolean>(false);
  const usingNativeReverseRef = useRef<boolean>(false);
  const waitingReverseSyncRef = useRef<boolean>(false);
  const reverseUnlockedRef = useRef<boolean>(false);
  const lastRevRateAppliedMsRef = useRef<number>(0);
  const lastUpwardScrollMsRef = useRef<number>(0);
  const rewindTimeRef = useRef<number>(0.35);
  const rewindTargetTimeRef = useRef<number>(0.35);
  const waitingCinemaSyncRef = useRef<boolean>(false);
  const finaleHeldRef = useRef<boolean>(false);
  const finaleHoldMixRef = useRef<number>(0);
  const liveProgressRef = useRef<number>(0);
  const rawProgressRef = useRef<number>(0);
  const portalActiveRef = useRef<boolean>(false);
  const hasEnteredPortalRef = useRef<boolean>(false);
  const enteredFromBelowRef = useRef<boolean>(false);
  const touchStartYRef = useRef<number | null>(null);
  const prevTouchYRef = useRef<number | null>(null);
  const touchRewindDeltaSecRef = useRef<number>(0);
  const dragZoomSmoothRef = useRef<number>(0);
  const lastRateAppliedMsRef = useRef<number>(0);
  const lastProgressedTimeRef = useRef<number>(-1);
  const lastProgressedMsRef = useRef<number>(0);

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
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => {
      setIsMobile(mq.matches);
      maxSafeRateRef.current =
        mq.matches || isWebKitOrTouch() ? 2.4 : SLOW_CINEMA_CONFIG.maxForwardRate;
    };
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setIsReducedMotion(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // Safe, debounced play helper — prevents AbortError/decoder thrashing on slow mobile networks
  const requestCinemaPlay = useCallback((video: HTMLVideoElement, forceNow: boolean = false) => {
    if (!video || !video.paused || video.ended || finaleHeldRef.current || isRewindingRef.current) {
      return;
    }
    const now = performance.now();
    if (!forceNow && (playPendingRef.current || now - lastPlayAttemptMsRef.current < 650)) {
      return;
    }
    playPendingRef.current = true;
    lastPlayAttemptMsRef.current = now;
    try {
      const p = video.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          playPendingRef.current = false;
        }).catch(() => {
          playPendingRef.current = false;
        });
      } else {
        playPendingRef.current = false;
      }
    } catch {
      playPendingRef.current = false;
    }
  }, []);

  const requestReversePlay = useCallback((video: HTMLVideoElement, forceNow: boolean = false) => {
    if (!video || !video.paused || video.ended || !isRewindingRef.current) {
      return;
    }
    const now = performance.now();
    if (!forceNow && (revPlayPendingRef.current || now - lastRevPlayAttemptMsRef.current < 260)) {
      return;
    }
    revPlayPendingRef.current = true;
    lastRevPlayAttemptMsRef.current = now;
    try {
      const p = video.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          revPlayPendingRef.current = false;
        }).catch(() => {
          revPlayPendingRef.current = false;
          usingNativeReverseRef.current = false;
        });
      } else {
        revPlayPendingRef.current = false;
      }
    } catch {
      revPlayPendingRef.current = false;
    }
  }, []);

  // Measure resting screen slot inside the sticky stage (4:5 poster on mobile, 16:9 left slot on desktop)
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
  }, [measureRestRect, isMobile]);

  // Coalesced zero-stutter seek handler for rewind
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

  // Background in-memory Blob preloader: starts fetching the 1080p kitten film once user approaches Zone 4/5
  // so Zone 5 plays 100% from local RAM (zero Range requests, zero HTTP/1.1 6-socket starvation, zero stalls!)
  useEffect(() => {
    const secEl = sectionRef.current;
    if (!secEl) return;

    let cancelled = false;
    let started = false;
    let fallbackTimer: number | null = null;

    const beginPreload = () => {
      if (started) return;
      started = true;

      // Instant 0ms hit from AtelierPreloader shared RAM cache (zero duplicate network download!)
      const preloadedFwd =
        getPreloadedBlobUrl(ASTRONAUT_SILENT_VIDEO_SRC) ?? getPreloadedBlobUrl(ASTRONAUT_VIDEO_SRC);
      const preloadedRev = getPreloadedBlobUrl(ASTRONAUT_REVERSE_VIDEO_SRC);
      if (preloadedFwd) {
        if (fallbackTimer !== null) {
          window.clearTimeout(fallbackTimer);
          fallbackTimer = null;
        }
        setCinemaBlobSrc(preloadedFwd);
        if (preloadedRev) {
          setReverseBlobSrc(preloadedRev);
        } else {
          preloadKittenReverseVideoBlob().then((revUrl) => {
            if (!cancelled && revUrl) setReverseBlobSrc(revUrl);
          });
        }
        return;
      }

      preloadKittenVideoBlob().then((blobUrl) => {
        if (cancelled) return;
        if (fallbackTimer !== null) {
          window.clearTimeout(fallbackTimer);
          fallbackTimer = null;
        }
        setCinemaBlobSrc(blobUrl ?? ASTRONAUT_VIDEO_SRC);
        // After forward stream finishes into RAM, silently preload the 1080p 60fps time-reversed twin for zero-seek rewind
        preloadKittenReverseVideoBlob().then((revUrl) => {
          if (!cancelled && revUrl) {
            setReverseBlobSrc(revUrl);
          }
        });
      });
    };

    if (mediaReady || typeof IntersectionObserver === 'undefined') {
      beginPreload();
      return () => {
        cancelled = true;
      };
    }

    // Start background RAM fetch ~1800px ahead (mid Zone 4) while offscreen Zone 4 videos release their sockets
    const preloadIo = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          beginPreload();
          preloadIo.disconnect();
        }
      },
      { rootMargin: '1800px 0px', threshold: 0 }
    );
    preloadIo.observe(secEl);

    // Safety fallback: if user jumps directly into Zone 5 before Blob finishes, fall back to streaming after 5s
    const nearIo = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          beginPreload();
          if (fallbackTimer === null) {
            fallbackTimer = window.setTimeout(() => {
              if (!cancelled) {
                setCinemaBlobSrc((prev) => prev ?? ASTRONAUT_VIDEO_SRC);
              }
            }, 5000);
          }
          nearIo.disconnect();
        }
      },
      { rootMargin: '300px 0px', threshold: 0 }
    );
    nearIo.observe(secEl);

    return () => {
      cancelled = true;
      preloadIo.disconnect();
      nearIo.disconnect();
      if (fallbackTimer !== null) {
        window.clearTimeout(fallbackTimer);
      }
    };
  }, [mediaReady]);

  // Configure video DOM attributes ONCE on mount/src change (never inside 60fps rAF!) + attach readiness, coalesced seek, & stall recovery listeners
  useEffect(() => {
    const cinemaVideo = cinemaVideoRef.current;
    const reverseVideo = reverseVideoRef.current;
    configureInlineMutedVideo(cinemaVideo);
    configureInlineMutedVideo(reverseVideo);

    const handleCinemaReady = () => {
      if (cinemaVideo && Number.isFinite(cinemaVideo.duration) && cinemaVideo.duration > 0.5) {
        durationRef.current = cinemaVideo.duration;
      }
      setIsVideoReady(true);
      if (cinemaVideo && pendingSeekRef.current !== null && isRewindingRef.current && !usingNativeReverseRef.current) {
        requestRewindSeek(cinemaVideo, pendingSeekRef.current);
      } else if (cinemaVideo && portalActiveRef.current && !isRewindingRef.current) {
        requestCinemaPlay(cinemaVideo, true);
      }
    };

    const handleCinemaStalled = () => {
      if (cinemaVideo && portalActiveRef.current && !finaleHeldRef.current && !isRewindingRef.current) {
        requestCinemaPlay(cinemaVideo, true);
      }
    };

    const handleCinemaSeeked = () => {
      if (cinemaVideo && pendingSeekRef.current !== null && isRewindingRef.current && !usingNativeReverseRef.current) {
        const next = pendingSeekRef.current;
        pendingSeekRef.current = null;
        if (Math.abs(next - cinemaVideo.currentTime) > 0.018) {
          requestRewindSeek(cinemaVideo, next);
        }
      }
    };

    cinemaVideo?.addEventListener('loadedmetadata', handleCinemaReady);
    cinemaVideo?.addEventListener('loadeddata', handleCinemaReady);
    cinemaVideo?.addEventListener('canplay', handleCinemaReady);
    cinemaVideo?.addEventListener('canplaythrough', handleCinemaReady);
    cinemaVideo?.addEventListener('stalled', handleCinemaStalled);
    cinemaVideo?.addEventListener('waiting', handleCinemaStalled);
    cinemaVideo?.addEventListener('seeked', handleCinemaSeeked);

    if (cinemaVideo && cinemaVideo.readyState >= 1) {
      handleCinemaReady();
    }

    return () => {
      cinemaVideo?.removeEventListener('loadedmetadata', handleCinemaReady);
      cinemaVideo?.removeEventListener('loadeddata', handleCinemaReady);
      cinemaVideo?.removeEventListener('canplay', handleCinemaReady);
      cinemaVideo?.removeEventListener('canplaythrough', handleCinemaReady);
      cinemaVideo?.removeEventListener('stalled', handleCinemaStalled);
      cinemaVideo?.removeEventListener('waiting', handleCinemaStalled);
      cinemaVideo?.removeEventListener('seeked', handleCinemaSeeked);
    };
  }, [cinemaBlobSrc, reverseBlobSrc, requestCinemaPlay, requestRewindSeek]);

  // Capture-phase wheel + mobile touch finale gate (holds downward exit until kitten finishes waving at 14.15s)
  // + global gesture unlock for iOS Safari / WeChat
  useEffect(() => {
    if (isReducedMotion) return;

    const FINALE_GATE_RELEASE_SEC = 14.15;

    const isGateBlocking = (video: HTMLVideoElement | null): boolean => {
      if ((!portalActiveRef.current && !hasEnteredPortalRef.current) || enteredFromBelowRef.current) {
        return false;
      }
      if (!video || video.readyState < 2 || video.error) return false;
      if (finaleHeldRef.current || video.ended) return false;
      return rawProgressRef.current >= 0.72 && video.currentTime < FINALE_GATE_RELEASE_SEC;
    };

    const unlockReverseVideo = () => {
      const rv = reverseVideoRef.current;
      if (!rv || reverseUnlockedRef.current || rv.readyState < 1) return;
      reverseUnlockedRef.current = true;
      try {
        const p = rv.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            if (!isRewindingRef.current && !rv.paused) rv.pause();
          }).catch(() => {
            reverseUnlockedRef.current = false;
          });
        } else if (!isRewindingRef.current && !rv.paused) {
          rv.pause();
        }
      } catch {
        reverseUnlockedRef.current = false;
      }
    };

    const handleWheel = (e: WheelEvent) => {
      if (!portalActiveRef.current) return;
      const cinemaVideo = cinemaVideoRef.current;
      const reverseVideo = reverseVideoRef.current;
      if (!cinemaVideo || cinemaVideo.readyState < 2) return;

      if (e.deltaY > 0) {
        lastWheelDirRef.current = 1;
        lastWheelMsRef.current = performance.now();
        reverseBoostRef.current = 0;
        const impulse = Math.min(maxSafeRateRef.current, (e.deltaY / 110) * 1.45);
        wheelBoostRef.current = Math.min(
          maxSafeRateRef.current,
          Math.max(wheelBoostRef.current, impulse)
        );

        if (isGateBlocking(cinemaVideo)) {
          e.preventDefault();
          e.stopPropagation();
          wheelBoostRef.current = Math.min(
            maxSafeRateRef.current,
            wheelBoostRef.current + Math.min(1.8, (e.deltaY / 100) * 1.05)
          );
        }
      } else if (e.deltaY < 0) {
        lastWheelDirRef.current = -1;
        lastWheelMsRef.current = performance.now();
        wheelBoostRef.current = 0;
        const revImpulse = Math.min(2.6, 0.7 + (Math.abs(e.deltaY) / 110) * 0.95);
        reverseBoostRef.current = Math.min(2.6, Math.max(reverseBoostRef.current, revImpulse));
        lastUpwardScrollMsRef.current = performance.now();
      }
    };

    const handleTouchStart = (e: TouchEvent) => {
      const y = e.touches[0]?.clientY ?? null;
      touchStartYRef.current = y;
      prevTouchYRef.current = y;
      const cinemaVideo = cinemaVideoRef.current;
      const reverseVideo = reverseVideoRef.current;
      if (cinemaVideo && portalActiveRef.current) {
        requestCinemaPlay(cinemaVideo, true);
        unlockReverseVideo();
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      const startY = touchStartYRef.current;
      const curY = e.touches[0]?.clientY;
      if (startY === null || typeof curY !== 'number') return;
      const prevY = prevTouchYRef.current ?? curY;
      const stepDy = prevY - curY; // > 0: dragging finger UP (push kitten forward); < 0: dragging DOWN (rewind)
      prevTouchYRef.current = curY;

      const totalDy = startY - curY;
      const cinemaVideo = cinemaVideoRef.current;
      const reverseVideo = reverseVideoRef.current;
      const gated = totalDy > 2 && isGateBlocking(cinemaVideo);

      if (portalActiveRef.current && cinemaVideo && cinemaVideo.readyState >= 2) {
        if (stepDy > 1.2) {
          // Plush, controlled thumb push: gentle drag -> ~1.3-1.7x, brisk drag -> up to 2.4x (never rushes past in 2 swipes)
          const maxMob = maxSafeRateRef.current;
          const instantPush = Math.min(maxMob, 0.72 + stepDy * 0.08);
          wheelBoostRef.current = Math.min(
            maxMob,
            Math.max(wheelBoostRef.current + stepDy * 0.03, instantPush)
          );
          reverseBoostRef.current = 0;
          touchRewindDeltaSecRef.current = 0;
        } else if (stepDy < -2.2 && rawProgressRef.current > 0.1) {
          // Pulling finger downward drives silky 60fps native reverse playback (or damped seek fallback)
          wheelBoostRef.current = 0;
          finaleHeldRef.current = false;
          const revPush = Math.min(2.4, 0.75 + Math.abs(stepDy) * 0.075);
          reverseBoostRef.current = Math.min(
            2.4,
            Math.max(reverseBoostRef.current + Math.abs(stepDy) * 0.025, revPush)
          );
          touchRewindDeltaSecRef.current += stepDy * 0.0055;
          lastUpwardScrollMsRef.current = performance.now();
        }
      }

      if (gated) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    const handleTouchEnd = () => {
      touchStartYRef.current = null;
      prevTouchYRef.current = null;
    };

    const handlePointerUnlock = () => {
      const cinemaVideo = cinemaVideoRef.current;
      const reverseVideo = reverseVideoRef.current;
      if (cinemaVideo && portalActiveRef.current) {
        requestCinemaPlay(cinemaVideo, true);
        unlockReverseVideo();
      }
    };

    window.addEventListener('wheel', handleWheel, { passive: false, capture: true });
    window.addEventListener('touchstart', handleTouchStart, { passive: true, capture: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: false, capture: true });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('touchcancel', handleTouchEnd, { passive: true });
    window.addEventListener('pointerdown', handlePointerUnlock, { passive: true });
    return () => {
      window.removeEventListener('wheel', handleWheel, true);
      window.removeEventListener('touchstart', handleTouchStart, true);
      window.removeEventListener('touchmove', handleTouchMove, true);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('touchcancel', handleTouchEnd);
      window.removeEventListener('pointerdown', handlePointerUnlock);
    };
  }, [isReducedMotion, requestCinemaPlay]);

  // Main 60fps loop: Unified Lusion clip-path: inset(...) Portal on BOTH Mobile (5A Poster -> Fullscreen) & Desktop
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
      const rawProgress = computeTabletPortalProgress(rect.top, secEl.offsetHeight, stageH);
      // On mobile, hold the 5A 4:5 poster cleanly during the first 10% of sticky travel before expanding smoothly
      const progress = isMobileRef.current
        ? Math.max(0, (rawProgress - 0.08) / 0.92)
        : rawProgress;
      const state = evaluateTabletPortalState(
        progress,
        restRectRef.current,
        stageW,
        stageH,
        durationRef.current
      );

      const footerEl = rawProgress > 0.55 ? document.getElementById('zone-footer') : null;
      const footerTop = footerEl ? footerEl.getBoundingClientRect().top : stageH * 2;
      const handoff = computeFinaleHandoffState(footerTop, stageH);

      const cinemaVideo = cinemaVideoRef.current;
      const reverseVideo = reverseVideoRef.current;

      if (prevProgressRef.current < 0) {
        prevProgressRef.current = rawProgress;
      }
      const deltaProgress = rawProgress - prevProgressRef.current;
      prevProgressRef.current = rawProgress;
      const scrollVelPerSec = deltaProgress / dt;

      const portalActive =
        nearViewport && approach.approach01 > 0.08 && handoff.handoffOpacity > 0.015;
      liveProgressRef.current = progress;
      rawProgressRef.current = rawProgress;
      portalActiveRef.current = portalActive;

      if (!portalActive && !hasEnteredPortalRef.current && rect.bottom < stageH * 0.5) {
        enteredFromBelowRef.current = true;
      } else if (rawProgress < 0.68) {
        enteredFromBelowRef.current = false;
      }

      if (rawProgress <= 0.005) {
        hasEnteredPortalRef.current = false;
      } else if (rawProgress < 0.96 && !enteredFromBelowRef.current) {
        hasEnteredPortalRef.current = true;
      }

      wheelBoostRef.current *= Math.exp(-4.5 * dt);
      if (wheelBoostRef.current < 0.02) {
        wheelBoostRef.current = 0;
      }
      reverseBoostRef.current *= Math.exp(-5.0 * dt);
      if (reverseBoostRef.current < 0.02) {
        reverseBoostRef.current = 0;
      }

      if (portalActive) {
        const isMob = isMobileRef.current;
        const baseCruiseRate = isMob ? 0.45 : SLOW_CINEMA_CONFIG.baseRate;
        const rewindThreshold = isMob ? -0.055 : SLOW_CINEMA_CONFIG.rewindTriggerVel;
        const recentDownWheel = lastWheelDirRef.current === 1 && now - lastWheelMsRef.current < 320;
        const recentUpWheel = lastWheelDirRef.current === -1 && now - lastWheelMsRef.current < 320;
        const canFlipDirection = now - lastDirectionFlipMsRef.current >= 150;

        const triggeredRewind =
          !recentDownWheel &&
          wheelBoostRef.current < 0.12 &&
          (touchRewindDeltaSecRef.current < -0.015 ||
            reverseBoostRef.current > 0.35 ||
            (scrollVelPerSec < rewindThreshold && (!isMob || rawProgress > 0.14)));

        const canUseNativeReverse = Boolean(
          reverseVideo && reverseVideo.readyState >= 2 && !reverseVideo.error
        );
        const revDur =
          reverseVideo && Number.isFinite(reverseVideo.duration) && reverseVideo.duration > 1
            ? reverseVideo.duration
            : durationRef.current;

        let enteredRewindThisFrame = false;

        if (triggeredRewind) {
          wheelBoostRef.current = 0;
          finaleHeldRef.current = false;
          if (!isRewindingRef.current && canFlipDirection) {
            isRewindingRef.current = true;
            enteredRewindThisFrame = true;
            lastDirectionFlipMsRef.current = now;
            const useFreshCinemaTime =
              !waitingCinemaSyncRef.current &&
              cinemaVideo &&
              cinemaVideo.readyState >= 1 &&
              !cinemaVideo.seeking;
            waitingCinemaSyncRef.current = false;
            lastAppliedSeekRef.current = -1;
            const anchorSec = useFreshCinemaTime
              ? cinemaVideo!.currentTime
              : rewindTimeRef.current;
            rewindTimeRef.current = anchorSec;
            rewindTargetTimeRef.current = anchorSec;

            if (canUseNativeReverse && reverseVideo) {
              usingNativeReverseRef.current = true;
              waitingReverseSyncRef.current = true;
              if (cinemaVideo && !cinemaVideo.paused) {
                cinemaVideo.pause();
              }
              const startRevSec = Math.max(0.02, Math.min(revDur - 0.06, revDur - anchorSec));
              if (Math.abs(reverseVideo.currentTime - startRevSec) > 0.06) {
                try {
                  reverseVideo.currentTime = startRevSec;
                } catch {
                  // Ignore transient seek error
                }
              }
              const initRevRate = Math.max(0.75, Math.min(2.4, 0.8 + reverseBoostRef.current * 0.7));
              reverseRateRef.current = initRevRate;
              try {
                reverseVideo.playbackRate = initRevRate;
              } catch {
                // Ignore
              }
              requestReversePlay(reverseVideo, true);
            } else {
              usingNativeReverseRef.current = false;
            }
          }
          lastUpwardScrollMsRef.current = now;
        }

        if (isRewindingRef.current) {
          if (usingNativeReverseRef.current && reverseVideo && reverseVideo.readyState >= 2) {
            touchRewindDeltaSecRef.current = 0;
            if (cinemaVideo && !cinemaVideo.paused) {
              cinemaVideo.pause();
            }

            const maxRevRate = isMob ? 2.4 : 2.8;
            const targetRevRate = Math.max(
              0.7,
              Math.min(
                maxRevRate,
                0.7 + Math.abs(Math.min(0, scrollVelPerSec)) * 3.6 + reverseBoostRef.current * 0.85
              )
            );
            const revLambda = targetRevRate > reverseRateRef.current ? 12.0 : 4.2;
            reverseRateRef.current +=
              (targetRevRate - reverseRateRef.current) * (1 - Math.exp(-revLambda * dt));

            if (reverseVideo.currentTime >= revDur - 0.06 || reverseVideo.ended) {
              if (!reverseVideo.paused) reverseVideo.pause();
              rewindTimeRef.current = 0.04;
            } else {
              if (
                !reverseVideo.seeking &&
                now - lastRevRateAppliedMsRef.current > 80 &&
                Math.abs(reverseVideo.playbackRate - reverseRateRef.current) > 0.05
              ) {
                lastRevRateAppliedMsRef.current = now;
                try {
                  reverseVideo.playbackRate = reverseRateRef.current;
                } catch {
                  // Ignore
                }
              }
              if (reverseVideo.paused) {
                requestReversePlay(reverseVideo);
              }
            }

            if (!reverseVideo.seeking && reverseVideo.readyState >= 2) {
              waitingReverseSyncRef.current = false;
              if (cinemaVideo) {
                cinemaVideo.style.opacity = '0';
              }
              rewindTimeRef.current = Math.max(0.02, revDur - reverseVideo.currentTime);
            }

            const explicitForwardIntent =
              recentDownWheel ||
              wheelBoostRef.current > 0.22 ||
              (!recentUpWheel && deltaProgress > 0.0012);
            const idleRewindDone =
              now - lastUpwardScrollMsRef.current > (isMob ? 220 : 210) &&
              reverseBoostRef.current < 0.08;
            const shouldReleaseNativeRewind =
              !enteredRewindThisFrame &&
              canFlipDirection &&
              (explicitForwardIntent || idleRewindDone);
            if (shouldReleaseNativeRewind) {
              isRewindingRef.current = false;
              usingNativeReverseRef.current = false;
              lastDirectionFlipMsRef.current = now;
              const useFreshRevTime = !waitingReverseSyncRef.current && !reverseVideo.seeking;
              waitingReverseSyncRef.current = false;
              pendingSeekRef.current = null;
              if (!reverseVideo.paused) reverseVideo.pause();
              const resumeSec = useFreshRevTime
                ? Math.max(0.04, Math.min(revDur - 0.08, revDur - reverseVideo.currentTime))
                : rewindTimeRef.current;
              rewindTimeRef.current = resumeSec;
              rewindTargetTimeRef.current = resumeSec;
              waitingCinemaSyncRef.current = true;
              currentRateRef.current = Math.max(baseCruiseRate, baseCruiseRate + wheelBoostRef.current);
              if (cinemaVideo && cinemaVideo.readyState >= 1) {
                if (Math.abs(cinemaVideo.currentTime - resumeSec) > 0.06) {
                  try {
                    cinemaVideo.currentTime = resumeSec;
                  } catch {
                    // Ignore
                  }
                }
                try {
                  cinemaVideo.playbackRate = currentRateRef.current;
                } catch {
                  // Ignore
                }
                requestCinemaPlay(cinemaVideo, true);
              }
            }
          } else {
            // Fallback damped seek rewind (only used while rev60 Blob is still downloading or absent in dev)
            const touchDelta = touchRewindDeltaSecRef.current;
            touchRewindDeltaSecRef.current = 0;
            const scrollRewindGain = isMob ? 6.2 : 8.5;
            const scrollDeltaSec = deltaProgress < 0 ? deltaProgress * scrollRewindGain : 0;
            const rawRewindStep = touchDelta < 0 ? touchDelta : scrollDeltaSec;
            if (rawRewindStep < 0) {
              const clampedPush = Math.max(-0.35, rawRewindStep);
              rewindTargetTimeRef.current = Math.max(
                0.04,
                rewindTargetTimeRef.current + clampedPush
              );
            }

            const maxRewindSpeedSec = isMob ? 2.1 : 2.6;
            const diffToTarget = rewindTargetTimeRef.current - rewindTimeRef.current;
            const dampedStep = diffToTarget * (1 - Math.exp(-11.5 * dt));
            const maxStepThisFrame = maxRewindSpeedSec * dt;
            const boundedStep =
              dampedStep < 0 ? Math.max(-maxStepThisFrame, dampedStep) : Math.min(maxStepThisFrame, dampedStep);
            rewindTimeRef.current = Math.max(0.04, rewindTimeRef.current + boundedStep);

            if (cinemaVideo && !cinemaVideo.paused) {
              cinemaVideo.pause();
            }
            if (cinemaVideo && cinemaVideo.readyState >= 1) {
              cinemaVideo.style.opacity = '1';
              requestRewindSeek(cinemaVideo, rewindTimeRef.current);
            }

            const settledNearTarget = Math.abs(rewindTargetTimeRef.current - rewindTimeRef.current) < 0.04;
            const idleAfterScroll = now - lastUpwardScrollMsRef.current > (isMob ? 190 : 160);
            const shouldReleaseRewind =
              deltaProgress > 0.0005 ||
              wheelBoostRef.current > 0.2 ||
              (idleAfterScroll && (settledNearTarget || now - lastUpwardScrollMsRef.current > 520));
            if (shouldReleaseRewind) {
              isRewindingRef.current = false;
              pendingSeekRef.current = null;
              waitingCinemaSyncRef.current = true;
              rewindTargetTimeRef.current = rewindTimeRef.current;
              currentRateRef.current = Math.max(baseCruiseRate, baseCruiseRate + wheelBoostRef.current);
              if (cinemaVideo && cinemaVideo.readyState >= 1) {
                try {
                  cinemaVideo.currentTime = rewindTimeRef.current;
                } catch {
                  // Ignore transient seek errors
                }
                try {
                  cinemaVideo.playbackRate = currentRateRef.current;
                } catch {
                  // Ignore
                }
                requestCinemaPlay(cinemaVideo, true);
              }
            }
          }
        } else if (cinemaVideo) {
          const lagSec =
            cinemaVideo.readyState >= 1
              ? Math.max(0, state.videoTimeSec - cinemaVideo.currentTime)
              : 0;
          const rawTargetRate = isMob
            ? Math.min(
                maxSafeRateRef.current,
                baseCruiseRate +
                  Math.max(0, scrollVelPerSec) * 3.8 +
                  wheelBoostRef.current +
                  lagSec * 0.18
              )
            : computeTargetForwardPlaybackRate(scrollVelPerSec, wheelBoostRef.current, lagSec);
          const clampedTargetRate = Math.max(
            baseCruiseRate,
            Math.min(maxSafeRateRef.current, rawTargetRate)
          );
          if (isMob) {
            const lambda =
              clampedTargetRate > currentRateRef.current
                ? SLOW_CINEMA_CONFIG.rateRiseLambda
                : SLOW_CINEMA_CONFIG.rateFallLambda;
            const nextR =
              currentRateRef.current +
              (clampedTargetRate - currentRateRef.current) * (1 - Math.exp(-lambda * dt));
            currentRateRef.current =
              Math.abs(nextR - clampedTargetRate) < 0.01 ? clampedTargetRate : nextR;
          } else {
            currentRateRef.current = stepCinemaPlaybackRate(
              currentRateRef.current,
              clampedTargetRate,
              dt
            );
          }

          if (cinemaVideo.readyState >= 1) {
            if (
              !isMob &&
              rawProgress >= 0.94 &&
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
              if (
                !cinemaVideo.seeking &&
                now - lastRateAppliedMsRef.current > 80 &&
                Math.abs(cinemaVideo.playbackRate - currentRateRef.current) > 0.05
              ) {
                lastRateAppliedMsRef.current = now;
                try {
                  cinemaVideo.playbackRate = currentRateRef.current;
                } catch {
                  // Ignore unsupported rate clamps
                }
              }

              if (cinemaVideo.paused) {
                requestCinemaPlay(cinemaVideo);
              } else if (cinemaVideo.readyState >= 2) {
                // Stall self-healing watchdog: recover silently if a decoder ever pauses mid-stream
                if (
                  lastProgressedTimeRef.current < 0 ||
                  Math.abs(cinemaVideo.currentTime - lastProgressedTimeRef.current) > 0.02
                ) {
                  lastProgressedTimeRef.current = cinemaVideo.currentTime;
                  lastProgressedMsRef.current = now;
                } else if (now - lastProgressedMsRef.current > 1150) {
                  lastProgressedMsRef.current = now;
                  try {
                    cinemaVideo.currentTime = Math.min(holdEndSec - 0.12, cinemaVideo.currentTime + 0.04);
                  } catch {
                    // Ignore transient seek error
                  }
                  const p = cinemaVideo.play();
                  if (p && typeof p.catch === 'function') p.catch(() => {});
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
        usingNativeReverseRef.current = false;
        waitingReverseSyncRef.current = false;
        waitingCinemaSyncRef.current = false;
        finaleHeldRef.current = false;
        wheelBoostRef.current = 0;
        reverseBoostRef.current = 0;
        touchRewindDeltaSecRef.current = 0;
        currentRateRef.current = isMobileRef.current ? 0.45 : SLOW_CINEMA_CONFIG.baseRate;
        if (cinemaVideo && !cinemaVideo.paused) {
          cinemaVideo.pause();
        }
        if (reverseVideo && !reverseVideo.paused) {
          reverseVideo.pause();
        }
      }

      const wantHoldMix = portalActive && finaleHeldRef.current && !isRewindingRef.current ? 1 : 0;
      finaleHoldMixRef.current +=
        (wantHoldMix - finaleHoldMixRef.current) * (1 - Math.exp(-(wantHoldMix ? 3.2 : 10.0) * dt));
      if (Math.abs(finaleHoldMixRef.current - wantHoldMix) < 0.003) {
        finaleHoldMixRef.current = wantHoldMix;
      }

      const FINALE_GATE_RELEASE_SEC = 14.15;
      const effectiveTimeSec = isRewindingRef.current
        ? rewindTimeRef.current
        : cinemaVideo && cinemaVideo.readyState >= 1
          ? cinemaVideo.currentTime
          : rewindTimeRef.current;

      const videoCanGate = Boolean(cinemaVideo && cinemaVideo.readyState >= 2 && !cinemaVideo.error);
      const needsWatchFinish =
        videoCanGate &&
        !finaleHeldRef.current &&
        !cinemaVideo?.ended &&
        effectiveTimeSec < FINALE_GATE_RELEASE_SEC;

      // Layer 3: Airtight Hydraulic Lenis inertia ceiling clamp — ZERO >= 0.995 escape hole!
      // Even a massive 2-swipe fling that tries to shoot past 1.0 is immediately cushioned right back to 0.84 until kitten waves.
      if (
        (portalActive || hasEnteredPortalRef.current) &&
        !enteredFromBelowRef.current &&
        needsWatchFinish &&
        rawProgress > 0.845
      ) {
        const sectionDocTop = (window.scrollY || window.pageYOffset || 0) + rect.top;
        const totalTravel = Math.max(1, secEl.offsetHeight - stageH);
        const maxGateScrollY = Math.round(sectionDocTop + totalTravel * 0.84);
        window.dispatchEvent(
          new CustomEvent('myuname:clamp-scroll', {
            detail: { maxY: maxGateScrollY },
          })
        );
      } else if (!needsWatchFinish && rawProgress >= 0.99) {
        hasEnteredPortalRef.current = false;
      }

      const isGated = Boolean(
        portalActive &&
          !enteredFromBelowRef.current &&
          shouldGateDownwardScroll(rawProgress, effectiveTimeSec, videoCanGate, FINALE_GATE_RELEASE_SEC)
      );
      secEl.dataset.cinemaGated = isGated ? 'true' : 'false';
      secEl.dataset.finaleHeld = finaleHeldRef.current ? 'true' : 'false';

      const videoDark01 = smoothstep(11.35, 11.95, effectiveTimeSec) * state.zoomT;
      const effectiveDark01 = Math.max(state.nocturnalDarkness01, videoDark01);

      secEl.dataset.portalMode = isMobileRef.current ? 'mobile-lusion-portal' : 'desktop-portal';
      secEl.dataset.portalProgress = rawProgress.toFixed(3);
      secEl.dataset.odysseyDark = effectiveDark01.toFixed(3);
      secEl.dataset.zoomT = state.zoomT.toFixed(3);
      secEl.dataset.playbackMode = isRewindingRef.current ? 'rewind' : 'forward';
      secEl.dataset.rewindEngine = usingNativeReverseRef.current ? 'native-rev60' : 'seek';
      secEl.dataset.playbackRate = (
        isRewindingRef.current && usingNativeReverseRef.current
          ? reverseRateRef.current
          : currentRateRef.current
      ).toFixed(2);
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
            effectiveDark01 > 0.35 ? '#070505' : '#180E0B';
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
            (0.28 + state.zoomT * (0.34 + 0.32 * finaleHoldMixRef.current)) *
            handoff.handoffOpacity;
          motesLayerRef.current.style.opacity = moteAlpha.toFixed(4);
        }

        if (scrollCueRef.current) {
          const cueAlpha =
            finaleHoldMixRef.current * (1 - handoff.bottomFeather01) * handoff.handoffOpacity;
          scrollCueRef.current.style.opacity = cueAlpha.toFixed(4);
          const cueBob = Math.sin(tSec * 2.2) * 3.5;
          scrollCueRef.current.style.transform = `translate3d(-50%, ${cueBob.toFixed(2)}px, 0px)`;
        }

        if (gateBarWrapRef.current && gateBarFillRef.current) {
          const barAlpha = isGated ? 0.85 * handoff.handoffOpacity : 0;
          gateBarWrapRef.current.style.opacity = barAlpha.toFixed(3);
          const watchPct = Math.max(0.03, Math.min(1, effectiveTimeSec / FINALE_GATE_RELEASE_SEC));
          gateBarFillRef.current.style.transform = `scaleX(${watchPct.toFixed(4)})`;
        }

        const totalEditorialOpacity = state.editorialOpacity * approach.wordsOpacity;
        if (editorialRef.current) {
          editorialRef.current.style.visibility =
            totalEditorialOpacity > 0.005 ? 'visible' : 'hidden';
        }
        const metaFade =
          (1 - smoothstep(0.03, 0.36, Math.max(state.editorialScatterT, state.zoomT))) *
          totalEditorialOpacity;
        if (tabletMetaTopRef.current) {
          tabletMetaTopRef.current.style.opacity = metaFade.toFixed(4);
          tabletMetaTopRef.current.style.transform = `translate3d(0px, ${(approach.wordsTranslateYPx * 0.6).toFixed(2)}px, 0px)`;
        }
        if (tabletMetaBottomRef.current) {
          tabletMetaBottomRef.current.style.opacity = metaFade.toFixed(4);
          tabletMetaBottomRef.current.style.transform = `translate3d(0px, ${(approach.frameTranslateYPx * 0.6).toFixed(2)}px, 0px)`;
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
          rawProgress > 0 ? state.ribbonDraw01 : approach.ribbonBaseDraw01;
        if (ribbonWrapRef.current) {
          ribbonWrapRef.current.style.opacity = (
            state.ribbonOpacity * approach.frameOpacity
          ).toFixed(4);
          ribbonWrapRef.current.style.transform = `translate3d(0, ${(-rawProgress * 90).toFixed(1)}px, 0)`;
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
        const wantHover =
          pTarget.inside && state.zoomT > 0.6 && handoff.bottomFeather01 < 0.2 ? 1 : 0;
        pSmooth.hover += (wantHover - pSmooth.hover) * pAlpha;

        if (videoParallaxRef.current) {
          const tilt = computeLusionCinemaTilt(
            pSmooth.x01,
            pSmooth.y01,
            pSmooth.hover,
            actState.act.povDepthBoost
          );
          const baseRefRate = isMobileRef.current ? 0.45 : SLOW_CINEMA_CONFIG.baseRate;
          const speedSurge01 =
            !isRewindingRef.current && !finaleHeldRef.current
              ? Math.max(0, Math.min(1, (currentRateRef.current - baseRefRate) / 2.2))
              : 0;
          dragZoomSmoothRef.current +=
            (speedSurge01 - dragZoomSmoothRef.current) * (1 - Math.exp(-7.5 * dt));
          const dragSurgeScale = 1 + dragZoomSmoothRef.current * 0.032 * state.zoomT;

          const holdW = finaleHoldMixRef.current * (1 - handoff.bottomFeather01 * 0.6);
          const holdFloatX = Math.sin(tSec * 0.85) * 4.5 * holdW;
          const holdFloatY = Math.cos(tSec * 1.15) * 4.0 * holdW;
          const holdScale = 1 + (0.012 + 0.008 * Math.sin(tSec * 1.0)) * holdW;
          const totalX = tilt.mediaShiftXPx + holdFloatX;
          const totalY = tilt.mediaShiftYPx + holdFloatY;
          const totalScale = tilt.mediaScale * holdScale * dragSurgeScale;
          videoParallaxRef.current.style.transform = `translate3d(${totalX.toFixed(2)}px, ${totalY.toFixed(2)}px, 0) scale(${totalScale.toFixed(4)})`;
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [isReducedMotion, requestCinemaPlay, requestReversePlay, requestRewindSeek]);

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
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
      data-portal-mode={isMobile ? 'mobile-lusion-portal' : 'desktop-portal'}
      data-portal-progress="0.000"
      data-odyssey-dark="0.000"
      data-zoom-t="0.000"
      data-playback-mode="forward"
      data-playback-rate="0.65"
      data-video-time="0.35"
      data-act-id="approach"
      aria-label="沉浸式全屏剪裁传送门入镜与 15 秒焦糖布丁小猫甜点多世界穿越"
      className="relative z-[18] w-full min-h-[380vh] md:min-h-[430vh] motion-reduce:min-h-screen"
    >
      <div
        ref={stageRef}
        onPointerMove={handleStagePointerMove}
        onPointerLeave={handleStagePointerLeave}
        className="sticky top-0 h-screen h-[100dvh] w-full overflow-hidden flex items-center justify-center"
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
            className="w-full h-full opacity-70 md:opacity-95 lg:opacity-100"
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
            </defs>

            {/* Lightweight blur-free soft offset ribbon shadow (zero SVG Gaussian filter overhead on mobile GPU) */}
            <path
              d="M -110 808 C 90 758, 220 608, 460 583 C 720 556, 795 738, 1085 638 C 1270 574, 1340 303, 1540 138"
              fill="none"
              stroke="#B86B62"
              strokeOpacity="0.10"
              strokeWidth="78"
              strokeLinecap="round"
            />
            <path
              ref={ribbonPathRef}
              d="M -110 790 C 90 740, 220 590, 460 565 C 720 538, 795 720, 1085 620 C 1270 556, 1340 285, 1540 120"
              fill="none"
              stroke="url(#odyssey-silk-grad)"
              strokeWidth="68"
              strokeLinecap="round"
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

        {/* Resting Anchor Grid: Mobile & iPad = Rich Full-Width Editorial Stack; Desktop = Left 16:9 + Right Gravity Words */}
        <div className="relative z-10 w-full max-w-[1380px] mx-auto px-[5vw] md:px-10 lg:px-14 grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 md:gap-9 lg:gap-14 items-center">
          <div className="relative z-10 order-2 lg:order-1 lg:col-span-7 flex flex-col items-center justify-center">
            <div
              ref={screenSlotRef}
              className="relative w-full max-w-[440px] sm:max-w-[600px] md:max-w-[720px] lg:max-w-[760px] aspect-[4/3] md:aspect-[16/10] lg:aspect-video"
            >
              <div
                ref={slotShadowRef}
                aria-hidden="true"
                className="w-full h-full rounded-[24px] pointer-events-none will-change-[opacity,transform]"
                style={{
                  boxShadow: '0 32px 72px -20px rgba(32, 18, 14, 0.36)',
                }}
              />
              {isReducedMotion && (
                <div className="absolute inset-0 rounded-[24px] overflow-hidden bg-[#180E0B]">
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

            {/* Mobile & iPad Resting Editorial Caption Thread (dissolves cleanly on zoom) */}
            <div
              ref={tabletMetaBottomRef}
              aria-hidden="true"
              className="flex lg:hidden items-center justify-between w-full max-w-[440px] sm:max-w-[600px] md:max-w-[720px] mt-4 pt-2.5 border-t border-[#4A342E]/12 font-mono text-[10px] md:text-[11px] tracking-[0.2em] uppercase text-[#876960] select-none pointer-events-none"
            >
              <span>PUDDING KITTEN · 60FPS ONE-TAKE</span>
              <span className="text-[#D86573]">SCROLL TO DIVE ↓</span>
            </div>
          </div>

          {/* Gravity-Dispersed Editorial Words on Cream Backdrop (above video on mobile/iPad, right column on desktop) */}
          <div
            ref={editorialRef}
            data-testid="odyssey-gravity-words"
            className="flex relative z-10 order-1 lg:order-2 lg:col-span-5 w-full max-w-[440px] sm:max-w-[600px] md:max-w-[720px] lg:max-w-none mx-auto lg:mx-0 flex-col items-start justify-center select-none pointer-events-none"
          >
            {/* Mobile & iPad Editorial Kicker Eyebrow */}
            <div
              ref={tabletMetaTopRef}
              aria-hidden="true"
              className="flex lg:hidden items-center justify-between w-full mb-3 pb-2 border-b border-[#4A342E]/12 font-mono text-[10px] md:text-[11px] tracking-[0.22em] uppercase text-[#876960]"
            >
              <span>05 · SWEET ODYSSEY</span>
              <span>3RD-PERSON MULTIVERSE</span>
            </div>

            <h2
              data-design-text-token="display-xl"
              aria-label="DIVE INTO SWEET."
              className="flex flex-col gap-1 sm:gap-1.5 font-headline uppercase leading-[0.90] tracking-[-0.035em] text-[clamp(2.55rem,11.5vw,3.9rem)] sm:text-[clamp(3.6rem,9.2vw,4.9rem)] md:text-[clamp(4.4rem,9.5vw,5.8rem)] lg:text-[clamp(3.35rem,7.2vw,6.85rem)]"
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
            className="absolute inset-0 z-20 overflow-hidden bg-[#180E0B] pointer-events-none will-change-[clip-path,opacity,transform]"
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
                {/* Underlying 1080p 60fps time-reversed twin for 100% native zero-seek hardware rewind */}
                <video
                  ref={reverseVideoRef}
                  data-testid="odyssey-reverse-video"
                  src={reverseBlobSrc ?? undefined}
                  preload="auto"
                  playsInline
                  muted
                  className="absolute inset-0 w-full h-full object-cover"
                />
                {/* Primary 1080p 60fps forward in-memory Blob layer (atomic 0ms opacity flip on native rewind) */}
                <video
                  ref={cinemaVideoRef}
                  data-testid="odyssey-cinema-video"
                  src={cinemaBlobSrc ?? undefined}
                  poster={ASTRONAUT_POSTER_SRC}
                  autoPlay
                  preload="auto"
                  playsInline
                  muted
                  className="absolute inset-0 w-full h-full object-cover"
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

            {/* Whisper-thin 1.5px champagne progress thread along bottom edge while watching before unlock */}
            <div
              ref={gateBarWrapRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 z-30 h-[2px] bg-[#FFF6EC]/12 transition-opacity duration-300"
              style={{ opacity: 0 }}
            >
              <div
                ref={gateBarFillRef}
                className="h-full w-full origin-left will-change-transform"
                style={{
                  transform: 'scaleX(0.03)',
                  background:
                    'linear-gradient(90deg, rgba(255, 198, 174, 0.72) 0%, rgba(255, 240, 212, 0.96) 100%)',
                }}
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
        )}
      </div>
    </section>
  );
};
