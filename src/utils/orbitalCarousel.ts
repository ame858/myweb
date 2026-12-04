export interface OrbitalCarouselState {
  /** Current orbital ring rotation in radians (0 = item 0 front-and-center) */
  angleRad: number;
  /** Angular velocity in rad/s */
  velocityRad: number;
  /** Target snapped angle when user clicks a card or nav button, or null during free drag */
  targetAngleRad: number | null;
  /** True while user is actively pointer-dragging the 3D orbital ring */
  isDragging: boolean;
}

export interface OrbitalCarouselItemPose {
  index: number;
  /** Signed shortest angle from front center in [-PI, PI] */
  relAngleRad: number;
  xPx: number;
  yPx: number;
  zPx: number;
  rotateYDeg: number;
  /** Subtle sculptural Z-roll on receding depth panes (0 at front) */
  rotateZDeg: number;
  scale: number;
  opacity: number;
  /** Optical Depth-of-Field bokeh blur in px (0 at focal center, higher in background) */
  blurPx: number;
  /** Subtle luminance focus pull (1.0 front -> 0.78 deep background) */
  brightness: number;
  zIndex: number;
  /** 1 at exact front center, 0 at exact back */
  frontFactor: number;
  isFront: boolean;
}

export interface DepthWallEntrancePose {
  translateYPx: number;
  rotateXDeg: number;
  extraBlurPx: number;
  scaleMult: number;
  opacityMult: number;
}

const TWO_PI = Math.PI * 2;

export function wrapSignedAngle(angleRad: number): number {
  if (!Number.isFinite(angleRad)) return 0;
  let a = ((angleRad + Math.PI) % TWO_PI + TWO_PI) % TWO_PI - Math.PI;
  if (a < -Math.PI) a += TWO_PI;
  return a;
}

export function getNearestOrbitalIndex(angleRad: number, itemCount: number): number {
  const n = Math.max(1, Math.floor(itemCount));
  const step = TWO_PI / n;
  const raw = Math.round(angleRad / step);
  return ((raw % n) + n) % n;
}

/**
 * Computes the target orbital angle closest to currentAngleRad that brings targetIndex
 * directly to the front-center stage without spinning the long way around.
 */
export function shortestOrbitalAngleForIndex(
  currentAngleRad: number,
  targetIndex: number,
  itemCount: number
): number {
  const n = Math.max(1, Math.floor(itemCount));
  const step = TWO_PI / n;
  const normalizedTarget = (((targetIndex % n) + n) % n) * step;
  const delta = wrapSignedAngle(normalizedTarget - currentAngleRad);
  return currentAngleRad + delta;
}

/**
 * Steps smooth inertial rotation + magnetic spring snap for the 3D Orbital Carousel.
 */
export function stepOrbitalCarouselAngle(
  state: OrbitalCarouselState,
  dtSec: number,
  itemCount: number
): OrbitalCarouselState {
  const dt = Math.max(0.001, Math.min(0.05, Number.isFinite(dtSec) ? dtSec : 0.016));
  const n = Math.max(1, Math.floor(itemCount));
  const step = TWO_PI / n;

  if (state.isDragging) {
    return {
      ...state,
      targetAngleRad: null,
    };
  }

  // If explicit target is active (card click / arrow nav), critically damp toward it
  if (state.targetAngleRad !== null) {
    const diff = state.targetAngleRad - state.angleRad;
    const nextAngle = state.angleRad + diff * (1 - Math.exp(-7.8 * dt));
    const settled = Math.abs(diff) < 0.0008;
    return {
      angleRad: settled ? state.targetAngleRad : nextAngle,
      velocityRad: settled ? 0 : diff * 4.6,
      targetAngleRad: settled ? null : state.targetAngleRad,
      isDragging: false,
    };
  }

  // Free coast with viscous damping, then gently magnetically snap to nearest slot
  let nextVel = state.velocityRad * Math.exp(-4.5 * dt);
  let nextAngle = state.angleRad + nextVel * dt;

  const nearestSlotAngle = Math.round(nextAngle / step) * step;
  const snapError = nearestSlotAngle - nextAngle;

  if (Math.abs(nextVel) < 0.55) {
    nextAngle += snapError * (1 - Math.exp(-6.0 * dt));
    nextVel *= Math.exp(-5.8 * dt);
    if (Math.abs(snapError) < 0.0008 && Math.abs(nextVel) < 0.002) {
      nextAngle = nearestSlotAngle;
      nextVel = 0;
    }
  }

  return {
    angleRad: nextAngle,
    velocityRad: nextVel,
    targetAngleRad: null,
    isDragging: false,
  };
}

