import React, { useEffect, useRef, useState } from 'react';
import { SELECTED_WORKS, WorkItem } from '../data/portfolioData';
import {
  OrbitalCarouselState,
  computeDepthWallEntrance,
  computeOrbitalCarouselPoses,
  getNearestOrbitalIndex,
  shortestOrbitalAngleForIndex,
  stepOrbitalCarouselAngle,
} from '../utils/orbitalCarousel';
import { OvenPreheatState } from '../utils/vitrineLab';
import { OvenTeaserStage, VitrineToyStage } from './VitrineToys';

interface KineticGalleryZoneProps {
  onSelectWork: (work: WorkItem, originRect?: DOMRect) => void;
  preheatMap: Record<string, OvenPreheatState>;
  onNudgeOven: (workIndex: string) => void;
}

interface FilmAtmospherePalette {
  /** Primary floating radial aura behind the focal glass plane */
  primaryAura: string;
  /** Secondary counter-weighted tint for editorial atmospheric depth */
  secondaryAura: string;
  /** Color-harmonized shadow tint beneath the front levitating video */
  shadowRgba: string;
  /** Accent color for the active film index numeral */
  accentHex: string;
}

const FILM_AURAS: Record<string, FilmAtmospherePalette> = {
  '01': {
    // Cloud Patisserie — Peach cloud blush + sunlit Parisian morning sky
    primaryAura:
      'radial-gradient(ellipse 60% 54% at 48% 48%, rgba(255, 174, 168, 0.50) 0%, rgba(255, 210, 188, 0.25) 45%, rgba(255, 248, 243, 0) 76%)',
    secondaryAura:
      'radial-gradient(ellipse 46% 42% at 62% 38%, rgba(186, 220, 246, 0.34) 0%, rgba(255, 248, 243, 0) 72%)',
    shadowRgba: 'rgba(186, 112, 102, 0.36)',
    accentHex: '#E46B78',
  },
  '02': {
    // Mille-Feuille — Caramelized pastry butter-gold + roasted vanilla bean warmth
    primaryAura:
      'radial-gradient(ellipse 62% 54% at 50% 50%, rgba(235, 170, 96, 0.52) 0%, rgba(186, 118, 66, 0.22) 46%, rgba(255, 248, 243, 0) 76%)',
    secondaryAura:
      'radial-gradient(ellipse 48% 42% at 36% 58%, rgba(74, 48, 36, 0.16) 0%, rgba(255, 248, 243, 0) 70%)',
    shadowRgba: 'rgba(92, 56, 32, 0.40)',
    accentHex: '#C97B3A',
  },
  '03': {
    // Crème Brûlée — Molten torch-amber flame + spun caramel glass
    primaryAura:
      'radial-gradient(ellipse 62% 54% at 52% 48%, rgba(250, 168, 62, 0.54) 0%, rgba(232, 114, 68, 0.22) 46%, rgba(255, 248, 243, 0) 76%)',
    secondaryAura:
      'radial-gradient(ellipse 44% 40% at 38% 40%, rgba(255, 222, 142, 0.38) 0%, rgba(255, 248, 243, 0) 72%)',
    shadowRgba: 'rgba(156, 82, 28, 0.38)',
    accentHex: '#D8772E',
  },
  '04': {
    // Gold Leaf — Ruby raspberry mirror-glaze + 24K champagne gold glow
    primaryAura:
      'radial-gradient(ellipse 60% 52% at 48% 50%, rgba(204, 58, 84, 0.38) 0%, rgba(238, 190, 108, 0.26) 48%, rgba(255, 248, 243, 0) 78%)',
    secondaryAura:
      'radial-gradient(ellipse 46% 42% at 62% 40%, rgba(246, 206, 122, 0.42) 0%, rgba(255, 248, 243, 0) 72%)',
    shadowRgba: 'rgba(136, 32, 48, 0.38)',
    accentHex: '#C73E54',
  },
  '05': {
    // Attitude Reel — Terracotta rose-velvet + warm satin ribbon
    primaryAura:
      'radial-gradient(ellipse 60% 54% at 50% 48%, rgba(220, 112, 106, 0.46) 0%, rgba(255, 206, 182, 0.28) 46%, rgba(255, 248, 243, 0) 76%)',
    secondaryAura:
      'radial-gradient(ellipse 46% 42% at 38% 56%, rgba(168, 82, 74, 0.20) 0%, rgba(255, 248, 243, 0) 72%)',
    shadowRgba: 'rgba(138, 66, 62, 0.36)',
    accentHex: '#D9646B',
  },
};

