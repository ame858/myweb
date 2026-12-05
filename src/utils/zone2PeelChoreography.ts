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

export interface DualDampedSilkState {
  headP: number;
  tailP: number;
  stretch: number;
  signedStretch: number;
}

export interface LiquidSilkSample {
  localP: number;
  zOffsetPx: number;
  edgeOffsetXPx: number;
  edgeOffsetYPx: number;
}

export const ZONE2_PEEL_CONFIG = {
  /**
   * With #zone-intro at 138vh and #zone-reel overlapping by -34vh,
   * reelTop crosses 0.70*vh right as Zone 2 subtitles finish wiping out cleanly,
   * then glides smoothly to reelTop = 0 (docked) in 70% of viewport scroll.
   */
  silkStartViewportFactor: 0.7,
  silkTravelViewportFactor: 0.7,
  /** Responsive leading-edge damping (snappy pull) */
  silkHeadDampLambda: 28,
  /** Silky trailing-edge damping (fluid follow-through that irons flat crisply on stop) */
  silkTailDampLambda: 14.5,
  /** Legacy alias kept for compatibility */
  silkDampLambda: 22,
  /**
   * Lusion-style right-edge-leading liquid silk propagation lag:
   * Top-right leads cleanly up-right while bottom-left trails with fluid silk inertia.
   */
  maxDelay: 0.36,
  /** Broad 1.5-wave silk fold amplitude (px) */
  waveDepth: 42,
  /** Satin 3D normal specular intensity */
  sheenIntensity: 0.32,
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
  const inv = 1 - c;
  const fastOut = 1 - inv * inv * inv;
  const smoothS = c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
  return fastOut * 0.42 + smoothS * 0.58;
}

/**
 * Scroll-velocity-coupled elastic tension factor (0 when stationary, rises smoothly up to 1 on brisk flicks).
 */
export function computeSilkVelocityBend(progressVelocityPerSec: number): number {
  const speed = Math.abs(Number.isFinite(progressVelocityPerSec) ? progressVelocityPerSec : 0);
  const norm = clamp01(speed / 2.2);
  return norm * (2 - norm);
}

/**
 * Head-and-tail dual-damped liquid silk integrator:
 * - headP tracks targetP crisply (leading top-right corner)
 * - tailP trails gracefully behind (trailing bottom-left body)
 * - stretch = |headP - tailP| * 3.6 swells during scroll motion and settles smoothly to 0
 *   when scrolling pauses so the silk irons itself completely flat.
 */
export function stepDualDampedSilk(
  state: DualDampedSilkState,
  targetP: number,
  dtSec: number
): DualDampedSilkState {
  const target = clamp01(Number.isFinite(targetP) ? targetP : 0);
  const dt = Math.min(0.05, Math.max(0.001, Number.isFinite(dtSec) ? dtSec : 0.016));

  const headAlpha = 1 - Math.exp(-ZONE2_PEEL_CONFIG.silkHeadDampLambda * dt);
  const tailAlpha = 1 - Math.exp(-ZONE2_PEEL_CONFIG.silkTailDampLambda * dt);

  let headP = state.headP + (target - state.headP) * headAlpha;
  let tailP = state.tailP + (target - state.tailP) * tailAlpha;

  const snapTol = target === 0 || target === 1 ? 0.008 : 0.0004;
  if (Math.abs(headP - target) < snapTol) headP = target;
  if (Math.abs(tailP - target) < snapTol) tailP = target;

  const rawStretch = (headP - tailP) * 3.6;
  const signedStretch = Math.max(-1, Math.min(1, rawStretch));
  const stretch = Math.abs(signedStretch);

  return { headP, tailP, stretch, signedStretch };
}

/**
 * Lusion-style right-edge-leading silk peel propagation (matches silkVertexShader).
 */
