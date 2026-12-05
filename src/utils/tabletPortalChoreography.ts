import { ASTRONAUT_DURATION_SEC } from './astronautOdyssey';

export interface TabletRestRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface GravityGlyphTransform {
  txPx: number;
  tyPx: number;
  rotDeg: number;
  scale: number;
  blurPx: number;
  opacity: number;
}

export interface TabletPortalFrameState {
  /** Normalized sticky scroll progress [0..1] across #zone-odyssey */
  progress01: number;
  /** Zoom morph progress [0 = resting tablet in left column, 1 = edge-to-edge full screen] */
  zoomT: number;
  /** GPU compositor transform values for the tablet frame container */
  translateXPx: number;
  translateYPx: number;
  scale: number;
  /** Tablet bezel visibility (fades softly as bezel clears viewport edges) */
  bezelOpacity: number;
  /** Inner screen border radius (px) morphing smoothly from rounded tablet to full-bleed 0px */
  screenRadiusPx: number;
  /** Normalized gravity scatter progress [0..1] driving per-letter weightless dispersion */
  editorialScatterT: number;
  /** Overall editorial container visibility [0..1] */
  editorialOpacity: number;
  /** Legacy alias kept for compatibility */
  editorialTranslateYPx: number;
  /** Background sweeping ribbon draw progress [0..1] and opacity [0..1] */
  ribbonDraw01: number;
  ribbonOpacity: number;
  /** Target timestamp (seconds) in the 15s astronaut film mapped to scroll progress */
  videoTimeSec: number;
  /** Nocturnal dissolve darkness [0..1] handing off seamlessly into Zone 5 dark spotlight footer */
  nocturnalDarkness01: number;
  /** Cinema frame opacity during final fade into #footer-blackout-veil (astronaut breaks out in front) */
  videoOpacity: number;
  /** Subtle pull-back scale factor during nocturnal exit [0.94..1] */
  exitScale: number;
}

export const TABLET_PORTAL_CONFIG = {
  /** Progress window where gravity letters disperse and tablet zooms to full-bleed */
  zoomStart: 0.11,
  zoomEnd: 0.35,
  /** Video timestamp at rest (p = 0) so the floating astronaut is immediately poised */
  restVideoTimeSec: 0.25,
  /** Video timestamp right as the tablet hits 100% full-screen (visor dive entry!) */
  visorDiveTimeSec: 3.85,
  /** Video timestamp at end of 1st-person Macaron realm flight */
  povExitTimeSec: 11.4,
  /** Video timestamp at end of 3rd-person greeting wave (matches wave_149 cutout pose!) */
  waveEndTimeSec: 14.94,
  /** Progress checkpoints aligned with the 3 dramatic acts */
  povStartProgress: 0.35,
  waveStartProgress: 0.72,
  waveEndProgress: 0.87,
  /** Final nocturnal dissolve handoff window into Zone 5 dark footer */
  nocturnalStart: 0.87,
  nocturnalEnd: 0.985,
  /** Exponential damping rate for silky scroll-scrubbing */
  scrubDampLambda: 13.5,
} as const;

/** Deterministic per-glyph zero-gravity scatter vectors (depth speed, drift angle, spin) */
const GLYPH_DEPTH_PROFILES: ReadonlyArray<{
  dx: number;
  dy: number;
  rot: number;
  depth: number;
  scaleDelta: number;
}> = [
  // D I V E (pulls left-upward & outward into zero-G)
  { dx: -145, dy: -82, rot: -18, depth: 1.35, scaleDelta: 0.14 },
  { dx: -72, dy: -138, rot: 11, depth: 0.92, scaleDelta: -0.1 },
  { dx: 48, dy: -116, rot: -14, depth: 1.52, scaleDelta: 0.2 },
  { dx: 158, dy: -74, rot: 22, depth: 1.12, scaleDelta: -0.06 },
  // I N T O (mid-layer orbital swirl)
  { dx: -168, dy: -18, rot: -24, depth: 1.62, scaleDelta: 0.24 },
  { dx: -54, dy: -56, rot: 16, depth: 0.82, scaleDelta: -0.14 },
  { dx: 64, dy: 42, rot: -12, depth: 1.28, scaleDelta: 0.12 },
  { dx: 182, dy: -26, rot: 20, depth: 1.48, scaleDelta: 0.18 },
  // S W E E T . (lower wave floating upward-outward at varied depths)
  { dx: -156, dy: 64, rot: -20, depth: 1.44, scaleDelta: 0.16 },
  { dx: -82, dy: 122, rot: 14, depth: 0.88, scaleDelta: -0.12 },
  { dx: -12, dy: 88, rot: -16, depth: 1.58, scaleDelta: 0.22 },
  { dx: 76, dy: 112, rot: 19, depth: 1.04, scaleDelta: -0.08 },
  { dx: 148, dy: 68, rot: -22, depth: 1.36, scaleDelta: 0.15 },
  { dx: 204, dy: 118, rot: 28, depth: 1.68, scaleDelta: 0.26 },
];