export const KineticGalleryZone: React.FC<KineticGalleryZoneProps> = ({
  onSelectWork,
  preheatMap,
  onNudgeOven,
}) => {
  const [activeIdx, setActiveIdx] = useState<number>(0);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const sectionRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const auraParallaxRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const glintRefs = useRef<Array<HTMLDivElement | null>>([]);
  const activeIdxRef = useRef<number>(0);

  // Smoothly damped scroll-driven entrance progress (0 -> 1)
  const entranceRef = useRef<number>(0);

  // Smoothly damped pointer coordinates [-1..1] for magnetic 3D tilt & aura drift
  const pointerTargetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const pointerSmoothRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const orbitRef = useRef<OrbitalCarouselState>({
    angleRad: 0,
    velocityRad: 0,
    targetAngleRad: null,
    isDragging: false,
  });

  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    lastX: number;
    lastTime: number;
    didDrag: boolean;
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    lastX: 0,
    lastTime: 0,
    didDrag: false,
  });

  const itemCount = SELECTED_WORKS.length;

  const spinToIndex = (targetIdx: number) => {
    const wrapped = ((targetIdx % itemCount) + itemCount) % itemCount;
    const nextTarget = shortestOrbitalAngleForIndex(
      orbitRef.current.angleRad,
      wrapped,
      itemCount
    );
    orbitRef.current = {
      ...orbitRef.current,
      targetAngleRad: nextTarget,
      velocityRad: 0,
      isDragging: false,
    };
    activeIdxRef.current = wrapped;
    setActiveIdx(wrapped);
  };

  // Continuous 60fps Spatial Depth-of-Field Floating Gallery loop
  // Drives: scroll unfold entrance, zero-G organic levitation, optical bokeh focus pull,
  // drag velocity momentum lean, magnetic front-card 3D tilt, and ambient aura parallax.
  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastTime = performance.now();
    const startTime = lastTime;

    const applyPoses = (now: number, dt: number) => {
      const elapsedSec = (now - startTime) * 0.001;
      const stageW = stageRef.current?.clientWidth || window.innerWidth || 1280;
      const vh = window.innerHeight || 900;

      // 1. Scroll-driven staggered 3D unfold entrance progress
      let targetEntrance = 1;
      if (sectionRef.current && !prefersReducedMotion) {
        const rect = sectionRef.current.getBoundingClientRect();
        targetEntrance = Math.max(0, Math.min(1, (vh * 0.98 - rect.top) / (vh * 0.78)));
      }
      entranceRef.current +=
        (targetEntrance - entranceRef.current) * (1 - Math.exp(-8.5 * dt));
      if (Math.abs(targetEntrance - entranceRef.current) < 0.002) {
        entranceRef.current = targetEntrance;
      }

      // 2. Smooth pointer coordinates for magnetic 3D tilt & ambient aura drift
      const pSmooth = pointerSmoothRef.current;
      const pTarget = pointerTargetRef.current;
      const pDamp = 1 - Math.exp(-6.5 * dt);
      pSmooth.x += (pTarget.x - pSmooth.x) * pDamp;
      pSmooth.y += (pTarget.y - pSmooth.y) * pDamp;

      if (auraParallaxRef.current && !prefersReducedMotion) {
        const ax = (pSmooth.x * 26).toFixed(1);
        const ay = (pSmooth.y * 16).toFixed(1);
        auraParallaxRef.current.style.transform = `translate3d(${ax}px, ${ay}px, 0)`;
      }

      // 3. Evaluate spatial depth-of-field poses for all 5 glass planes
      const angleRad = orbitRef.current.angleRad;
      const poses = computeOrbitalCarouselPoses(angleRad, itemCount, stageW);
      const velocityLeanDeg = prefersReducedMotion
        ? 0
        : Math.max(-8.5, Math.min(8.5, orbitRef.current.velocityRad * 2.4));

      for (let i = 0; i < poses.length; i++) {
        const el = cardRefs.current[i];
        const p = poses[i];
        if (!el) continue;

        const unfold = prefersReducedMotion
          ? { translateYPx: 0, rotateXDeg: 0, extraBlurPx: 0, scaleMult: 1, opacityMult: 1 }
          : computeDepthWallEntrance(entranceRef.current, p.frontFactor);

        // Organic zero-gravity floating breath unique to each glass plane
        const floatY = prefersReducedMotion
          ? 0
          : Math.sin(elapsedSec * 1.15 + i * 1.38) * (4.5 + p.frontFactor * 2.5);
        const floatRoll = prefersReducedMotion
          ? 0
          : Math.sin(elapsedSec * 0.82 + i * 1.95) * 0.52;

        // Magnetic 3D pointer tilt focused smoothly onto the front hero film
        const tiltWeight = p.frontFactor > 0.85 ? (p.frontFactor - 0.85) / 0.15 : 0;
        const pointerRotY = prefersReducedMotion ? 0 : pSmooth.x * 4.8 * tiltWeight;
        const pointerRotX = prefersReducedMotion ? 0 : -pSmooth.y * 3.4 * tiltWeight;

        const totalY = p.yPx + unfold.translateYPx + floatY;
        const totalRotX = unfold.rotateXDeg + pointerRotX;
        const totalRotY = p.rotateYDeg + velocityLeanDeg + pointerRotY;
        const totalRotZ = p.rotateZDeg + floatRoll;
        const totalScale = p.scale * unfold.scaleMult;
        const totalOpacity = p.opacity * unfold.opacityMult;
        const totalBlur = p.blurPx + unfold.extraBlurPx;

        el.style.transform = `translate3d(-50%, -50%, 0) translate3d(${p.xPx.toFixed(1)}px, ${totalY.toFixed(1)}px, ${p.zPx.toFixed(1)}px) rotateX(${totalRotX.toFixed(2)}deg) rotateY(${totalRotY.toFixed(2)}deg) rotateZ(${totalRotZ.toFixed(2)}deg) scale(${totalScale.toFixed(4)})`;
        el.style.opacity = totalOpacity.toFixed(3);
        el.style.zIndex = String(p.zIndex);
        el.style.filter =
          totalBlur > 0.12 || p.brightness < 0.995
            ? `blur(${totalBlur.toFixed(2)}px) brightness(${p.brightness})`
            : 'none';

        const glintEl = glintRefs.current[i];
        if (glintEl) {
          if (tiltWeight > 0.05) {
            const gx = (50 + pSmooth.x * 36).toFixed(1);
            const gy = (50 + pSmooth.y * 36).toFixed(1);
            glintEl.style.opacity = (0.38 * tiltWeight).toFixed(3);
            glintEl.style.background = `radial-gradient(360px circle at ${gx}% ${gy}%, rgba(255, 252, 246, 0.24) 0%, rgba(255, 232, 210, 0.06) 40%, transparent 72%)`;
          } else {
            glintEl.style.opacity = '0';
          }
        }
      }

      const nearest =
        orbitRef.current.targetAngleRad !== null
          ? getNearestOrbitalIndex(orbitRef.current.targetAngleRad, itemCount)
          : getNearestOrbitalIndex(angleRad, itemCount);
      if (nearest !== activeIdxRef.current) {
        activeIdxRef.current = nearest;
        setActiveIdx(nearest);
      }
    };

    applyPoses(lastTime, 0.016);

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;

      if (prefersReducedMotion && orbitRef.current.targetAngleRad !== null) {
        orbitRef.current = {
          angleRad: orbitRef.current.targetAngleRad,
          velocityRad: 0,
          targetAngleRad: null,
          isDragging: false,
        };
      } else {
        orbitRef.current = stepOrbitalCarouselAngle(orbitRef.current, dt, itemCount);
      }

      applyPoses(now, dt);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [itemCount]);

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement)?.closest?.('[data-orbital-interactive="true"]')) {
      return;
    }
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      lastX: e.clientX,
      lastTime: performance.now(),
      didDrag: false,
    };
    orbitRef.current = {
      ...orbitRef.current,
      isDragging: false,
      targetAngleRad: null,
      velocityRad: 0,
    };
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    // Update normalized pointer coordinates for magnetic 3D tilt & aura drift
    const stageRect = stageRef.current?.getBoundingClientRect();
    if (stageRect && stageRect.width > 0 && stageRect.height > 0) {
      const nx = ((e.clientX - stageRect.left) / stageRect.width) * 2 - 1;
      const ny = ((e.clientY - stageRect.top) / stageRect.height) * 2 - 1;
      pointerTargetRef.current = {
        x: Math.max(-1, Math.min(1, nx)),
        y: Math.max(-1, Math.min(1, ny)),
      };
    }

    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;

    const now = performance.now();
    const dx = e.clientX - d.lastX;
    const dt = Math.max(0.006, (now - d.lastTime) / 1000);

    if (!d.didDrag && Math.abs(e.clientX - d.startX) > 6) {
      d.didDrag = true;
      orbitRef.current.isDragging = true;
      if (!isDragging) setIsDragging(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic events
      }
    }

    if (!d.didDrag) return;

    const stageW = Math.max(360, stageRef.current?.clientWidth || 1000);
    const deltaRad = (-dx / stageW) * Math.PI * 1.65;
    orbitRef.current.angleRad += deltaRad;
    orbitRef.current.velocityRad = Math.max(-7, Math.min(7, deltaRad / dt));

    d.lastX = e.clientX;
    d.lastTime = now;
  };

  const handleStagePointerLeave = () => {
    pointerTargetRef.current = { x: 0, y: 0 };
  };

  const endStageDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    d.active = false;
    orbitRef.current.isDragging = false;
    if (isDragging) setIsDragging(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
  };

  const handleCardClick = (idx: number, work: WorkItem) => {
    if (dragRef.current.didDrag) {
      dragRef.current.didDrag = false;
      return;
    }
    if (idx !== activeIdxRef.current) {
      spinToIndex(idx);
      return;
    }
    onSelectWork(work, cardRefs.current[idx]?.getBoundingClientRect());
  };

  const handleStageKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      spinToIndex(activeIdxRef.current + 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      spinToIndex(activeIdxRef.current - 1);
    }
  };

  const activeWork = SELECTED_WORKS[activeIdx] ?? SELECTED_WORKS[0];
  const activeAura = FILM_AURAS[activeWork.index] ?? FILM_AURAS['01'];

  const renderPureGlassMedia = (work: WorkItem, isFront: boolean) => {
    const preheat: OvenPreheatState = preheatMap[work.index] ?? {
      nudges: 0,
      userNudged: false,
    };

    if (work.kind === 'cinema-film' && work.videoSrc) {
      return (
        <video
          src={work.videoSrc}
          autoPlay
          loop
          muted
          playsInline
          preload={isFront ? 'auto' : 'metadata'}
          aria-label={work.imageAlt || work.title}
          className="w-full h-full object-cover"
        />
      );
    }

    if (work.kind === 'vitrine-toy' && work.toyKind) {
      return (
        <div
          className="relative w-full h-full"
          data-orbital-interactive={isFront ? 'true' : undefined}
        >
          <VitrineToyStage toyKind={work.toyKind} />
        </div>
      );
    }

    return (
      <div
        className="relative w-full h-full"
        data-orbital-interactive={isFront ? 'true' : undefined}
      >
        <OvenTeaserStage
          work={work}
          preheatState={preheat}
          onNudge={() => onNudgeOven(work.index)}
        />
      </div>
    );
  };

  return (
    <section
      id="zone-tape"
      ref={sectionRef}
      data-active-study={activeWork.index}
      aria-label="第四屏：氛围光晕与景深漂浮影墙"
      className="relative z-10 w-full h-[100svh] min-h-[620px] overflow-hidden bg-transparent"
    >
      <div
        id="zone-tape-inner"
        className="relative z-10 w-full h-full mx-auto will-change-transform origin-top"
      >
        {/* Layer 0: Per-Film Living Atmospheric Ambient Aura (cross-fades smoothly + drifts with pointer) */}
        <div
          ref={auraParallaxRef}
          aria-hidden="true"
          data-ambient-aura={activeWork.index}
          className="pointer-events-none absolute -inset-12 z-0 will-change-transform"
        >
          {SELECTED_WORKS.map((work) => {
            const aura = FILM_AURAS[work.index] ?? FILM_AURAS['01'];
            const isCurrent = work.index === activeWork.index;
            return (
              <div
                key={`ambient-aura-${work.index}`}
                className={`absolute inset-0 transition-opacity duration-[950ms] ease-out ${
                  isCurrent ? 'opacity-100' : 'opacity-0'
                }`}
              >
                <div
                  className="absolute inset-0"
                  style={{ background: aura.primaryAura }}
                />
                <div
                  className="absolute inset-0"
                  style={{ background: aura.secondaryAura }}
                />
              </div>
            );
          })}
        </div>

        {/* Whisper-quiet top museum index frame — generous airy negative space below */}
        <div className="pointer-events-none absolute inset-x-0 top-[3.6vh] z-30 px-[4.5vw] flex items-center justify-between font-mono text-[11px] tracking-[0.22em] uppercase text-[#876960]">
          <span data-design-text-token="mono-sm">04 · SELECTED WORKS</span>
          <span className="tabular-nums">
            <strong className="text-[#4A342E] font-bold">{activeWork.index}</strong> /{' '}
            {String(SELECTED_WORKS.length).padStart(2, '0')}
          </span>
        </div>

        {/* Layer 1: Spatial Depth-of-Field Floating Glass Cinema Stage */}
        <div
          id="lusion-gallery-stage"
          ref={stageRef}
          tabIndex={0}
          role="region"
          aria-label="景深漂浮影墙：支持左右拖拽、点击侧边画幅或方向键切换"
          data-cursor-label={isDragging ? 'DRIFT' : 'WATCH'}
          onPointerDown={handleStagePointerDown}
          onPointerMove={handleStagePointerMove}
          onPointerLeave={handleStagePointerLeave}
          onPointerUp={endStageDrag}
          onPointerCancel={endStageDrag}
          onKeyDown={handleStageKeyDown}
          className="relative z-20 w-full h-full select-none cursor-grab active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#E46B78]/60"
          style={{ perspective: '1480px', touchAction: 'pan-y' }}
        >
          {/* 5 Pure, Uncluttered Levitating 1080p Glass Film Panes */}
          <div
            className="relative w-full h-full"
            style={{ transformStyle: 'preserve-3d' }}
          >
            {SELECTED_WORKS.map((work, idx) => {
              const isFront = idx === activeIdx;
              const palette = FILM_AURAS[work.index] ?? FILM_AURAS['01'];

              return (
                <div
                  key={work.index}
                  ref={(el) => {
                    cardRefs.current[idx] = el;
                  }}
                  id={`orbital-card-${work.index}`}
                  data-lusion-index={work.index}
                  data-orbital-front={isFront ? 'true' : 'false'}
                  data-cursor-label={isFront ? 'WATCH' : 'FOCUS'}
                  onClick={() => handleCardClick(idx, work)}
                  style={{
                    transform: 'translate3d(-50%, -50%, 0)',
                    transformStyle: 'preserve-3d',
                  }}
                  className="absolute top-[47%] left-1/2 w-[min(82vw,650px,calc(50vh*16/10))] aspect-[16/10] will-change-transform cursor-pointer"
                >
                  <div
                    className={`relative w-full h-full rounded-[22px] overflow-hidden transition-[box-shadow] duration-700 ${
                      isFront
                        ? 'ring-1 ring-white/75'
                        : 'ring-1 ring-[#4A342E]/10'
                    }`}
                    style={{
                      backgroundColor: work.bgHex,
                      boxShadow: isFront
                        ? `0 44px 96px -22px ${palette.shadowRgba}, 0 12px 32px -12px rgba(42, 24, 18, 0.24)`
                        : '0 24px 54px -22px rgba(74, 52, 46, 0.20)',
                    }}
                  >
                    {/* 100% Pure Frameless 1080p Patisserie Film — ZERO Corner Badges */}
                    {renderPureGlassMedia(work, isFront)}

                    {/* Live Cursor Specular Glass Glint on Front Focal Pane */}
                    <div
                      ref={(el) => {
                        glintRefs.current[idx] = el;
                      }}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 z-10 transition-opacity duration-300"
                      style={{ opacity: 0 }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Layer 2: Airy Frameless Cinema Flip-Up Credit Line (no boxes, no borders, pure editorial poise) */}
        <div className="pointer-events-none absolute inset-x-0 bottom-[5.4vh] z-30 flex items-center justify-center px-[5vw]">
          <div className="pointer-events-auto flex items-center gap-6 sm:gap-10">
            <button
              id="orbital-prev-btn"
              type="button"
              data-cursor-label="PREV"
              aria-label="上一支作品影片"
              onClick={() => spinToIndex(activeIdxRef.current - 1)}
              className="font-mono text-sm text-[#4A342E]/75 hover:text-[#E46B78] transition-colors cursor-pointer px-2 py-2"
            >
              ←
            </button>

            <div className="flex flex-col items-center text-center min-w-[220px] sm:min-w-[320px]">
              <div className="overflow-hidden py-0.5">
                <h2
                  key={`film-title-${activeWork.index}`}
                  data-cinema-subtitle={activeWork.index}
                  className="cinema-subtitle-flip flex items-baseline justify-center gap-3 sm:gap-4"
                >
                  <span
                    className="font-headline italic font-semibold text-[clamp(1.25rem,2vw,1.75rem)] leading-none tabular-nums"
                    style={{ color: activeAura.accentHex }}
                  >
                    {activeWork.index}
                  </span>
                  <span className="font-headline font-bold uppercase text-[#4A342E] text-[clamp(1.35rem,2.4vw,2.15rem)] leading-none tracking-[-0.02em]">
                    {activeWork.title}
                  </span>
                </h2>
              </div>

              <div className="overflow-hidden mt-1.5">
                <p
                  key={`film-meta-${activeWork.index}`}
                  className="cinema-subtitle-flip font-mono text-[10.5px] tracking-[0.18em] uppercase text-[#876960]"
                  style={{ animationDelay: '55ms' }}
                >
                  {activeWork.discipline} · {activeWork.year}
                </p>
              </div>
            </div>

            <button
              id="orbital-next-btn"
              type="button"
              data-cursor-label="NEXT"
              aria-label="下一支作品影片"
              onClick={() => spinToIndex(activeIdxRef.current + 1)}
              className="font-mono text-sm text-[#4A342E]/75 hover:text-[#E46B78] transition-colors cursor-pointer px-2 py-2"
            >
              →
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
