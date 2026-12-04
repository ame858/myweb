export interface Zone2ScrollInput {
  introTop: number;
  introHeight: number;
  reelTop: number;
  viewportHeight: number;
}

export interface Zone2ScrollState {
  enterProg: number;
  pinProg: number;
  targetSilkP: number;
  dockedAlpha: number;
}

export interface ElementExitState {
  inT: number;
  outT: number;
  opacity: number;
}

export const ZONE2_PEEL_CONFIG = {
  /**
   * With #zone-intro at 128vh and #zone-reel overlapping by -20vh,
   * the silk peel begins at 0.86*vh while Zone 2 headline & bio are still in full view,
   * sweeps up-right over them as #intro-sticky-stage scrolls naturally upward from 0.80*vh,
   * and docks at reelTop = 0 right as Zone 2 text naturally clears the top viewport edge.
   */
  silkStartViewportFactor: 0.86,
  silkTravelViewportFactor: 0.86,
  /** Responsive damping so wheel flicks feel brisk while keeping taut cloth poise */
  silkDampLambda: 22,
  /**
   * Lusion-style right-edge-leading silk tension lag:
   * Top-right leads cleanly up-right while bottom-left trails smoothly into one taut concave arc.
   */
  maxDelay: 0.38,
  /** Clean single-arc Z depth lift toward leading right edge */
  waveDepth: 110,
  /** Whisper-soft satin sheen (clean, no noisy blotches or glare clipping) */
  sheenIntensity: 0.13,
} as const;

export function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

export function smoothstep(x: number, edge0: number, edge1: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Smooth S-biased silk pull curve: brisk initial lift with graceful arc curvature across the width.
 */
export function silkWhipEase(t: number): number {
  const c = clamp01(t);
  // Smooth power2.inOut blended slightly toward power3.out so the leading edge glides smoothly
  const inv = 1 - c;
  const fastOut = 1 - inv * inv * inv;
  const smoothS = c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
  return fastOut * 0.45 + smoothS * 0.55;
}

/**
 * Scroll-velocity-coupled elastic tension factor (0 when stationary, rises smoothly up to 1 on brisk flicks).
 * Drives the Lusion single-arc parabolic lift without any time-oscillating flapping waves.
 */
export function computeSilkVelocityBend(progressVelocityPerSec: number): number {
  const speed = Math.abs(Number.isFinite(progressVelocityPerSec) ? progressVelocityPerSec : 0);
  const norm = clamp01(speed / 2.2);
  return norm * (2 - norm);
}

/**
 * Lusion-style right-edge-leading silk peel propagation (matches silkVertexShader).
 * Top-right (1,1) leads first, bottom-right (1,0) follows closely so the right edge fans tall,
 * while top-left (0,1) and bottom-left (0,0) trail smoothly into one clean sweeping curve.
 */
export function computeSilkCornerLocalProgress(
  uvX: number,
  uvY: number,
  uProgress: number,
  maxDelay: number = ZONE2_PEEL_CONFIG.maxDelay
): number {
  if (uProgress <= 0) return 0;
  if (uProgress >= 1) return 1;
  // Horizontal sweep dominates (0.76) with subtle top-leads-bottom slant (0.24)
  const delayNorm = (1 - uvX) * 0.76 + (1 - uvY) * 0.24;
  const delay = delayNorm * maxDelay;
  return clamp01(uProgress * (1 + maxDelay) - delay);
}

/**
 * Compute continuous scroll progress values for Zone 2 typography, Zone 2 -> Zone 3 silk peel,
 * and Zone 3 docking alpha (so overlay/shadow only reveal once the DOM frame docks at center).
 */
export function computeZone2ScrollState({
  introTop,
  introHeight,
  reelTop,
  viewportHeight,
}: Zone2ScrollInput): Zone2ScrollState {
  const vh = Math.max(1, viewportHeight);
  const enterProg = clamp01((vh * 0.88 - introTop) / (vh * 0.72));
  const totalPinDist = Math.max(1, introHeight - vh);
  const pinProg = clamp01(-introTop / totalPinDist);

  const silkTravel = Math.max(1, vh * ZONE2_PEEL_CONFIG.silkTravelViewportFactor);
  const targetSilkP = clamp01((vh * ZONE2_PEEL_CONFIG.silkStartViewportFactor - reelTop) / silkTravel);

  const dockedAlpha = 1 - smoothstep(reelTop, 0, Math.max(24, vh * 0.06));

  return { enterProg, pinProg, targetSilkP, dockedAlpha };
}

/**
 * Compute the Three.js Y target center for the silk mesh end rectangle.
 */
export function computeSilkTargetCenterY(
  stageTop: number,
  targetTop: number,
  targetHeight: number,
  viewportHeight: number
): number {
  if (stageTop >= 0) {
    return 0;
  }
  return -(targetTop + targetHeight * 0.5 - viewportHeight * 0.5);
}

export function computeHeadlineBeat(
  enterProg: number,
  _pinProg: number,
  idx: number
): ElementExitState {
  const enterStart = 0.08 + idx * 0.12;
  const enterEnd = Math.min(1, enterStart + 0.4);
  const inT = smoothstep(enterProg, enterStart, enterEnd);

  // Stay crisp and visible as the page naturally scrolls up behind the peeling silk sheet
  return { inT, outT: 0, opacity: inT };
}

export function computeBioLineBeat(
  enterProg: number,
  pinProg: number,
  idx: number
): ElementExitState {
  const inStart = 0.0 + idx * 0.05;
  const inEnd = inStart + 0.15;
  const revealDriver = enterProg > 0.58 ? pinProg + (enterProg - 0.58) * 0.7 : 0;
  const inT = smoothstep(revealDriver, inStart, inEnd);

  // Stay crisp and visible while naturally scrolling upward beneath the peeling silk sheet
  return { inT, outT: 0, opacity: inT };
}

export function computePillarBeat(
  enterProg: number,
  pinProg: number,
  idx: number
): ElementExitState {
  const inStart = 0.1 + idx * 0.05;
  const inEnd = inStart + 0.16;
  const revealDriver = enterProg > 0.68 ? pinProg + (enterProg - 0.68) * 0.55 : 0;
  const inT = smoothstep(revealDriver, inStart, inEnd);

  return { inT, outT: 0, opacity: inT };
}