/**
 * Evaluates 3D spatial depth-of-field transforms for all N floating glass films.
 */
export function computeOrbitalCarouselPoses(
  orbitAngleRad: number,
  itemCount: number,
  stageWidth: number
): OrbitalCarouselItemPose[] {
  const n = Math.max(1, Math.floor(itemCount));
  const step = TWO_PI / n;
  const w = Math.max(320, Number.isFinite(stageWidth) ? stageWidth : 1280);

  // Calibrated spatial ellipse radii: focal film commands center while side bokeh planes float gracefully wide
  const radiusX = Math.min(470, Math.max(185, w * 0.345));
  const radiusZ = Math.min(310, Math.max(140, w * 0.235));

  const poses: OrbitalCarouselItemPose[] = [];
  let bestIdx = 0;
  let bestFront = -1;

  for (let i = 0; i < n; i++) {
    const relAngleRad = wrapSignedAngle(i * step - orbitAngleRad);
    const cosA = Math.cos(relAngleRad);
    const sinA = Math.sin(relAngleRad);
    const frontFactor = (cosA + 1) * 0.5; // 1 = exact front, 0 = exact back
    const depthAway = 1 - frontFactor;

    const xPx = sinA * radiusX;
    // Sculptural depth arc lift on receding glass planes
    const yPx = depthAway * -26;
    const zPx = (cosA - 1) * radiusZ; // Front sits at z=0 (razor-crisp), back recedes deep into bokeh
    const rotateYDeg = -sinA * 34 * (0.45 + 0.55 * frontFactor);
    const rotateZDeg = sinA * 3.4 * Math.pow(depthAway, 0.65);
    const scale = 0.54 + 0.46 * Math.pow(frontFactor, 0.88);
    const opacity = 0.16 + 0.84 * Math.pow(frontFactor, 1.25);

    // Optical Depth-of-Field: crystal sharp within front lock, smoothly pulls into bokeh as planes recede
    const blurRaw = Math.max(0, depthAway - 0.04) / 0.96;
    const blurPx = Number((Math.pow(blurRaw, 1.35) * 8.5).toFixed(2));
    const brightness = Number((0.76 + 0.24 * Math.pow(frontFactor, 0.75)).toFixed(3));
    const zIndex = Math.round(10 + frontFactor * 30);

    if (frontFactor > bestFront) {
      bestFront = frontFactor;
      bestIdx = i;
    }

    poses.push({
      index: i,
      relAngleRad,
      xPx,
      yPx,
      zPx,
      rotateYDeg,
      rotateZDeg,
      scale,
      opacity,
      blurPx,
      brightness,
      zIndex,
      frontFactor,
      isFront: false,
    });
  }

  if (poses[bestIdx]) {
    poses[bestIdx].isFront = true;
  }

  return poses;
}

/**
 * Computes staggered 3D scroll-driven unfold entrance for each floating glass film
 * as the showcase enters the viewport (0 = tucked tilted below in mist, 1 = fully levitated).
 */
export function computeDepthWallEntrance(
  entranceProgress: number,
  frontFactor: number
): DepthWallEntrancePose {
  const p = Math.max(0, Math.min(1, Number.isFinite(entranceProgress) ? entranceProgress : 1));
  // Front hero film leads slightly; deeper bokeh panes follow gracefully
  const staggerDelay = (1 - Math.max(0, Math.min(1, frontFactor))) * 0.18;
  const local = Math.max(0, Math.min(1, (p - staggerDelay) / Math.max(0.01, 1 - staggerDelay)));
  const eased = 1 - Math.pow(1 - local, 3);
  const rem = 1 - eased;

  return {
    translateYPx: Number((rem * 115).toFixed(2)),
    rotateXDeg: Number((rem * 14).toFixed(2)),
    extraBlurPx: Number((rem * 7).toFixed(2)),
    scaleMult: Number((0.88 + 0.12 * eased).toFixed(4)),
    opacityMult: Number((0.08 + 0.92 * eased).toFixed(3)),
  };
}
