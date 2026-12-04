export interface SimpleRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface VelvetRevealTransform {
  translateX: number;
  translateY: number;
  scaleX: number;
  scaleY: number;
  rotateXDeg: number;
  rotateYDeg: number;
  foldSheenOpacity: number;
  borderRadiusPx: number;
  cssTransform: string;
}

export interface Zone4ExitTransform {
  opacity: number;
  translateYPx: number;
  scale: number;
  spotlightGrowScaleY: number;
}

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function smoothstep(x: number, edge0: number, edge1: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Compute GPU-composited 3D perspective fold / velvet unfold transform
 * transitioning cleanly from Zone 2's preview window into Zone 3's cinema stage,
 * then handing off seamlessly to subtle pointer-driven 3D tilt when settled.
 */
export function computeVelvetRevealTransform(params: {
  progress: number;
  startRect: SimpleRect | null;
  targetRect: SimpleRect | null;
  pointerX01: number;
  pointerY01: number;
  pointerHoverMix: number;
}): VelvetRevealTransform {
  const p = clamp01(params.progress);
  const hoverMix = clamp01(params.pointerHoverMix);
  const px = clamp01(params.pointerX01) - 0.5;
  const py = clamp01(params.pointerY01) - 0.5;

  // Smooth S-curve with brisk initial lift (Lusion-style origami unfold)
  const inv = 1 - p;
  const eased = (1 - inv * inv * inv) * 0.48 + (p * p * (3 - 2 * p)) * 0.52;

  let tx = 0;
  let ty = 0;
  let sx = 1;
  let sy = 1;

  if (params.startRect && params.targetRect && params.targetRect.width > 1 && params.targetRect.height > 1) {
    const startCx = params.startRect.left + params.startRect.width * 0.5;
    const startCy = params.startRect.top + params.startRect.height * 0.5;
    const targetCx = params.targetRect.left + params.targetRect.width * 0.5;
    const targetCy = params.targetRect.top + params.targetRect.height * 0.5;

    const baseSx = Math.max(0.18, Math.min(1.2, params.startRect.width / params.targetRect.width));
    const baseSy = Math.max(0.18, Math.min(1.2, params.startRect.height / params.targetRect.height));

    tx = (startCx - targetCx) * (1 - eased) || 0;
    ty = (startCy - targetCy) * (1 - eased) || 0;
    sx = baseSx + (1 - baseSx) * eased;
    sy = baseSy + (1 - baseSy) * eased;
  }

  // Origami / velvet 3D fold arc peaks softly mid-flight and lands perfectly flat at p = 1
  const foldArc = Math.sin(p * Math.PI);
  const settledTiltMask = smoothstep(p, 0.82, 0.99) * hoverMix;

  const foldRotateX = foldArc * 10.5;
  const foldRotateY = -foldArc * 8.5;

  const tiltRotateY = px * 6.8 * settledTiltMask;
  const tiltRotateX = -py * 5.2 * settledTiltMask;

  const rotateXDeg = foldRotateX + tiltRotateX;
  const rotateYDeg = foldRotateY + tiltRotateY;

  // Soft velvet highlight sweep peaks mid-fold then disappears cleanly
  const foldSheenOpacity = Number((foldArc * 0.32).toFixed(3));
  const borderRadiusPx = Number((24 + 4 * eased).toFixed(1));

  const cssTransform =
    `perspective(1400px) translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0px) ` +
    `rotateX(${rotateXDeg.toFixed(2)}deg) rotateY(${rotateYDeg.toFixed(2)}deg) ` +
    `scale3d(${sx.toFixed(4)}, ${sy.toFixed(4)}, 1)`;

  return {
    translateX: tx,
    translateY: ty,
    scaleX: sx,
    scaleY: sy,
    rotateXDeg,
    rotateYDeg,
    foldSheenOpacity,
    borderRadiusPx,
    cssTransform,
  };
}

/**
 * Compute dramatic Zone 4 -> Zone 5 scroll handoff:
 * Orbital Vitrine gracefully recedes upward & dims as the dark spotlight stage rises.
 */
export function computeZone4ExitTransition(blackout01: number): Zone4ExitTransform {
  const b = clamp01(blackout01);
  const exitCurve = smoothstep(b, 0.14, 0.84);
  const opacity = Number(Math.max(0.06, 1 - exitCurve * 0.94).toFixed(3));
  const translateYPx = Number((-46 * exitCurve).toFixed(1));
  const scale = Number((1 - 0.055 * exitCurve).toFixed(4));
  const spotlightGrowScaleY = Number((0.45 + 0.55 * smoothstep(b, 0.25, 0.92)).toFixed(4));

  return {
    opacity,
    translateYPx,
    scale,
    spotlightGrowScaleY,
  };
}
