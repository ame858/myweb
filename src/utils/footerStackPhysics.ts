export interface StackPlatformPose {
  tier: 0 | 1 | 2;
  xUnits: number;
  yUnits: number;
  zOffset: number;
  rx: number;
  ry: number;
  rz: number;
}

export interface RectBounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
}

export interface PedestalLayout {
  cssLetterScale: number;
  pedestalCenterDomX: number;
  deckTopDomY: number;
  minLetterDomX: number;
  maxLetterDomX: number;
}

export interface FooterLetterSlotTarget {
  worldX: number;
  floorWorldY: number;
  worldZ: number;
  worldScale: number;
  leftWorldBound: number;
  rightWorldBound: number;
}

export interface FooterLetterPhysicsState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  scale: number;
  footerInitialized: boolean;
  lastSlotFloorY: number | null;
  isSettledOnFloor: boolean;
  footerTargetRx: number;
  footerTargetRy: number;
  footerTargetRz: number;
  pushCooldown: number;
  /** Optional elapsed airborne time for sinusoidal gold-leaf flutter */
  airTime?: number;
  /** Optional 0..1 velvet micro-cushion decay triggered upon soft touchdown */
  touchdownPulse?: number;
}

export interface FooterPointerNudge {
  pointerWorldX: number;
  pointerWorldY: number;
  pointerVelX: number;
  pointerVelY: number;
}

// 3-Tier Pyramid Stack resting gracefully on the Champagne-Gold Horizon Blade:
// Tier 0 (base 4: M Y U N) -> Tier 1 (middle 2: A M) -> Tier 2 (crown: E)
export const STACK_PLATFORM_POSES: StackPlatformPose[] = [
  { tier: 0, xUnits: -1.72, yUnits: 0.65, zOffset: 44, rx: 0.04, ry: 0.12, rz: -0.05 },
  { tier: 0, xUnits: -0.58, yUnits: 0.65, zOffset: 54, rx: -0.03, ry: -0.1, rz: 0.04 },
  { tier: 0, xUnits: 0.58, yUnits: 0.65, zOffset: 48, rx: 0.03, ry: 0.11, rz: -0.04 },
  { tier: 0, xUnits: 1.72, yUnits: 0.65, zOffset: 52, rx: -0.04, ry: -0.12, rz: 0.06 },
  { tier: 1, xUnits: -0.66, yUnits: 1.88, zOffset: 60, rx: -0.05, ry: -0.14, rz: 0.07 },
  { tier: 1, xUnits: 0.66, yUnits: 1.88, zOffset: 66, rx: 0.05, ry: 0.14, rz: -0.07 },
  { tier: 2, xUnits: 0.0, yUnits: 3.09, zOffset: 72, rx: 0.04, ry: 0.1, rz: -0.05 },
];

// Aerodynamic Weightless Gold-Leaf Drift constants (soft gravity + viscous air drag + velvet stop)
export const GOLD_LEAF_GRAVITY = 780;
export const GOLD_LEAF_TERMINAL_FALL_SPEED = 270;
const BASE_SPAN_UNITS = 4.78;
const LETTER_HALF_WIDTH_UNITS = 0.58;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

