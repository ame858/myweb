export interface FooterCurtainLinePose {
  /** Vertical curtain offset in percent (112 = tucked below mask, 0 = fully risen) */
  translateYPct: number;
  /** Subtle cinematic skew tilt during rise in degrees (4.5 -> 0) */
  skewYDeg: number;
  /** Opacity 0..1 */
  opacity: number;
  /** Extra letter-spacing in em that gently settles to 0 as the line locks in */
  extraTrackingEm: number;
}

export interface FooterEntranceChoreography {
  /** Horizontal draw-in scaleX (0..1) for the 1.5px champagne-gold horizon blade */
  bladeScaleX: number;
  /** Luminous bloom opacity (0..1) for the horizon blade and floor reflection */
  bladeGlowOpacity: number;
  /** Staggered curtain-reveal poses for [eyebrow, outlineLine, heroItalic, email, links] */
  lines: FooterCurtainLinePose[];
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function easeOutCubic(t: number): number {
  const c = clamp(t, 0, 1);
  return 1 - Math.pow(1 - c, 3);
}

function easeOutQuart(t: number): number {
  const c = clamp(t, 0, 1);
  return 1 - Math.pow(1 - c, 4);
}

/**
 * Computes smooth, continuous reverse horizontal parallax offset (in px) for the
 * Zone 4 single-line hairline-outlined background typography as the 3D orbital ring spins.
 * Wraps cleanly over `cycleWidthPx` so the hollow typographic ribbon never runs out of track.
 */
export function computeOrbitalHollowParallaxPx(
  angleRad: number,
  cycleWidthPx: number = 1400,
  pxPerRadian: number = 115
): number {
  const safeAngle = Number.isFinite(angleRad) ? angleRad : 0;
  const safeCycle = Math.max(200, Number.isFinite(cycleWidthPx) ? cycleWidthPx : 1400);
  const raw = -safeAngle * pxPerRadian;
  // Symmetric modulo into [-safeCycle/2, safeCycle/2] for seamless infinite ribbon glide
  const wrapped = ((((raw + safeCycle * 0.5) % safeCycle) + safeCycle) % safeCycle) - safeCycle * 0.5;
  return Number(wrapped.toFixed(2));
}

/**
 * Computes scroll-driven entrance choreography for the Nocturnal Spotlight Footer:
 * 1. The 1.5px champagne-gold horizon blade draws outward cleanly from center (`scaleX: 0 -> 1`).
 * 2. Each editorial line rises from behind an overflow-hidden curtain mask with subtle tilt
 *    and letter-spacing settle, creating a cinema end-title cadence.
 */
export function computeFooterEntranceChoreography(
  enterProg: number,
  lineCount: number = 5
): FooterEntranceChoreography {
  const p = clamp(Number.isFinite(enterProg) ? enterProg : 0, 0, 1);

  const bladeRaw = clamp((p - 0.04) / 0.44, 0, 1);
  const bladeScaleX = easeOutQuart(bladeRaw);
  const bladeGlowOpacity = easeOutCubic(clamp((p - 0.08) / 0.48, 0, 1));

  const count = Math.max(1, Math.floor(lineCount));
  const lines: FooterCurtainLinePose[] = [];

  for (let i = 0; i < count; i++) {
    const start = 0.14 + i * 0.095;
    const duration = 0.42;
    const local = clamp((p - start) / duration, 0, 1);
    const eased = easeOutQuart(local);
    const opacity = easeOutCubic(clamp(local * 1.25, 0, 1));

    lines.push({
      translateYPct: Number(((1 - eased) * 112).toFixed(2)),
      skewYDeg: Number(((1 - eased) * 4.2).toFixed(2)),
      opacity: Number(opacity.toFixed(3)),
      extraTrackingEm: Number(((1 - eased) * 0.085).toFixed(4)),
    });
  }

  return {
    bladeScaleX: Number(bladeScaleX.toFixed(4)),
    bladeGlowOpacity: Number(bladeGlowOpacity.toFixed(3)),
    lines,
  };
}
