import React, { useEffect, useRef, useState } from 'react';
import {
  computeFooterBeamAnchor,
  computeFooterBlackoutProgress,
  computeSpotlightConeOpacity,
  NightSpotlightState,
  RESTING_SPOTLIGHT,
  stepFooterSpotlight,
} from '../utils/nightPatisserie';
import { computeZone4ExitTransition } from '../utils/velvetReveal';
import { MobileFooterPyramid3D } from './MobileFooterPyramid3D';

interface FooterCollectorZoneProps {
  userName: string;
  letters: string[];
  binRef: React.RefObject<HTMLDivElement | null>;
  onOpenContact: () => void;
}

interface BladeRipple {
  id: number;
  x01: number;
  intensity: number;
}

const CONTACT_EMAIL = 'myuname333@gmail.com';

export const FooterCollectorZone: React.FC<FooterCollectorZoneProps> = ({
  userName,
  letters,
  binRef,
  onOpenContact,
}) => {
  const isAfterHours = true;
  const [bladeRipples, setBladeRipples] = useState<BladeRipple[]>([]);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const nextRippleIdRef = useRef<number>(1);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(max-width: 767px)');
    const update = () => setIsMobileViewport(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  const footerRef = useRef<HTMLElement | null>(null);
  const veilRef = useRef<HTMLDivElement | null>(null);
  const coneRef = useRef<HTMLDivElement | null>(null);
  const cursorSpotRef = useRef<HTMLDivElement | null>(null);
  const pedestalRef = useRef<HTMLDivElement | null>(null);
  const heroSpotlightTextRef = useRef<HTMLSpanElement | null>(null);
  const emailLinkRef = useRef<HTMLAnchorElement | null>(null);

  const pointerInsideRef = useRef<boolean>(false);
  const beamXRef = useRef<number>(0.285);
  const spotTargetRef = useRef<NightSpotlightState>({ ...RESTING_SPOTLIGHT });
  const spotCurrentRef = useRef<NightSpotlightState>({ ...RESTING_SPOTLIGHT });
  const footerLocalSpotRef = useRef<NightSpotlightState>({ x01: 0.5, y01: 0.35 });
  const blackoutRef = useRef<number>(0);
  const coneBlackoutRef = useRef<number>(0);
  const isAfterHoursRef = useRef<boolean>(true);
  isAfterHoursRef.current = isAfterHours;

  // Listen for soft velvet touchdown events from 3D MYUNAME letters to trigger champagne-gold blade ripples
  useEffect(() => {
    const timers: number[] = [];
    const handleBladeRipple = (e: Event) => {
      const detail = (e as CustomEvent<{ x01?: number; intensity?: number }>).detail;
      const x01 =
        typeof detail?.x01 === 'number' && Number.isFinite(detail.x01)
          ? Math.max(0.06, Math.min(0.94, detail.x01))
          : 0.5;
      const intensity =
        typeof detail?.intensity === 'number' && Number.isFinite(detail.intensity)
          ? Math.max(0.35, Math.min(1, detail.intensity))
          : 0.75;
      const id = nextRippleIdRef.current++;
      setBladeRipples((prev) => [...prev.slice(-5), { id, x01, intensity }]);
      const tid = window.setTimeout(() => {
        setBladeRipples((prev) => prev.filter((r) => r.id !== id));
      }, 780);
      timers.push(tid);
    };

    window.addEventListener('myuname:blade-ripple', handleBladeRipple);
    return () => {
      window.removeEventListener('myuname:blade-ripple', handleBladeRipple);
      timers.forEach((tid) => window.clearTimeout(tid));
    };
  }, []);

  // Dispatch immediately when user toggles LIGHT: DIM / BRIGHT
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('myuname:night-spotlight', {
        detail: {
          enabled: isAfterHours,
          x01: spotCurrentRef.current.x01,
          y01: spotCurrentRef.current.y01,
          blackout01: isAfterHours ? blackoutRef.current : 0,
        },
      })
    );
  }, [isAfterHours]);

  // Continuous scroll-driven full-viewport blackout + volumetric overhead spotlight loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let lastDispatch = 0;
    let lastDispatchedBlackout = -1;
    let lastDispatchedBeamX = -1;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;

      const veilEl = veilRef.current;
      const vw = veilEl?.clientWidth || document.documentElement.clientWidth || window.innerWidth || 1440;
      const vh = veilEl?.clientHeight || window.innerHeight || 900;

      // 0. Measure actual pedestal center so spotlight stays dead-center under zoom, resize, or single-column stacking
      const anchorEl = pedestalRef.current ?? binRef.current;
      const anchorRect = anchorEl ? anchorEl.getBoundingClientRect() : null;
      const beamAnchor = computeFooterBeamAnchor(anchorRect, vw, vh);
      beamXRef.current = beamAnchor.beamX01;
      if (!pointerInsideRef.current) {
        spotTargetRef.current = beamAnchor.restingSpot;
      }

      // 1. Smooth cursor spotlight tracking
      const prevSpot = spotCurrentRef.current;
      const nextSpot = stepFooterSpotlight(
        prevSpot,
        spotTargetRef.current.x01,
        spotTargetRef.current.y01,
        dt
      );
      spotCurrentRef.current = nextSpot;

      // 2. Seamless scroll-driven full-viewport blackout (ZERO horizontal seam between Odyssey Portal & Footer)
      const footerEl = footerRef.current;
      const odysseyEl = document.getElementById('zone-odyssey');
      let targetBlackout = 0;
      let targetFooterConeBlackout = 0;
      if (footerEl) {
        const rect = footerEl.getBoundingClientRect();
        const footerBlackout = computeFooterBlackoutProgress(rect.top, vh, isAfterHoursRef.current);
        const odysseyDark =
          isAfterHoursRef.current && odysseyEl
            ? Math.max(0, Math.min(1, parseFloat(odysseyEl.dataset.odysseyDark ?? '0') || 0))
            : 0;
        targetBlackout = Math.max(footerBlackout, odysseyDark);
        // Only raise the Footer's left-side pyramid spotlight cone once #zone-footer itself rises into view
        targetFooterConeBlackout = footerBlackout;
      }

      const prevBlackout = blackoutRef.current;
      const blackoutLambda = targetBlackout < prevBlackout ? 18.0 : 10.5;
      let nextBlackout =
        prevBlackout + (targetBlackout - prevBlackout) * (1 - Math.exp(-blackoutLambda * dt));
      if (Math.abs(nextBlackout - targetBlackout) < 0.002) {
        nextBlackout = targetBlackout;
      }
      blackoutRef.current = nextBlackout;

      const prevConeBlackout = coneBlackoutRef.current;
      let nextConeBlackout =
        prevConeBlackout +
        (targetFooterConeBlackout - prevConeBlackout) * (1 - Math.exp(-10.5 * dt));
      if (Math.abs(nextConeBlackout - targetFooterConeBlackout) < 0.002) {
        nextConeBlackout = targetFooterConeBlackout;
      }
      coneBlackoutRef.current = nextConeBlackout;

      const coneOpacity = computeSpotlightConeOpacity(nextConeBlackout);

      // 3. Apply smooth blackout veil to fixed backdrop + anchor volumetric spotlights directly inside #zone-footer (ZERO z-index or viewport clipping!)
      if (veilEl) {
        veilEl.style.opacity = nextBlackout.toFixed(4);
        veilEl.style.visibility = nextBlackout > 0.002 ? 'visible' : 'hidden';
      }

      const zone4Exit = computeZone4ExitTransition(nextBlackout);
      const beamBreathe = 0.94 + Math.sin(now * 0.0017) * 0.06;

      if (footerEl) {
        const fRect = footerEl.getBoundingClientRect();
        const fw = Math.max(320, fRect.width || vw);
        const fh = Math.max(320, fRect.height || vh);
        const localBeamX01 = anchorRect
          ? Math.max(0.1, Math.min(0.9, (anchorRect.left + anchorRect.width * 0.5 - fRect.left) / fw))
          : beamAnchor.beamX01;
        const localFloorY01 = anchorRect
          ? Math.max(0.2, Math.min(0.92, (anchorRect.top + 8 - fRect.top) / fh))
          : beamAnchor.floorY01;
        const isStacked = Math.abs(localBeamX01 - 0.5) < 0.09;
        const localEditorialX01 = isStacked ? 0.5 : 0.74;
        const localEditorialY01 = isStacked ? Math.min(0.84, localFloorY01 + 0.34) : 0.56;

        footerEl.style.setProperty('--footer-beam-x', `${(localBeamX01 * 100).toFixed(2)}%`);
        footerEl.style.setProperty('--footer-floor-y', `${(localFloorY01 * 100).toFixed(2)}%`);
        footerEl.style.setProperty(
          '--footer-halo-y',
          `${(Math.max(0.12, localFloorY01 - (isStacked ? 0.16 : 0.24)) * 100).toFixed(2)}%`
        );
        footerEl.style.setProperty('--footer-editorial-x', `${(localEditorialX01 * 100).toFixed(2)}%`);
        footerEl.style.setProperty('--footer-editorial-y', `${(localEditorialY01 * 100).toFixed(2)}%`);

        // Keep desktop mouse follow-spot in footer-local coordinates
        const targetLocalSpotX = pointerInsideRef.current
          ? Math.max(0.05, Math.min(0.95, (nextSpot.x01 * vw - fRect.left) / fw))
          : localBeamX01;
        const targetLocalSpotY = pointerInsideRef.current
          ? Math.max(0.05, Math.min(0.95, (nextSpot.y01 * vh - fRect.top) / fh))
          : Math.max(0.15, localFloorY01 - 0.2);
        footerLocalSpotRef.current = { x01: targetLocalSpotX, y01: targetLocalSpotY };
        footerEl.style.setProperty('--footer-spot-x', `${(targetLocalSpotX * 100).toFixed(2)}%`);
        footerEl.style.setProperty('--footer-spot-y', `${(targetLocalSpotY * 100).toFixed(2)}%`);
      }

      if (coneRef.current) {
        coneRef.current.style.opacity = (coneOpacity * beamBreathe).toFixed(4);
      }
      if (cursorSpotRef.current) {
        cursorSpotRef.current.style.opacity = (pointerInsideRef.current ? coneOpacity : 0).toFixed(4);
      }

      // Live element-local spotlight specular coordinates for SWEET. metallic text & email hairline
      if (nextBlackout > 0.05) {
        const spotClientX = nextSpot.x01 * vw;
        const spotClientY = nextSpot.y01 * vh;

        const sweetEl = heroSpotlightTextRef.current;
        if (sweetEl) {
          const rect = sweetEl.getBoundingClientRect();
          const localX = spotClientX - rect.left;
          const localY = spotClientY - rect.top;
          sweetEl.style.setProperty('--text-spot-x', `${localX.toFixed(1)}px`);
          sweetEl.style.setProperty('--text-spot-y', `${localY.toFixed(1)}px`);
        }

        const mailEl = emailLinkRef.current;
        if (mailEl) {
          const rect = mailEl.getBoundingClientRect();
          const localX = spotClientX - rect.left;
          mailEl.style.setProperty('--mail-spot-x', `${localX.toFixed(1)}px`);
        }
      }

      if (footerEl) {
        footerEl.dataset.blackout = nextBlackout.toFixed(2);
      }

      // 4. Only glide Zone 4 upward if no Odyssey Portal section sits between Zone 4 and Footer
      if (!odysseyEl) {
        const tapeEl = document.getElementById('zone-tape');
        const tapeInnerEl = document.getElementById('zone-tape-inner');
        if (tapeEl) {
          tapeEl.style.opacity = zone4Exit.opacity.toFixed(3);
        }
        if (tapeInnerEl) {
          tapeInnerEl.style.transform = `translate3d(0px, ${zone4Exit.translateYPx}px, 0px) scale(${zone4Exit.scale})`;
        }
      }

      // 5. Sync 3D Three.js stage lighting (SpotLight + ambient dim) with blackout & cursor
      const spotChanged =
        Math.abs(nextSpot.x01 - prevSpot.x01) > 0.0005 ||
        Math.abs(nextSpot.y01 - prevSpot.y01) > 0.0005;
      const blackoutChanged = Math.abs(nextBlackout - lastDispatchedBlackout) > 0.008;
      const beamChanged = Math.abs(beamAnchor.beamX01 - lastDispatchedBeamX) > 0.004;

      if (
        (now - lastDispatch > 28 && (spotChanged || blackoutChanged || beamChanged)) ||
        lastDispatchedBlackout < 0
      ) {
        lastDispatch = now;
        lastDispatchedBlackout = nextBlackout;
        lastDispatchedBeamX = beamAnchor.beamX01;
        window.dispatchEvent(
          new CustomEvent('myuname:night-spotlight', {
            detail: {
              enabled: isAfterHoursRef.current,
              x01: nextSpot.x01,
              y01: nextSpot.y01,
              beamX01: beamAnchor.beamX01,
              blackout01: nextBlackout,
            },
          })
        );
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      const tapeEl = document.getElementById('zone-tape');
      if (tapeEl) {
        tapeEl.style.opacity = '';
      }
      const tapeInnerEl = document.getElementById('zone-tape-inner');
      if (tapeInnerEl) {
        tapeInnerEl.style.transform = '';
      }
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'mouse') return;
    const vw = window.innerWidth || 1;
    const vh = window.innerHeight || 1;
    pointerInsideRef.current = true;
    spotTargetRef.current = {
      x01: e.clientX / vw,
      y01: e.clientY / vh,
    };
  };

  const handlePointerLeave = () => {
    pointerInsideRef.current = false;
    spotTargetRef.current = {
      x01: beamXRef.current,
      y01: RESTING_SPOTLIGHT.y01,
    };
  };

  const upperChars = letters.length >= 7 ? letters : Array.from(userName.toUpperCase());

  return (
    <>
      {/* Full-Viewport Seamless Scroll-Driven Dark Backdrop Veil (ZERO horizontal seam from Zone 5 -> Footer) */}
      <div
        id="footer-blackout-veil"
        ref={veilRef}
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none z-[5] overflow-hidden"
        style={{
          opacity: 0,
          visibility: 'hidden',
          background:
            'radial-gradient(ellipse 125% 98% at 50% 48%, #100908 0%, #070505 62%, #020202 100%)',
        }}
      />

      {/* Completely Transparent Footer Section on z-[19] (floats cleanly above Zone 5 z-[18] — spotlight NEVER clipped!) */}
      <footer
        id="zone-footer"
        ref={footerRef}
        data-after-hours={isAfterHours ? 'true' : 'false'}
        data-blackout="0.00"
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        aria-label="尾屏：渐变暗场聚光灯谢幕与极简联系区"
        className={`relative z-[19] w-full bg-transparent overflow-hidden transition-colors duration-500 ${
          isAfterHours ? 'text-[#FFF6F0]' : 'text-[#4A342E]'
        }`}
        style={
          {
            '--footer-beam-x': isMobileViewport ? '50%' : '28.5%',
            '--footer-floor-y': isMobileViewport ? '42%' : '76%',
            '--footer-halo-y': isMobileViewport ? '26%' : '52%',
            '--footer-editorial-x': isMobileViewport ? '50%' : '74%',
            '--footer-editorial-y': isMobileViewport ? '76%' : '56%',
            '--footer-spot-x': isMobileViewport ? '50%' : '28.5%',
            '--footer-spot-y': isMobileViewport ? '26%' : '44%',
          } as React.CSSProperties
        }
      >
        {/* Full-Bleed Footer-Local Volumetric Museum Spotlight Rig (100% inset-0, 4-edge feathered, zero clipping on any screen!) */}
        <div
          ref={coneRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 will-change-[opacity]"
          style={{
            opacity: 0,
            maskImage:
              'linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.5) 5%, #000 14%, #000 90%, transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.5) 5%, #000 14%, #000 90%, transparent 100%)',
          }}
        >
          {/* 1. Soft Overhead Volumetric Beam Cone — 2D radial-feathered on all four edges (top/left/right/bottom) so ZERO seam ever shows */}
          <div
            className="absolute inset-0"
            style={{
              background: isMobileViewport
                ? 'conic-gradient(from 0deg at var(--footer-beam-x, 50%) -8%, transparent 152deg, rgba(255, 214, 174, 0.04) 160deg, rgba(255, 228, 194, 0.14) 170deg, rgba(255, 242, 218, 0.24) 180deg, rgba(255, 228, 194, 0.14) 190deg, rgba(255, 214, 174, 0.04) 200deg, transparent 208deg)'
                : 'conic-gradient(from 0deg at var(--footer-beam-x, 28.5%) -8%, transparent 146deg, rgba(255, 214, 174, 0.05) 156deg, rgba(255, 228, 194, 0.16) 168deg, rgba(255, 242, 218, 0.28) 180deg, rgba(255, 228, 194, 0.16) 192deg, rgba(255, 214, 174, 0.05) 204deg, transparent 214deg)',
              maskImage: isMobileViewport
                ? 'radial-gradient(ellipse 90% 52% at var(--footer-beam-x, 50%) 18%, #000 0%, rgba(0,0,0,0.85) 38%, rgba(0,0,0,0.28) 70%, transparent 96%)'
                : 'radial-gradient(ellipse 64% 86% at var(--footer-beam-x, 28.5%) 16%, #000 0%, rgba(0,0,0,0.84) 40%, rgba(0,0,0,0.24) 74%, transparent 98%)',
              WebkitMaskImage: isMobileViewport
                ? 'radial-gradient(ellipse 90% 52% at var(--footer-beam-x, 50%) 18%, #000 0%, rgba(0,0,0,0.85) 38%, rgba(0,0,0,0.28) 70%, transparent 96%)'
                : 'radial-gradient(ellipse 64% 86% at var(--footer-beam-x, 28.5%) 16%, #000 0%, rgba(0,0,0,0.84) 40%, rgba(0,0,0,0.24) 74%, transparent 98%)',
            }}
          />

          {/* 2. Inner Golden Core Beam for warm Parisian theatre depth */}
          <div
            className="absolute inset-0"
            style={{
              background: isMobileViewport
                ? 'conic-gradient(from 0deg at var(--footer-beam-x, 50%) -8%, transparent 166deg, rgba(255, 238, 214, 0.12) 174deg, rgba(255, 250, 236, 0.26) 180deg, rgba(255, 238, 214, 0.12) 186deg, transparent 194deg)'
                : 'conic-gradient(from 0deg at var(--footer-beam-x, 28.5%) -8%, transparent 162deg, rgba(255, 238, 214, 0.12) 171deg, rgba(255, 250, 236, 0.28) 180deg, rgba(255, 238, 214, 0.12) 189deg, transparent 198deg)',
              maskImage: isMobileViewport
                ? 'radial-gradient(ellipse 68% 42% at var(--footer-beam-x, 50%) 16%, #000 0%, rgba(0,0,0,0.72) 44%, transparent 94%)'
                : 'radial-gradient(ellipse 44% 78% at var(--footer-beam-x, 28.5%) 14%, #000 0%, rgba(0,0,0,0.68) 46%, transparent 96%)',
              WebkitMaskImage: isMobileViewport
                ? 'radial-gradient(ellipse 68% 42% at var(--footer-beam-x, 50%) 16%, #000 0%, rgba(0,0,0,0.72) 44%, transparent 94%)'
                : 'radial-gradient(ellipse 44% 78% at var(--footer-beam-x, 28.5%) 14%, #000 0%, rgba(0,0,0,0.68) 46%, transparent 96%)',
            }}
          />

          {/* 3. Seamless Atmospheric Stage Halo behind 3D MYUNAME + Floor Specular Pool + Rose-Gold Editorial Bounce */}
          <div
            className="absolute inset-0"
            style={{
              background: isMobileViewport
                ? 'radial-gradient(ellipse 78% 28% at var(--footer-beam-x, 50%) var(--footer-halo-y, 26%), rgba(255, 224, 184, 0.20) 0%, rgba(255, 190, 148, 0.08) 46%, transparent 82%), radial-gradient(ellipse 68% 11% at var(--footer-beam-x, 50%) var(--footer-floor-y, 42%), rgba(255, 224, 180, 0.30) 0%, rgba(255, 178, 142, 0.10) 50%, transparent 82%), radial-gradient(ellipse 84% 26% at var(--footer-editorial-x, 50%) var(--footer-editorial-y, 76%), rgba(255, 166, 156, 0.09) 0%, transparent 76%)'
                : 'radial-gradient(ellipse 36% 42% at var(--footer-beam-x, 28.5%) var(--footer-halo-y, 52%), rgba(255, 222, 182, 0.18) 0%, rgba(255, 186, 146, 0.07) 48%, transparent 80%), radial-gradient(ellipse 34% 18% at var(--footer-beam-x, 28.5%) var(--footer-floor-y, 76%), rgba(255, 208, 164, 0.28) 0%, rgba(255, 168, 128, 0.09) 48%, transparent 78%), radial-gradient(ellipse 38% 50% at var(--footer-editorial-x, 74%) var(--footer-editorial-y, 56%), rgba(255, 166, 152, 0.09) 0%, transparent 74%)',
            }}
          />

          {/* 4. Soft Feathered Upper Lamp Canopy Bloom (fades to 0 at top edge — zero horizontal cut line!) */}
          <div
            className="absolute inset-0"
            style={{
              background: isMobileViewport
                ? 'radial-gradient(ellipse 46% 12% at var(--footer-beam-x, 50%) 8%, rgba(255, 244, 220, 0.34) 0%, rgba(255, 218, 174, 0.12) 48%, transparent 82%)'
                : 'radial-gradient(ellipse 24% 16% at var(--footer-beam-x, 28.5%) 6%, rgba(255, 244, 220, 0.38) 0%, rgba(255, 218, 174, 0.14) 46%, transparent 82%)',
            }}
          />
        </div>

        {/* Desktop-only Interactive Mouse Follow-Spotlight (never freezes on mobile touch) */}
        <div
          ref={cursorSpotRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0"
          style={{
            opacity: 0,
            background:
              'radial-gradient(560px circle at var(--footer-spot-x, 28.5%) var(--footer-spot-y, 44%), rgba(255, 224, 188, 0.16) 0%, rgba(228, 107, 120, 0.06) 38%, transparent 72%)',
          }}
        />

        <div className="relative z-10 max-w-7xl mx-auto px-gutter-md md:px-gutter-xl pt-32 pb-20 md:pt-36 md:pb-28 min-h-[92vh] flex items-center">
          <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-end">
            {/* LEFT HALF: Nocturnal Gallery Spotlight Stage & Illuminated Biscuit Pedestal */}
            <div className="lg:col-span-6 flex flex-col items-center justify-end">
              <div
                id="collector-bin"
                ref={binRef}
                className="relative w-full min-h-[290px] sm:min-h-[340px] md:min-h-[450px] flex flex-col items-center justify-end pb-3 overflow-visible"
              >

                {/* Reduced-motion accessible pyramid stack fallback */}
                <div className="hidden motion-reduce:flex relative z-10 flex-col items-center gap-1 mb-3">
                  <span className="font-headline font-bold text-3xl -rotate-3 text-[#E7BE7D]">
                    {upperChars[6] ?? 'E'}
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="font-headline font-bold text-3xl rotate-6 text-[#E46B78]">
                      {upperChars[4] ?? 'A'}
                    </span>
                    <span className="font-headline font-bold text-3xl text-[#F9ECDA] -rotate-6">
                      {upperChars[5] ?? 'M'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    {upperChars.slice(0, 4).map((ch, idx) => (
                      <span
                        key={`reduced-stack-${idx}`}
                        className={`font-headline font-bold text-3xl ${
                          idx === 2
                            ? 'text-[#E9BE78]'
                            : idx === 1
                              ? 'text-[#FBF0DF]'
                              : 'text-[#E5BC7C]'
                        }`}
                      >
                        {ch}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Mobile (<768px): Local embedded Three.js 3D pyramid canvas locked on same compositor layer as gold blade */}
                {isMobileViewport && <MobileFooterPyramid3D userName={userName} />}

                {/* Option A: Razor-Thin Champagne-Gold Horizon Light Blade + Dark Mirror Reflection Pool */}
                <div
                  id="footer-pedestal-wrap"
                  className="relative z-10 w-[94%] max-w-[490px] flex flex-col items-center will-change-transform motion-reduce:opacity-100 motion-reduce:transform-none"
                >
                  {/* Top edge of #stack-pedestal-platform is the exact physics floor for 3D MYUNAME letters */}
                  <div
                    id="stack-pedestal-platform"
                    ref={pedestalRef}
                    aria-hidden="true"
                    className="relative w-full h-10 flex flex-col items-center justify-start overflow-visible"
                  >
                    {/* 1.5px Razor Champagne-Gold Horizon Light Blade (draws outward scaleX 0 -> 1 on scroll) */}
                    <div
                      id="footer-blade-core"
                      className="w-full h-[1.5px] origin-center will-change-transform motion-reduce:!transform-none"
                      style={{
                        background:
                          'linear-gradient(90deg, rgba(255,230,194,0) 0%, rgba(255,222,180,0.62) 18%, rgba(255,248,234,0.98) 50%, rgba(255,222,180,0.62) 82%, rgba(255,230,194,0) 100%)',
                        boxShadow:
                          '0 0 18px 2px rgba(255, 224, 182, 0.58), 0 0 42px 6px rgba(255, 186, 144, 0.22)',
                      }}
                    />

                    {/* Expanding Champagne-Gold Touchdown Shimmer Ripples triggered when letters kiss the blade */}
                    {bladeRipples.map((r) => (
                      <React.Fragment key={r.id}>
                        <span
                          className="blade-ripple-line pointer-events-none absolute -top-[1px] h-[3px] w-36 -translate-x-1/2 rounded-full"
                          style={{
                            left: `${(r.x01 * 100).toFixed(1)}%`,
                            opacity: r.intensity,
                            background:
                              'linear-gradient(90deg, transparent 0%, rgba(255,248,230,0.95) 50%, transparent 100%)',
                            boxShadow: '0 0 22px 4px rgba(255, 224, 174, 0.72)',
                          }}
                        />
                        <span
                          className="blade-ripple-ring pointer-events-none absolute -top-2 h-5 w-24 -translate-x-1/2 rounded-full"
                          style={{
                            left: `${(r.x01 * 100).toFixed(1)}%`,
                            border: '1px solid rgba(255, 236, 200, 0.7)',
                            boxShadow: '0 0 16px rgba(255, 212, 160, 0.4)',
                          }}
                        />
                      </React.Fragment>
                    ))}

                    {/* Fine specular mirror reflection pool softly blooming beneath the blade (blur-free radial fade) */}
                    <div
                      id="footer-blade-glow"
                      className="w-[92%] h-10 -mt-[1px] pointer-events-none will-change-transform motion-reduce:!opacity-100"
                      style={{
                        background:
                          'radial-gradient(ellipse 52% 88% at 50% 0%, rgba(255, 228, 192, 0.24) 0%, rgba(255, 180, 148, 0.08) 44%, rgba(10, 6, 5, 0) 86%)',
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* RIGHT HALF: Nocturnal Couture Spotlight-Reactive Typography + Masked Curtain Entrance */}
            <div
              id="footer-contact-panel"
              className="lg:col-span-6 flex flex-col justify-end gap-7 text-left pb-4 lg:pl-6"
            >
              {/* Curtain 0: Eyebrow */}
              <div className="overflow-hidden py-0.5">
                <span
                  data-footer-curtain="0"
                  data-design-text-token="mono-sm"
                  className="footer-curtain-item block font-mono text-[11px] tracking-[0.24em] uppercase will-change-transform motion-reduce:!opacity-100 motion-reduce:!transform-none text-[#C8ABA0]"
                >
                  06 · AFTER HOURS · SPOTLIGHT
                </span>
              </div>

              {/* Curtains 1 & 2: Couture Mixed Hairline Outline + Monumental Live Spotlight Metallic Italic */}
              <h2
                data-design-text-token="display-xl"
                className="flex flex-col select-none"
              >
                <span className="overflow-hidden py-1 -my-1">
                  <span
                    data-footer-curtain="1"
                    className="footer-curtain-item flex items-center gap-4 md:gap-5 tracking-[0.14em] will-change-transform motion-reduce:!opacity-100 motion-reduce:!transform-none"
                  >
                    <span className="footer-couture-outline font-headline font-bold uppercase text-[clamp(1.7rem,3.2vw,3.05rem)] leading-[1.06] whitespace-nowrap">
                      LET&apos;S MAKE IT
                    </span>
                    <span
                      aria-hidden="true"
                      className="hidden sm:block h-[1px] flex-1 max-w-[140px]"
                      style={{
                        background:
                          'linear-gradient(90deg, rgba(255,224,188,0.68) 0%, rgba(255,159,169,0.22) 70%, transparent 100%)',
                      }}
                    />
                  </span>
                </span>

                <span className="overflow-hidden pt-2 pb-4 -mb-4">
                  <span
                    ref={heroSpotlightTextRef}
                    data-footer-curtain="2"
                    data-spotlight-hero="true"
                    className="footer-curtain-item footer-spotlight-metallic block font-headline italic font-semibold uppercase text-[clamp(4.4rem,9.4vw,8.6rem)] leading-[0.88] tracking-[-0.032em] pr-[0.08em] will-change-transform motion-reduce:!opacity-100 motion-reduce:!transform-none"
                  >
                    SWEET.
                  </span>
                </span>
              </h2>

              {/* Curtain 3: Spotlight-Reactive Email Link */}
              <div className="overflow-hidden pt-3 pb-1">
                <div
                  data-footer-curtain="3"
                  className="footer-curtain-item flex flex-wrap items-baseline gap-4 will-change-transform motion-reduce:!opacity-100 motion-reduce:!transform-none"
                >
                  <a
                    ref={emailLinkRef}
                    href={`mailto:${CONTACT_EMAIL}`}
                    data-cursor-label="MAIL"
                    className="group relative inline-block font-headline italic font-semibold text-[clamp(1.7rem,3vw,2.65rem)] leading-tight tracking-[-0.018em] transition-[letter-spacing] duration-300 hover:tracking-[0.01em] pb-2"
                  >
                    <span className="footer-email-spotlight">{CONTACT_EMAIL}</span>
                    <span
                      className="absolute left-0 right-0 bottom-0 h-[1px] transition-opacity duration-300 opacity-65 group-hover:opacity-100"
                      style={{
                        background:
                          'radial-gradient(150px circle at var(--mail-spot-x, 32%) 50%, rgba(255,248,230,1) 0%, rgba(255,168,176,0.72) 48%, rgba(255,228,196,0.16) 100%)',
                      }}
                    />
                  </a>
                </div>
              </div>

              {/* Curtain 4: Minimalist Links + Colophon */}
              <div className="overflow-hidden pt-1">
                <div
                  data-footer-curtain="4"
                  className="footer-curtain-item flex flex-wrap items-center gap-x-6 gap-y-2.5 pt-5 border-t border-[#FFE6D4]/15 will-change-transform motion-reduce:!opacity-100 motion-reduce:!transform-none"
                >
                  <a
                    href="https://github.com/myuname"
                    target="_blank"
                    rel="noopener noreferrer"
                    data-cursor-label="OPEN"
                    className="kinetic-roll font-mono text-[11px] font-bold tracking-[0.14em] transition-colors whitespace-nowrap shrink-0 text-[#F5E7DF] hover:text-[#FF9AA6]"
                  >
                    <span className="kinetic-roll-inner" data-hover="GITHUB ↗">
                      GITHUB ↗
                    </span>
                  </a>

                  <button
                    type="button"
                    data-cursor-label="PING"
                    onClick={onOpenContact}
                    className="kinetic-roll font-mono text-[11px] font-bold tracking-[0.14em] transition-colors cursor-pointer whitespace-nowrap shrink-0 text-[#FF9AA6] hover:text-[#FFF6F0]"
                  >
                    <span className="kinetic-roll-inner" data-hover="WRITE A NOTE →">
                      WRITE A NOTE →
                    </span>
                  </button>

                  <span className="ml-auto font-mono text-[11px] tracking-[0.12em] whitespace-nowrap text-[#A88C82]">
                    {userName} · 2026
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </footer>
    </>
  );
};