export function shortestAngleDiff(current: number, target: number): number {
  let diff = (target - current) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Determines whether the footer horizon blade is sufficiently in view to
 * receive and display the 3D letters descending through the overhead spotlight.
 */
export function shouldEnterFooterMode(
  scrollProgress: number,
  collectorRect: RectBounds | null,
  pedestalRect: RectBounds | null,
  vh: number
): boolean {
  if (scrollProgress <= 0.62 || !collectorRect || !pedestalRect) {
    return false;
  }
  if (collectorRect.height < 40 || pedestalRect.width < 60) {
    return false;
  }
  return pedestalRect.top < vh + 140 && collectorRect.bottom > 60;
}

/**
 * Computes CSS-pixel layout metrics anchored directly to the champagne-gold horizon blade DOM rect
 * so all 4 base letters always fit cleanly inside the illuminated span.
 */
export function computePedestalLayout(
  pedestalRect: RectBounds,
  collectorRect: RectBounds
): PedestalLayout {
  const capInset = Math.min(pedestalRect.height * 0.45, 18);
  const usableDeckWidth = Math.max(120, pedestalRect.width - capInset * 2);

  const scaleByPedestal = usableDeckWidth / BASE_SPAN_UNITS;
  const scaleByHeight = Math.max(24, collectorRect.height * 0.215);
  const cssLetterScale = clamp(Math.min(scaleByPedestal, scaleByHeight, 64), 22, 64);

  const pedestalCenterDomX = pedestalRect.left + pedestalRect.width * 0.5;
  // Seat letters cleanly on the top edge of the razor-thin champagne-gold light blade
  const deckTopDomY = pedestalRect.top + 3;

  const halfLetterMargin = cssLetterScale * LETTER_HALF_WIDTH_UNITS;
  const rawMinX = pedestalRect.left + capInset + halfLetterMargin;
  const rawMaxX = pedestalRect.right - capInset - halfLetterMargin;

  const minLetterDomX = rawMinX <= rawMaxX ? rawMinX : pedestalCenterDomX;
  const maxLetterDomX = rawMinX <= rawMaxX ? rawMaxX : pedestalCenterDomX;

  return {
    cssLetterScale,
    pedestalCenterDomX,
    deckTopDomY,
    minLetterDomX,
    maxLetterDomX,
  };
}

/**
 * Converts a CSS-pixel target on the horizon blade into exact Three.js world coordinates
 * at depth `pose.zOffset`, compensating for perspective projection so letters rest
 * pixel-aligned ON TOP of the light blade with zero perspective drift.
 */
export function computeFooterSlotTarget(
  pose: StackPlatformPose,
  layout: PedestalLayout,
  vw: number,
  vh: number,
  cameraDist: number
): FooterLetterSlotTarget {
  const safeDist = Math.max(200, cameraDist);
  // Converge depth scatter on narrow mobile viewports so wide-angle FOV never misaligns the 4 base letters
  const effectiveZOffset = vw < 640 ? pose.zOffset * 0.42 : pose.zOffset;
  const z = Math.min(effectiveZOffset, safeDist * 0.45);
  const depthScale = (safeDist - z) / safeDist;

  const rawSlotDomX = layout.pedestalCenterDomX + pose.xUnits * layout.cssLetterScale;
  const slotDomX = clamp(rawSlotDomX, layout.minLetterDomX, layout.maxLetterDomX);
  const slotDomY = layout.deckTopDomY - pose.yUnits * layout.cssLetterScale;

  const worldX = (slotDomX - vw * 0.5) * depthScale;
  const floorWorldY = (vh * 0.5 - slotDomY) * depthScale;
  const worldScale = layout.cssLetterScale * depthScale;

  const leftWorldBound = (layout.minLetterDomX - vw * 0.5) * depthScale;
  const rightWorldBound = (layout.maxLetterDomX - vw * 0.5) * depthScale;

  return {
    worldX,
    floorWorldY,
    worldZ: z,
    worldScale,
    leftWorldBound,
    rightWorldBound,
  };
}

/**
 * Advances one 3D letter in Footer Spotlight Mode using Weightless Gold-Leaf Drift physics:
 * 1. Letters glide down sequentially from inside the overhead spotlight beam with low terminal velocity
 *    and delicate sinusoidal leaf-flutter sway (reminiscent of the Gold Leaf film).
 * 2. Touchdown on the champagne-gold light blade is VELVET-SOFT (zero harsh clunk bounce),
 *    triggering a gentle `touchdownPulse` cushion & shimmer ripple.
 * 3. Unconditional floor catch (`y >= target.floorWorldY`) and horizontal bounds containment.
 */
export function stepFooterLetterPhysics(
  node: FooterLetterPhysicsState,
  pose: StackPlatformPose,
  target: FooterLetterSlotTarget,
  index: number,
  totalLetters: number,
  dt: number,
  nudge?: FooterPointerNudge
): boolean {
  const safeDt = clamp(dt, 0.001, 0.05);

  if (!node.footerInitialized) {
    node.footerInitialized = true;
    node.isSettledOnFloor = false;
    node.footerTargetRx = pose.rx;
    node.footerTargetRy = pose.ry;
    node.footerTargetRz = pose.rz;
    node.airTime = 0;
    node.touchdownPulse = 0;

    // Gentle staggered starting altitude inside the spotlight column (tier-by-tier gold-leaf cascade)
    const leafOffset = (index - (totalLetters - 1) * 0.5) * 14;
    node.x = clamp(target.worldX + leafOffset, target.leftWorldBound, target.rightWorldBound);
    const dropHeight = 130 + pose.tier * 66 + (index % 3) * 18;
    node.y = target.floorWorldY + dropHeight;
    node.z = target.worldZ;
    node.scale = target.worldScale;

    node.vx = (target.worldX - node.x) * 0.9;
    node.vy = -88 - pose.tier * 14;
    node.vz = 0;

    // Delicate angled gold-leaf entry tilt
    const dir = index % 2 === 0 ? 1 : -1;
    node.rx = pose.rx + dir * 0.34;
    node.ry = pose.ry - dir * 0.48;
    node.rz = pose.rz + dir * 0.26;
    node.vrx = -dir * 0.65;
    node.vry = dir * 0.85;
    node.vrz = -dir * 0.55;
    node.lastSlotFloorY = target.floorWorldY;
  }

  node.airTime = (node.airTime ?? 0) + safeDt;
  if ((node.touchdownPulse ?? 0) > 0) {
    node.touchdownPulse = Math.max(0, (node.touchdownPulse ?? 0) - safeDt * 1.9);
  }

  // Carry already-landed letters smoothly with the horizon blade as the user scrolls
  if (node.lastSlotFloorY !== null) {
    const deltaFloorY = target.floorWorldY - node.lastSlotFloorY;
    if (node.isSettledOnFloor && Math.abs(deltaFloorY) < 160) {
      node.y += deltaFloorY;
    } else if (deltaFloorY > 0 && node.y < target.floorWorldY) {
      node.y = target.floorWorldY;
    }
  }
  node.lastSlotFloorY = target.floorWorldY;

  const heightAboveFloor = Math.max(0, node.y - target.floorWorldY);

  // Soft gold-leaf gravity + viscous air drag (terminal glide velocity capped cleanly)
  node.vy -= GOLD_LEAF_GRAVITY * safeDt;
  if (node.vy < -GOLD_LEAF_TERMINAL_FALL_SPEED) {
    node.vy = -GOLD_LEAF_TERMINAL_FALL_SPEED;
  }
  // Gentle upward air resistance if lifted by cursor breeze
  if (node.vy > 0) {
    node.vy *= Math.exp(-2.8 * safeDt);
  }

  // Delicate sinusoidal leaf flutter while airborne, smoothly fading out before landing
  const flutterMix = clamp((heightAboveFloor - 18) / 95, 0, 1);
  const flutterForce =
    Math.sin((node.airTime ?? 0) * 3.2 + index * 1.17) * 68 * flutterMix;

  // Silky horizontal centering onto the letter's spotlight slot
  node.vx += ((target.worldX - node.x) * 24 + flutterForce - node.vx * 6.2) * safeDt;

  // Graceful cursor breeze: sweeping across a settled letter gently floats & spins it like weightless gold leaf
  if (nudge) {
    const dxMouse = node.x - nudge.pointerWorldX;
    const dyMouse = node.y - nudge.pointerWorldY;
    const distMouse = Math.hypot(dxMouse, dyMouse);
    const pushRadius = target.worldScale * 0.92;
    const cursorSpeed = Math.hypot(nudge.pointerVelX, nudge.pointerVelY);

    if (distMouse < pushRadius && node.pushCooldown <= 0 && cursorSpeed > 65) {
      node.pushCooldown = 0.22;
      node.isSettledOnFloor = false;
      const pushVx = clamp(nudge.pointerVelX * 0.22, -240, 240);
      const pushVy = clamp(120 + cursorSpeed * 0.11, 120, 245);
      node.vx += pushVx;
      node.vy = Math.max(node.vy, pushVy);
      node.vrz += clamp(-pushVx * 0.005, -1.8, 1.8);
      node.vry += (index % 2 === 0 ? 1 : -1) * 1.15;
    }
  }

  node.x += node.vx * safeDt;
  node.y += node.vy * safeDt;
  node.z = damp(node.z, target.worldZ, 6.5, safeDt);
  node.scale = damp(node.scale, target.worldScale, 8.5, safeDt);

  // Strict horizontal containment within the illuminated horizon blade span
  if (node.x < target.leftWorldBound) {
    node.x = target.leftWorldBound;
    node.vx = Math.abs(node.vx) * 0.28;
  } else if (node.x > target.rightWorldBound) {
    node.x = target.rightWorldBound;
    node.vx = -Math.abs(node.vx) * 0.28;
  }

  // UNCONDITIONAL velvet touchdown: zero harsh clunk bounce, kisses the champagne-gold blade softly
  let landed = false;
  if (node.y <= target.floorWorldY) {
    const impactSpeed = Math.abs(node.vy);
    node.y = target.floorWorldY;
    node.vy = 0;
    if (!node.isSettledOnFloor && impactSpeed > 18) {
      node.touchdownPulse = clamp(impactSpeed / GOLD_LEAF_TERMINAL_FALL_SPEED, 0.35, 1.0);
    }
    node.isSettledOnFloor = true;
    landed = true;
  } else if (node.y > target.floorWorldY + 6) {
    node.isSettledOnFloor = false;
  }

  // Graceful slow-motion rotation while gliding, silky velvet alignment as it approaches the blade
  if (heightAboveFloor > 24) {
    const swayTilt = Math.cos((node.airTime ?? 0) * 3.2 + index * 1.17) * 0.18 * flutterMix;
    node.rx += node.vrx * safeDt;
    node.ry += node.vry * safeDt;
    node.rz += (node.vrz + swayTilt) * safeDt;
    node.vrx *= Math.exp(-2.2 * safeDt);
    node.vry *= Math.exp(-2.0 * safeDt);
    node.vrz *= Math.exp(-2.2 * safeDt);
  } else {
    node.rx += shortestAngleDiff(node.rx, node.footerTargetRx) * Math.min(1, safeDt * 9.5);
    node.ry += shortestAngleDiff(node.ry, node.footerTargetRy) * Math.min(1, safeDt * 9.5);
    node.rz += (shortestAngleDiff(node.rz, node.footerTargetRz) * 8.5 + node.vrz) * safeDt;
    node.vrx *= 0.78;
    node.vry *= 0.78;
    node.vrz *= 0.78;
  }

  return landed;
}
