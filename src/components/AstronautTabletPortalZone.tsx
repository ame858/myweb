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

export const AstronautTabletPortalZone: React.FC = () => {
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
  const [isReducedMotion, setIsReducedMotion] = useState<boolean>(false);

  const restRectRef = useRef<TabletRestRect>(DEFAULT_REST_RECT);
  const durationRef = useRef<number>(ASTRONAUT_DURATION_SEC);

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
      scrubVideo?.removeEventListener('loadedmetadata', handleScrubReady);
      scrubVideo?.removeEventListener('loadeddata', handleScrubReady);
      scrubVideo?.removeEventListener('seeked', handleScrubSeeked);
    };
  }, [requestRewindSeek]);

  // Capture-phase wheel listener: channels downward wheel into cinema fast-forward when nearing Zone 5 exit before finale
  useEffect(() => {
    if (isReducedMotion) return;

    const handleWheel = (e: WheelEvent) => {
      if (!portalActiveRef.current) return;
      const cinemaVideo = cinemaVideoRef.current;
      if (!cinemaVideo || cinemaVideo.readyState < 2) return;

      if (e.deltaY > 0) {
        // Always give a tactile speed boost on downward wheel ticks inside the portal
        const impulse = Math.min(3.8, (e.deltaY / 110) * 1.45);
        wheelBoostRef.current = Math.min(3.85, Math.max(wheelBoostRef.current, impulse));

        // Soft gate: if user tries to scroll out into Footer before the kitten enters the dark spotlight,
        // hold the page at the end of Zone 5 while accelerating the movie smoothly into the waving finale!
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
            3.85,
            wheelBoostRef.current + Math.min(1.6, (e.deltaY / 100) * 0.95)
          );
        }
      }
    };

    window.addEventListener('wheel', handleWheel, { passive: false, capture: true });
    return () => {
      window.removeEventListener('wheel', handleWheel, true);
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

      // Track scroll velocity for forward speed boost vs. upward rewind
      if (prevProgressRef.current < 0) {
        prevProgressRef.current = progress;
      }
      const deltaProgress = progress - prevProgressRef.current;
      prevProgressRef.current = progress;
      const scrollVelPerSec = deltaProgress / dt;

      const portalActive = nearViewport && approach.approach01 > 0.08 && handoff.handoffOpacity > 0.015;
      liveProgressRef.current = progress;
      portalActiveRef.current = portalActive;

      // Decay wheel speed-up impulse smoothly so coasting feels organic
      wheelBoostRef.current *= Math.exp(-4.5 * dt);
      if (wheelBoostRef.current < 0.02) {
        wheelBoostRef.current = 0;
      }

      if (portalActive) {
        // 1. Slow Cinema Play (0.65x) + Downward Scroll Speed-Up (up to 4.5x) + Upward Scroll Rewind (all-I-frame scrub)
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
          // Rewind proportionally to upward scroll movement
          if (deltaProgress < 0) {
            rewindTimeRef.current = Math.max(
              0.04,
              rewindTimeRef.current + deltaProgress * SLOW_CINEMA_CONFIG.rewindTimeGain
            );
          }

          if (cinemaVideo && !cinemaVideo.paused) {
            cinemaVideo.pause();
          }
          if (scrubVideo) {
            if (!scrubVideo.paused) scrubVideo.pause();
            requestRewindSeek(scrubVideo, rewindTimeRef.current);
          }
          if (cinemaVideo && scrubVideo && scrubVideo.readyState >= 2) {
            cinemaVideo.style.opacity = '0';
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
              cinemaVideo.playbackRate = SLOW_CINEMA_CONFIG.baseRate;
              const p = cinemaVideo.play();
              if (p && typeof p.catch === 'function') p.catch(() => {});
            }
          }
        } else if (cinemaVideo) {
          // Forward mode: smooth 0.65x slow-motion cruising, accelerating smoothly up to 4.5x on scroll down or lag catch-up
          const lagSec =
            cinemaVideo.readyState >= 1
              ? Math.max(0, state.videoTimeSec - cinemaVideo.currentTime)
              : 0;
          const targetRate = computeTargetForwardPlaybackRate(
            scrollVelPerSec,
            wheelBoostRef.current,
            lagSec
          );
          currentRateRef.current = stepCinemaPlaybackRate(currentRateRef.current, targetRate, dt);

          if (cinemaVideo.readyState >= 1) {
            // If user dragged the scrollbar or touch-swiped straight to the Footer boundary before the finale,
            // jump cleanly into the nocturnal spotlight wave so bright daylight frames never bleed into the dark Footer.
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

            // Proposal 1: Hold gracefully on the final smiling paw-wave frame (14.84s) with zero backflip replay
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
              if (Math.abs(cinemaVideo.playbackRate - currentRateRef.current) > 0.015) {
                try {
                  cinemaVideo.playbackRate = currentRateRef.current;
                } catch {
                  // Ignore unsupported rate clamps
                }
              }

              if (cinemaVideo.paused) {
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
        // Pause videos cleanly when scrolled off-stage to keep CPU/GPU at 0%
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

      // Smoothly ramp weightless finale-hold breathing & SCROLL ↓ cue when resting on the final wave frame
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

      // Sync nocturnal dark backdrop with both scroll end AND actual video spotlight cut (t >= 11.45s)
      const videoDark01 = smoothstep(11.35, 11.95, effectiveTimeSec) * state.zoomT;
      const effectiveDark01 = Math.max(state.nocturnalDarkness01, videoDark01);

      // Expose live telemetry for FooterCollectorZone dark spotlight handoff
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

        // 2. Fullscreen Portal Layer with synchronized four-edge clip-path: inset(...) + Zero-Seam Bottom Feather Mask
        const combinedOpacity = state.videoOpacity * approach.frameOpacity * handoff.handoffOpacity;
        if (portalLayerRef.current) {
          if (state.zoomT >= 0.998 && approach.approach01 >= 0.999) {
            portalLayerRef.current.style.clipPath = 'none';
          } else {
            portalLayerRef.current.style.clipPath = `inset(${state.clipInsetTopPx}px ${state.clipInsetRightPx}px ${state.clipInsetBottomPx}px ${state.clipInsetLeftPx}px round ${state.clipRadiusPx}px)`;
          }
          portalLayerRef.current.style.opacity = combinedOpacity.toFixed(4);
          // Switch backdrop cleanly to nocturnal black once in dark spotlight so zero cream border can ever peek through
          portalLayerRef.current.style.backgroundColor =
            effectiveDark01 > 0.35 ? '#070505' : '#F3DFD0';
          portalLayerRef.current.style.transform =
            approach.approach01 < 0.999
              ? `translate3d(0px, ${approach.frameTranslateYPx}px, 0px)`
              : 'none';

          // Soft vertical bottom feather mask during unpinning -> eliminates any straight horizontal seam line!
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

        // Resting soft drop-shadow ghost underneath the clipped portal window (fades cleanly as edges expand)
        if (slotShadowRef.current) {
          const shadowAlpha = state.bezelOpacity * approach.approach01;
          slotShadowRef.current.style.opacity = shadowAlpha.toFixed(4);
          slotShadowRef.current.style.transform =
            approach.approach01 < 0.999
              ? `translate3d(0px, ${approach.frameTranslateYPx}px, 0px)`
              : 'none';
        }

        // Inner media framing: slightly overscaled (>= 1.015) at full-bleed so subpixel rounding never leaks an edge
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

        // 3. Per-Glyph Zero-Gravity Dispersion + clean early exit before portal reaches mid-screen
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

        // 4. Sweeping Sculpted Patisserie Silk Ribbon (draws gracefully during Zone 4 approach, then exits on dive)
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

        // 5. Subtle spatial mouse parallax inside full-screen immersion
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
      data-portal-progress="0.000"
      data-odyssey-dark="0.000"
      data-zoom-t="0.000"
      data-playback-mode="forward"
      data-playback-rate="0.65"
      data-video-time="0.35"
      data-act-id="approach"
      aria-label="沉浸式全屏剪裁传送门入镜与 15 秒焦糖布丁小猫甜点多世界穿越"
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

        {/* Clean Asymmetric Split: Left Portal Slot Anchor + Right Gravity-Dispersed Sculptural Words */}
        <div className="relative z-10 w-full max-w-[1380px] mx-auto px-6 sm:px-10 md:px-14 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          {/* LEFT COLUMN (7 cols): Resting Window Measurement Slot + Subtle Resting Drop Shadow */}
          <div className="relative z-10 lg:col-span-7 flex items-center justify-center">
            <div
              ref={screenSlotRef}
              className="relative w-full max-w-[740px] aspect-video"
            >
              {/* Soft resting elevation shadow beneath the clipped fullscreen portal (fades cleanly on expansion) */}
              <div
                ref={slotShadowRef}
                aria-hidden="true"
                className="w-full h-full rounded-[24px] pointer-events-none will-change-[opacity,transform]"
                style={{
                  boxShadow: '0 30px 68px -18px rgba(74, 52, 46, 0.26)',
                }}
              />
              {/* Reduced-motion accessible inline video fallback */}
              {isReducedMotion && (
                <div className="absolute inset-0 rounded-[24px] overflow-hidden bg-[#F3DFD0]">
                  <video
                    src={ASTRONAUT_VIDEO_SRC}
                    poster={ASTRONAUT_POSTER_SRC}
                    preload="auto"
                    playsInline
                    muted
                    controls
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN (5 cols): Gravity-Dispersed Giant Sculptural Words */}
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
                {/* Underneath: 179-keyframe all-I-frame MP4 for instant, smooth upward-scroll rewinding */}
                <video
                  ref={scrubVideoRef}
                  data-testid="odyssey-scrub-video"
                  src={ASTRONAUT_SCRUB_VIDEO_SRC}
                  poster={ASTRONAUT_POSTER_SRC}
                  preload="auto"
                  playsInline
                  muted
                  className="absolute inset-0 w-full h-full object-cover"
                />
                {/* Primary top layer: Native high-FPS 1080p film for silky 0.65x slow-play & scroll-down speed boost */}
                <video
                  ref={cinemaVideoRef}
                  data-testid="odyssey-cinema-video"
                  src={ASTRONAUT_VIDEO_SRC}
                  poster={ASTRONAUT_POSTER_SRC}
                  preload="auto"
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
