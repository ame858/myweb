export interface NightSpotlightState {
  /** Normalized horizontal spotlight focus inside footer (0 = left edge, 1 = right edge) */
  x01: number;
  /** Normalized vertical spotlight focus inside footer (0 = top edge, 1 = bottom edge) */
  y01: number;
}

export interface FooterBeamAnchor {
  /** Viewport-normalized X [0..1] of the overhead spotlight center (locked to pedestal center) */
  beamX01: number;
  /** Viewport-normalized Y [0..1] of the pedestal floor pool glow */
  floorY01: number;
  /** Viewport-normalized X [0..1] for the subtle editorial bounce light */
  editorialX01: number;
  /** Resting cursor-spotlight anchor centered over the pyramid */
  restingSpot: NightSpotlightState;
}

export interface ThreeNightLightRig {
  hemiIntensity: number;
  keyIntensity: number;
  fillIntensity: number;
  rimIntensity: number;
  spotIntensity: number;
  spotPosX: number;
  spotPosY: number;
  spotTargetX: number;
  spotTargetY: number;
}

export const RESTING_SPOTLIGHT: NightSpotlightState = {
  x01: 0.28, // Centered directly above the left-side 3D MYUNAME sculpture plinth
  y01: 0.44,
};

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

/**
 * Smoothly damp the Night Patisserie gallery spotlight toward the cursor (or back to resting plinth focus).
 */
export function stepFooterSpotlight(
  current: NightSpotlightState,
  targetX01: number,
  targetY01: number,
  dtSec: number
): NightSpotlightState {
  const dt = clamp(dtSec, 0.001, 0.05);
  const alpha = 1 - Math.exp(-6.5 * dt);
  return {
    x01: clamp(current.x01 + (clamp(targetX01, 0.06, 0.94) - current.x01) * alpha, 0.06, 0.94),
    y01: clamp(current.y01 + (clamp(targetY01, 0.1, 0.9) - current.y01) * alpha, 0.1, 0.9),
  };
}

/**
 * Damped transition factor (0 = bright Parisian daylight Hero, 1 = moody Night Patisserie gallery spotlight).
 */
export function stepNightLightingMix(
  currentMix: number,
  inFooterMode: boolean,
  isAfterHoursEnabled: boolean,
  dtSec: number
): number {
  const target = inFooterMode && isAfterHoursEnabled ? 1 : 0;
  const dt = clamp(dtSec, 0.001, 0.25);
  const lambda = target > currentMix ? 5.2 : 8.0;
  return clamp(currentMix + (target - currentMix) * (1 - Math.exp(-lambda * dt)), 0, 1);
}

/**
 * Compute live viewport-normalized overhead spotlight coordinates anchored to the actual
 * rendered pedestal bounding box so zoom, mobile/tablet stacking, and ultrawide layouts stay dead-center.
 */
export function computeFooterBeamAnchor(
  pedestalRect: { left: number; top: number; width: number; height: number } | null,
  viewportW: number,
  viewportH: number
): FooterBeamAnchor {
  const vw = Math.max(320, Number.isFinite(viewportW) ? viewportW : 1440);
  const vh = Math.max(320, Number.isFinite(viewportH) ? viewportH : 900);

  if (!pedestalRect || pedestalRect.width <= 0) {
    return {
      beamX01: 0.285,
      floorY01: 0.81,
      editorialX01: 0.74,
      restingSpot: { ...RESTING_SPOTLIGHT },
    };
  }

  const beamX01 = clamp((pedestalRect.left + pedestalRect.width * 0.5) / vw, 0.08, 0.92);
  const floorY01 = clamp((pedestalRect.top + 8) / vh, 0.18, 0.94);
  const isStackedSingleCol = Math.abs(beamX01 - 0.5) < 0.08;
  const editorialX01 = isStackedSingleCol ? 0.5 : 0.74;

  return {
    beamX01,
    floorY01,
    editorialX01,
    restingSpot: {
      x01: beamX01,
      y01: clamp(floorY01 - 0.28, 0.18, 0.68),
    },
  };
}

/**
 * Compute synchronized Three.js light intensities and overhead warm gallery spotlight coordinates.
 * At nightMix = 0, preserves exact daytime Hero 3-point lighting values.
 */
export function evaluateNightThreeLights(
  nightMix: number,
  spotX01: number,
  spotY01: number,
  viewportW: number,
  viewportH: number,
  beamX01: number = 0.285
): ThreeNightLightRig {
  const m = clamp(nightMix, 0, 1);
  const sx = clamp(spotX01, 0.06, 0.94);
  const sy = clamp(spotY01, 0.1, 0.9);
  const bx = clamp(beamX01, 0.08, 0.92);
  const vw = Math.max(320, viewportW);
  const vh = Math.max(320, viewportH);

  // Overhead warm gallery spotlight anchored to actual pedestal X while softly tracking cursor
  const pedestalWorldX = (bx - 0.5) * vw;
  const worldSpotTargetX = (sx - 0.5) * vw * 0.72;
  const worldSpotTargetY = (0.5 - sy) * vh * 0.65;

  return {
    hemiIntensity: lerp(1.2, 0.28, m),
    keyIntensity: lerp(1.85, 0.65, m),
    fillIntensity: lerp(0.98, 0.34, m),
    rimIntensity: lerp(1.3, 2.55, m),
    spotIntensity: lerp(0, 3.85, m),
    spotPosX: lerp(pedestalWorldX, worldSpotTargetX, 0.35),
    spotPosY: vh * 0.62,
    spotTargetX: lerp(pedestalWorldX, worldSpotTargetX, 0.65),
    spotTargetY: worldSpotTargetY,
  };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(0.0001, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Seamless scroll-driven full-viewport blackout factor (0 = daylight cream, 1 = deep gallery black).
 * Transitions smoothly across a generous ~1.05vh runway as #zone-footer approaches from below,
 * completely eliminating any hard horizontal color seam between Zone 4 and Zone 5.
 */
export function computeFooterBlackoutProgress(
  footerTopPx: number,
  viewportHeight: number,
  isAfterHoursEnabled: boolean
): number {
  if (!isAfterHoursEnabled) return 0;
  const vh = Math.max(320, Number.isFinite(viewportHeight) ? viewportHeight : 900);
  if (!Number.isFinite(footerTopPx)) return 0;
  // Start gently dimming while footer is still just below the fold (1.12vh), reach full rich black by 0.12vh
  const raw = (vh * 1.12 - footerTopPx) / (vh * 1.0);
  return smoothstep(0, 1, raw);
}

/**
 * Volumetric spotlight cone opacity rises smoothly once the room has dimmed into evening mood.
 */
export function computeSpotlightConeOpacity(blackout01: number): number {
  return smoothstep(0.24, 0.92, clamp(blackout01, 0, 1));
}

