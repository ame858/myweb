export interface HeroArcLetterPose {
  index: number;
  x: number;
  y: number;
  z: number;
  scale: number;
  ry: number;
  rz: number;
  hoverZPop: number;
}

export interface HeroArcLayoutResult {
  baseScale: number;
  poses: HeroArcLetterPose[];
}

const HALF_ARC_SWEEP = 0.56; // ~32 deg each side (64 deg total orbital curve around Macaron)
const ARC_HALF_SPAN_UNITS = 3.22; // Center-to-outer-letter X span in glyph scale units
const GLYPH_HALF_WIDTH_UNITS = 0.61; // Covers widest glyph ('M': 0.52 + 0.085 bevel)
const GLYPH_HALF_DEPTH_UNITS = 0.31; // 0.34/2 + 0.13 bevelThickness
const HOVER_SCALE_MULT = 1.07;
const MICRO_WAVE_UNITS = [-0.07, 0.06, -0.04, 0.05, -0.04, 0.06, -0.07];
const MICRO_TILT_RAD = [-0.03, 0.035, -0.025, 0.02, -0.025, 0.035, -0.03];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Computes the 3D orbital arc formation for MYUNAME hugging the front of the giant Macaron.
 *
 * - Center letters (U N A) glide closer to the foreground while outer letters (M Y / M E)
 *   sweep gracefully back and gently upward along a smile-like ribbon orbit with natural
 *   outward tangent yaw (`ry`).
 * - Solves `baseScale` using exact perspective projection at every letter's worst-case Z
 *   (including hover pop) so NO letter ever clips outside the viewport at any aspect ratio.
 */
export function computeHeroArcLayout(
  count: number,
  vw: number,
  vh: number,
  cameraDist: number,
  macaronWorldY: number
): HeroArcLayoutResult {
  const safeVw = Math.max(240, vw);
  const safeVh = Math.max(240, vh);
  const safeDist = Math.max(300, cameraDist);
  const n = Math.max(1, count);

  const safeWidthFrac = safeVw < 640 ? 0.88 : 0.82;
  const maxHalfScreenX = safeVw * 0.5 * safeWidthFrac;

  // Scale arc depth proportionally to camera distance so perspective stays balanced on all viewports
  const zFront = Math.min(200, safeDist * 0.16);
  const zArcDrop = Math.min(102, safeDist * 0.082);
  const hoverZPop = Math.min(38, safeDist * 0.032);
  const sinHalfSweep = Math.sin(HALF_ARC_SWEEP);
  const oneMinusCosSweep = Math.max(1e-4, 1 - Math.cos(HALF_ARC_SWEEP));

  const perLetter = Array.from({ length: n }, (_, i) => {
    const u = n > 1 ? (i / (n - 1)) * 2 - 1 : 0;
    const theta = u * HALF_ARC_SWEEP;

    // Smooth blend of uniform spacing and cylindrical arc foreshortening
    const curvedU = 0.64 * u + 0.36 * (Math.sin(theta) / sinHalfSweep);
    const xUnits = curvedU * (n > 1 ? ARC_HALF_SPAN_UNITS * Math.min(1, (n - 1) / 6) : 0);

    // Cosine depth profile: closest at center (u=0), sweeping back smoothly at outer tips (u=±1)
    const depthFrac = (1 - Math.cos(theta)) / oneMinusCosSweep;
    const z = zFront - zArcDrop * depthFrac;

    // Tangent yaw wrapping convexly around the Macaron (left faces slightly left, right slightly right)
    const ry = u * 0.31;
    // Gentle ribbon smile tilt + subtle personality
    const rz = u * 0.085 + MICRO_TILT_RAD[i % MICRO_TILT_RAD.length];

    // Effective rotated 3D half-width in scale units (including hover scale)
    const halfWidthUnits =
      (GLYPH_HALF_WIDTH_UNITS * Math.cos(Math.abs(ry)) +
        GLYPH_HALF_DEPTH_UNITS * Math.sin(Math.abs(ry))) *
      HOVER_SCALE_MULT;

    return { i, u, xUnits, z, ry, rz, halfWidthUnits };
  });

  // Closed-form exact perspective-compensated maximum scale so outer edges stay inside maxHalfScreenX
  let baseScale = Math.min(safeVh * 0.21, 134);
  for (const item of perLetter) {
    const worstZ = item.z + hoverZPop;
    const projScale = safeDist / Math.max(120, safeDist - worstZ);
    const outerUnits = Math.abs(item.xUnits) + item.halfWidthUnits;
    if (outerUnits > 0) {
      const limit = maxHalfScreenX / (outerUnits * projScale);
      if (limit < baseScale) {
        baseScale = limit;
      }
    }
  }
  baseScale = clamp(baseScale, 24, 134);

  // Place the curved ribbon comfortably across the lower-center front of the Macaron
  const centerYBase = macaronWorldY - Math.min(48, safeVh * 0.055);
  const smileLift = baseScale * 0.42;

  const poses: HeroArcLetterPose[] = perLetter.map((item) => {
    const smileY = item.u * item.u * smileLift;
    const microY = MICRO_WAVE_UNITS[item.i % MICRO_WAVE_UNITS.length] * baseScale;
    return {
      index: item.i,
      x: item.xUnits * baseScale,
      y: centerYBase + smileY + microY,
      z: item.z,
      scale: baseScale,
      ry: item.ry,
      rz: item.rz,
      hoverZPop,
    };
  });

  return { baseScale, poses };
}

/**
 * Computes perspective-safe horizontal and floor bounds in world coordinates at depth `z`
 * for Stage 1B (when letters drop onto the Hero floor after clicking).
 */
export function computeHeroDropBoundsAtZ(
  vw: number,
  vh: number,
  cameraDist: number,
  z: number,
  worldScale: number
): { leftBound: number; rightBound: number; floorY: number } {
  const safeDist = Math.max(300, cameraDist);
  const depthScale = Math.max(0.4, (safeDist - z) / safeDist);
  const edgePadCss = Math.max(20, vw * 0.04);
  const halfExtentWorld = worldScale * 0.62;

  const halfScreenWorldX = (vw * 0.5 - edgePadCss) * depthScale;
  const leftBound = -Math.max(0, halfScreenWorldX - halfExtentWorld);
  const rightBound = Math.max(0, halfScreenWorldX - halfExtentWorld);

  const bottomPadCss = Math.max(42, vh * 0.06);
  const floorY = -(vh * 0.5 - bottomPadCss) * depthScale + worldScale * 0.64;

  return { leftBound, rightBound, floorY };
}