export function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function easeInOutCubic(t: number): number {
  const c = clamp01(t);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp01(t);
}

/**
 * Compute per-letter zero-gravity scatter transform for Direction 1 creative kinetic typography.
 * At scatterT = 0, letters rest cleanly in formation with only delicate ambient zero-G breathing;
 * as scatterT -> 1, each glyph drifts outward at its own depth speed, rotation, scale, and DoF blur.
 */
export function computeGravityGlyphTransform(
  glyphIndex: number,
  scatterT: number,
  ambientTimeSec: number = 0
): GravityGlyphTransform {
  const profile =
    GLYPH_DEPTH_PROFILES[Math.abs(glyphIndex) % GLYPH_DEPTH_PROFILES.length];
  const s = clamp01(scatterT);
  const eased = Math.pow(s, 1.18);
  const t = Number.isFinite(ambientTimeSec) ? ambientTimeSec : 0;

  // Delicate weightless idle breath that fades out as gravity pull takes over
  const idleWeight = 1 - smoothstep(0.05, 0.35, s);
  const idleY = Math.sin(t * 1.45 + glyphIndex * 0.72) * 2.8 * idleWeight;
  const idleRot = Math.cos(t * 1.1 + glyphIndex * 0.95) * 0.7 * idleWeight;

  const txPx = profile.dx * eased * profile.depth;
  const tyPx = profile.dy * eased * profile.depth + idleY;
  const rotDeg = profile.rot * eased * (0.85 + 0.3 * profile.depth) + idleRot;
  const scale = 1 + profile.scaleDelta * eased;
  const blurPx = Math.max(0, (profile.depth - 0.78) * 5.8 * Math.pow(s, 1.35));

  // Faster/deeper letters dissolve slightly earlier for multi-plane depth separation
  const fadeStart = Math.max(0.18, 0.42 - (profile.depth - 1) * 0.14);
  const fadeEnd = Math.min(1.0, fadeStart + 0.52);
  const opacity = 1 - smoothstep(fadeStart, fadeEnd, s);

  return {
    txPx: Number(txPx.toFixed(2)),
    tyPx: Number(tyPx.toFixed(2)),
    rotDeg: Number(rotDeg.toFixed(2)),
    scale: Number(scale.toFixed(4)),
    blurPx: Number(blurPx.toFixed(2)),
    opacity: Number(opacity.toFixed(4)),
  };
}

/**
 * Compute normalized sticky progress [0..1] from section bounding metrics.
 */
export function computeTabletPortalProgress(
  sectionTopPx: number,
  sectionHeightPx: number,
  viewportHeightPx: number
): number {
  const vh = Math.max(1, Number.isFinite(viewportHeightPx) ? viewportHeightPx : 900);
  const totalTravel = Math.max(1, (Number.isFinite(sectionHeightPx) ? sectionHeightPx : vh * 4) - vh);
  const scrolled = Number.isFinite(sectionTopPx) ? -sectionTopPx : 0;
  return clamp01(scrolled / totalTravel);
}

/**
 * Piecewise-smooth scroll progress -> 15s video timestamp mapping synchronized with tablet push-in:
 * - 0.00 -> 0.11: gentle opening drift (0.25s -> 0.85s) while viewing resting tablet + gravity words
 * - 0.11 -> 0.35: accelerated push toward visor (0.85s -> 3.85s) synchronized with tablet full-screen zoom
 * - 0.35 -> 0.72: steady 1st-person flight through Macaron universe (3.85s -> 11.40s)
 * - 0.72 -> 0.87: 3rd-person pull-back & astronaut greeting wave (11.40s -> 14.94s)
 * - 0.87 -> 1.00: hold final waving frame (14.94s) while cutout breaks out & background dissolves dark
 */