export function computeSilkCornerLocalProgress(
  uvX: number,
  uvY: number,
  uProgress: number,
  maxDelay: number = ZONE2_PEEL_CONFIG.maxDelay
): number {
  if (uProgress <= 0) return 0;
  if (uProgress >= 1) return 1;
  const delayNorm = (1 - uvX) * 0.72 + (1 - uvY) * 0.28;
  const delay = delayNorm * maxDelay;
  return clamp01(uProgress * (1 + maxDelay) - delay);
}

/**
 * Pure mirror of the Option A Lusion Liquid Silk vertex surface (1.5 traveling broad folds + S-curve borders).
 * Used for deterministic verification that start (0,0) and dock (1,1) iron completely flat while
 * mid-flight creates multi-crest silk waves and graceful S-curved edges.
 */
export function evaluateLiquidSilkSample(
  uvX: number,
  uvY: number,
  headP: number,
  tailP: number,
  stretch: number,
  maxDelay: number = ZONE2_PEEL_CONFIG.maxDelay
): LiquidSilkSample {
  const delayNorm = (1 - uvX) * 0.72 + (1 - uvY) * 0.28;
  const drivenP = headP + (tailP - headP) * delayNorm;
  const rawLocal = clamp01(drivenP * (1 + maxDelay) - delayNorm * maxDelay);
  const localP = silkWhipEase(rawLocal);

  const midP = (headP + tailP) * 0.5;
  const endFlat = smoothstep(midP, 0, 0.035) * (1 - smoothstep(midP, 0.92, 0.982));
  const arch = Math.sin(localP * Math.PI) * endFlat;
  const globalEnv = Math.sin(midP * Math.PI) * endFlat;
  const silkEnv = arch * (0.42 + 0.58 * globalEnv);
  const stretchBoost = 1 + clamp01(stretch) * 0.55;

  const waveCoord = uvX * 0.76 - uvY * 0.48;
  const wavePhase = waveCoord * 2.75 * Math.PI - midP * 4.8;
  const broadFold = Math.sin(wavePhase);
  const secondaryDrape = Math.sin(wavePhase * 0.5 + 1.15) * 0.35;

  const billow = Math.sin(uvX * Math.PI) * Math.sin(uvY * Math.PI);
  const zOffsetPx =
    silkEnv *
    ((38 + billow * 34) * stretchBoost +
      (broadFold + secondaryDrape) * 34 * stretchBoost +
      (uvX * 0.68 + uvY * 0.32 - 0.5) * 32);

  const edgeWeight = 0.55 + 0.45 * (1 - billow);
  const edgeOffsetYPx =
    Math.sin((uvX * 1.35 - midP * 1.4) * Math.PI) * silkEnv * 22 * stretchBoost * edgeWeight;
  const edgeOffsetXPx =
    Math.sin((uvY * 1.25 - midP * 1.2) * Math.PI) * silkEnv * 14 * stretchBoost * edgeWeight;

  return { localP, zOffsetPx, edgeOffsetXPx, edgeOffsetYPx };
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
  pinProg: number,
  idx: number
): ElementExitState {
  const enterStart = 0.08 + idx * 0.12;
  const enterEnd = Math.min(1, enterStart + 0.4);
  const inT = smoothstep(enterProg, enterStart, enterEnd);

  const outStart = 0.5 + idx * 0.06;
  const outEnd = Math.min(1, outStart + 0.3);
  const outT = smoothstep(pinProg, outStart, outEnd);

  return { inT, outT, opacity: inT * (1 - outT) };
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

  const outStart = 0.48 + idx * 0.04;
  const outEnd = Math.min(1, outStart + 0.26);
  const outT = smoothstep(pinProg, outStart, outEnd);

  return { inT, outT, opacity: inT * (1 - outT) };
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

  const outStart = 0.54 + idx * 0.04;
  const outEnd = Math.min(1, outStart + 0.26);
  const outT = smoothstep(pinProg, outStart, outEnd);

  return { inT, outT, opacity: inT * (1 - outT) };
}