export function mapPortalProgressToVideoTime(
  progress01: number,
  durationSec: number = ASTRONAUT_DURATION_SEC
): number {
  const p = clamp01(progress01);
  const dur = Number.isFinite(durationSec) && durationSec > 0.5 ? durationSec : ASTRONAUT_DURATION_SEC;
  const scale = dur / ASTRONAUT_DURATION_SEC;
  const cfg = TABLET_PORTAL_CONFIG;

  let baseSec: number;
  if (p <= cfg.zoomStart) {
    const t = p / cfg.zoomStart;
    baseSec = lerp(cfg.restVideoTimeSec, 0.85, t);
  } else if (p <= cfg.povStartProgress) {
    const t = (p - cfg.zoomStart) / (cfg.povStartProgress - cfg.zoomStart);
    baseSec = lerp(0.85, cfg.visorDiveTimeSec, t);
  } else if (p <= cfg.waveStartProgress) {
    const t = (p - cfg.povStartProgress) / (cfg.waveStartProgress - cfg.povStartProgress);
    baseSec = lerp(cfg.visorDiveTimeSec, cfg.povExitTimeSec, t);
  } else if (p <= cfg.waveEndProgress) {
    const t = (p - cfg.waveStartProgress) / (cfg.waveEndProgress - cfg.waveStartProgress);
    baseSec = lerp(cfg.povExitTimeSec, cfg.waveEndTimeSec, t);
  } else {
    baseSec = cfg.waveEndTimeSec;
  }

  return Math.max(0, Math.min(dur - 0.04, baseSec * scale));
}

/**
 * Inverse mapping: given a target video timestamp, return normalized sticky progress [0..1].
 */
export function mapVideoTimeToPortalProgress(
  targetTimeSec: number,
  durationSec: number = ASTRONAUT_DURATION_SEC
): number {
  const dur = Number.isFinite(durationSec) && durationSec > 0.5 ? durationSec : ASTRONAUT_DURATION_SEC;
  const normSec = (Math.max(0, Math.min(dur, targetTimeSec)) / dur) * ASTRONAUT_DURATION_SEC;
  const cfg = TABLET_PORTAL_CONFIG;

  if (normSec <= 0.85) {
    const t = clamp01((normSec - cfg.restVideoTimeSec) / Math.max(0.01, 0.85 - cfg.restVideoTimeSec));
    return lerp(0, cfg.zoomStart, t);
  }
  if (normSec <= cfg.visorDiveTimeSec) {
    const t = clamp01((normSec - 0.85) / (cfg.visorDiveTimeSec - 0.85));
    return lerp(cfg.zoomStart, cfg.povStartProgress, t);
  }
  if (normSec <= cfg.povExitTimeSec) {
    const t = clamp01((normSec - cfg.visorDiveTimeSec) / (cfg.povExitTimeSec - cfg.visorDiveTimeSec));
    return lerp(cfg.povStartProgress, cfg.waveStartProgress, t);
  }
  if (normSec <= cfg.waveEndTimeSec) {
    const t = clamp01((normSec - cfg.povExitTimeSec) / (cfg.waveEndTimeSec - cfg.povExitTimeSec));
    return lerp(cfg.waveStartProgress, cfg.waveEndProgress, t);
  }
  return cfg.waveEndProgress;
}

/**
 * Evaluate complete GPU-compositor frame state for the Lusion Tablet Portal section.
 */
export function evaluateTabletPortalState(
  progress01: number,
  tabletRestRect: TabletRestRect,
  viewportW: number,
  viewportH: number,
  durationSec: number = ASTRONAUT_DURATION_SEC
): TabletPortalFrameState {
  const p = clamp01(progress01);
  const vw = Math.max(320, Number.isFinite(viewportW) ? viewportW : 1440);
  const vh = Math.max(320, Number.isFinite(viewportH) ? viewportH : 900);
  const rectW = Math.max(120, Number.isFinite(tabletRestRect.width) ? tabletRestRect.width : 640);
  const rectH = Math.max(80, Number.isFinite(tabletRestRect.height) ? tabletRestRect.height : 360);
  const restCx = (Number.isFinite(tabletRestRect.left) ? tabletRestRect.left : vw * 0.3) + rectW * 0.5;
  const restCy = (Number.isFinite(tabletRestRect.top) ? tabletRestRect.top : vh * 0.5) + rectH * 0.5;

  const cfg = TABLET_PORTAL_CONFIG;
  const rawZoom = smoothstep(cfg.zoomStart, cfg.zoomEnd, p);
  const zoomT = easeInOutCubic(rawZoom);
  // Center-lead easing keeps all 4 obsidian bezel corners balanced during mid-zoom before expanding symmetrically off-screen
  const centerT = zoomT > 0 ? Math.pow(zoomT, 0.74) : 0;
  const scaleT = zoomT > 0 ? Math.pow(zoomT, 1.12) : 0;

  // Full-bleed cover scale ensures zero edge gap on any aspect ratio (16:9, ultrawide, or portrait mobile)
  const coverScale = Math.max(vw / rectW, vh / rectH) * 1.018;
  const baseScale = lerp(1, coverScale, scaleT);

  // Subtle spatial retreat of background world as the astronaut breaks free in foreground
  const exitT = smoothstep(cfg.nocturnalStart, 1.0, p);
  const exitScale = 1 - exitT * 0.075;

  const translateXPx = (vw * 0.5 - restCx) * centerT;
  const translateYPx = (vh * 0.5 - restCy) * centerT - exitT * 18;
  const scale = baseScale * exitScale;

  const bezelOpacity = 1 - smoothstep(0.26, 0.35, p);
  const screenRadiusPx = lerp(20, 0, smoothstep(0.24, 0.35, p));

  const editorialScatterT = smoothstep(0.06, 0.27, p);
  const editorialOpacity = 1 - smoothstep(0.18, 0.29, p);
  const editorialTranslateYPx = -editorialScatterT * 42;

  const ribbonDraw01 = clamp01(0.86 + p * 1.1);
  const ribbonOpacity = (1 - smoothstep(0.14, 0.30, p)) * 0.94;

  const videoTimeSec = mapPortalProgressToVideoTime(p, durationSec);

  const nocturnalDarkness01 = smoothstep(cfg.nocturnalStart, cfg.nocturnalEnd, p);
  // Video sky fades out slightly earlier (0.885 -> 0.975) so the glowing cutout astronaut dramatically stands out against rising darkness
  const videoOpacity = 1 - smoothstep(0.885, 0.975, p);

  return {
    progress01: p,
    zoomT,
    translateXPx: Number(translateXPx.toFixed(2)),
    translateYPx: Number(translateYPx.toFixed(2)),
    scale: Number(scale.toFixed(4)),
    bezelOpacity: Number(bezelOpacity.toFixed(4)),
    screenRadiusPx: Number(screenRadiusPx.toFixed(2)),
    editorialScatterT: Number(editorialScatterT.toFixed(4)),
    editorialOpacity: Number(editorialOpacity.toFixed(4)),
    editorialTranslateYPx: Number(editorialTranslateYPx.toFixed(2)),
    ribbonDraw01: Number(ribbonDraw01.toFixed(4)),
    ribbonOpacity: Number(ribbonOpacity.toFixed(4)),
    videoTimeSec: Number(videoTimeSec.toFixed(4)),
    nocturnalDarkness01: Number(nocturnalDarkness01.toFixed(4)),
    videoOpacity: Number(videoOpacity.toFixed(4)),
    exitScale: Number(exitScale.toFixed(4)),
  };
}

/**
 * Exponentially damped video time smoothing so discrete mouse-wheel notches glide like cinema Steadicam.
 */
export function stepSmoothedScrubTime(
  currentSec: number,
  targetSec: number,
  dtSec: number,
  durationSec: number = ASTRONAUT_DURATION_SEC
): number {
  const dur = Number.isFinite(durationSec) && durationSec > 0.5 ? durationSec : ASTRONAUT_DURATION_SEC;
  const cur = Number.isFinite(currentSec) ? Math.max(0, Math.min(dur, currentSec)) : 0;
  const tgt = Number.isFinite(targetSec) ? Math.max(0, Math.min(dur, targetSec)) : 0;
  const dt = Math.min(0.05, Math.max(0.001, Number.isFinite(dtSec) ? dtSec : 0.016));
  const alpha = 1 - Math.exp(-TABLET_PORTAL_CONFIG.scrubDampLambda * dt);
  const next = cur + (tgt - cur) * alpha;
  if (Math.abs(next - tgt) < 0.004) return tgt;
  return Math.max(0, Math.min(dur - 0.02, next));
}
