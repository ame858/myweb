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
}

export interface FooterPointerNudge {
  pointerWorldX: number;
  pointerWorldY: number;
  pointerVelX: number;
  pointerVelY: number;
}

// 3-Tier Pyramid Stack resting solidly on the Footer Biscuit Platform:
// Tier 0 (base 4: M Y U N) -> Tier 1 (middle 2: A M) -> Tier 2 (crown: E)
// Glyph half-height is 0.55 + bevelSize 0.085 = 0.635; yUnits=0.65 seats bottom bevel flush on deck.
export const STACK_PLATFORM_POSES: StackPlatformPose[] = [
  { tier: 0, xUnits: -1.72, yUnits: 0.65, zOffset: 44, rx: 0.04, ry: 0.12, rz: -0.05 },
  { tier: 0, xUnits: -0.58, yUnits: 0.65, zOffset: 54, rx: -0.03, ry: -0.1, rz: 0.04 },
  { tier: 0, xUnits: 0.58, yUnits: 0.65, zOffset: 48, rx: 0.03, ry: 0.11, rz: -0.04 },
  { tier: 0, xUnits: 1.72, yUnits: 0.65, zOffset: 52, rx: -0.04, ry: -0.12, rz: 0.06 },
  { tier: 1, xUnits: -0.66, yUnits: 1.88, zOffset: 60, rx: -0.05, ry: -0.14, rz: 0.07 },
  { tier: 1, xUnits: 0.66, yUnits: 1.88, zOffset: 66, rx: 0.05, ry: 0.14, rz: -0.07 },
  { tier: 2, xUnits: 0.0, yUnits: 3.09, zOffset: 72, rx: 0.04, ry: 0.1, rz: -0.05 },
];

const FOOTER_GRAVITY = 2150;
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
 * Determines whether the footer biscuit pedestal is sufficiently in view to
 * catch and display the stacked 3D letters.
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
  // Activate once the pedestal itself approaches or enters the viewport
  return pedestalRect.top < vh + 140 && collectorRect.bottom > 60;
}

/**
 * Computes CSS-pixel layout metrics anchored directly to the biscuit pedestal DOM rect
 * so all 4 base letters always fit comfortably inside the flat top of the pedestal.
 */
export function computePedestalLayout(
  pedestalRect: RectBounds,
  collectorRect: RectBounds
): PedestalLayout {
  const capInset = Math.min(pedestalRect.height * 0.45, 18);
  const usableDeckWidth = Math.max(120, pedestalRect.width - capInset * 2);

  const scaleByPedestal = usableDeckWidth / BASE_SPAN_UNITS;
  const scaleByHeight = Math.max(32, collectorRect.height * 0.215);
  const cssLetterScale = clamp(Math.min(scaleByPedestal, scaleByHeight, 64), 30, 64);

  const pedestalCenterDomX = pedestalRect.left + pedestalRect.width * 0.5;
  // Seat letters cleanly onto the upper highlight surface of the biscuit plinth
  const deckTopDomY = pedestalRect.top + 3;

  const halfLetterMargin = cssLetterScale * LETTER_HALF_WIDTH_UNITS;
  const rawMinX = pedestalRect.left + capInset + halfLetterMargin;
  const rawMaxX = pedestalRect.right - capInset - halfLetterMargin;

  // Safeguard if pedestal is extremely narrow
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
 * Converts a CSS-pixel target on the pedestal into exact Three.js world coordinates
 * at depth `pose.zOffset`, compensating for perspective projection so letters sit
 * pixel-aligned ON TOP of the DOM pedestal with zero downward/sideways perspective drift.
 */
export function computeFooterSlotTarget(
  pose: StackPlatformPose,
  layout: PedestalLayout,
  vw: number,
  vh: number,
  cameraDist: number
): FooterLetterSlotTarget {
  const safeDist = Math.max(200, cameraDist);
  const z = Math.min(pose.zOffset, safeDist * 0.45);
  // Perspective unprojection scale: at z > 0 (closer to camera), divide by dist/(dist-z)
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
 * Advances one 3D letter in Footer Collector Mode by `dt` seconds.
 *
 * Key guarantees:
 * 1. Letters drop in from ABOVE the pedestal (tiered cascade) rather than bursting from below,
 *    eliminating the one-way gate bug where scrolling caused letters to fall into the abyss.
 * 2. Floor collision (`y >= target.floorWorldY`) is UNCONDITIONAL every frame.
 * 3. Horizontal bounds (`[leftWorldBound, rightWorldBound]`) strictly match the biscuit pedestal.
 * 4. Resting letters track smooth vertical scroll motion of the pedestal without jitter or sinking.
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

    const spreadOffset = (index - (totalLetters - 1) * 0.5) * 10;
    node.x = clamp(target.worldX + spreadOffset, target.leftWorldBound, target.rightWorldBound);
    // Drop cleanly from ABOVE the pedestal in a crisp tier-by-tier cascade:
    // Tier 0 lands first, Tier 1 lands on Tier 0, Tier 2 crowns the stack.
    const dropHeight = 140 + pose.tier * 82 + (index % 2) * 22;
    node.y = target.floorWorldY + dropHeight;
    node.z = target.worldZ;
    node.scale = target.worldScale;

    node.vx = (target.worldX - node.x) * 1.6;
    node.vy = -180 - pose.tier * 40;
    node.vz = 0;

    const dir = index % 2 === 0 ? 1 : -1;
    node.rx = pose.rx + dir * 0.24;
    node.ry = pose.ry - dir * 0.36;
    node.rz = pose.rz + dir * 0.28;
    node.vrx = -dir * 1.4;
    node.vry = dir * 1.8;
    node.vrz = -dir * 1.6;
    node.lastSlotFloorY = target.floorWorldY;
  }

  // Carry already-landed letters smoothly with the pedestal as the user scrolls up/down
  if (node.lastSlotFloorY !== null) {
    const deltaFloorY = target.floorWorldY - node.lastSlotFloorY;
    if (node.isSettledOnFloor && Math.abs(deltaFloorY) < 160) {
      node.y += deltaFloorY;
    } else if (deltaFloorY > 0 && node.y < target.floorWorldY) {
      node.y = target.floorWorldY;
    }
  }
  node.lastSlotFloorY = target.floorWorldY;

  // Apply gravity & horizontal centering spring onto the letter's pedestal slot
  node.vy -= FOOTER_GRAVITY * safeDt;
  node.vx += ((target.worldX - node.x) * 30 - node.vx * 6.4) * safeDt;

  // Optional mouse-sweep nudge pops settled letters playfully before they land back on the pedestal
  if (nudge) {
    const dxMouse = node.x - nudge.pointerWorldX;
    const dyMouse = node.y - nudge.pointerWorldY;
    const distMouse = Math.hypot(dxMouse, dyMouse);
    const pushRadius = target.worldScale * 0.88;
    const cursorSpeed = Math.hypot(nudge.pointerVelX, nudge.pointerVelY);

    if (distMouse < pushRadius && node.pushCooldown <= 0 && cursorSpeed > 65) {
      node.pushCooldown = 0.16;
      node.isSettledOnFloor = false;
      const pushVx = clamp(nudge.pointerVelX * 0.34, -360, 360);
      const pushVy = clamp(180 + cursorSpeed * 0.16, 180, 420);
      node.vx += pushVx;
      node.vy = Math.max(node.vy, pushVy);
      node.vrz += clamp(-pushVx * 0.008, -3.6, 3.6);
      node.vry += (index % 2 === 0 ? 1 : -1) * 1.8;
    }
  }

  node.x += node.vx * safeDt;
  node.y += node.vy * safeDt;
  node.z = damp(node.z, target.worldZ, 7.5, safeDt);
  node.scale = damp(node.scale, target.worldScale, 9.0, safeDt);

  // Strict horizontal containment within the biscuit pedestal surface
  if (node.x < target.leftWorldBound) {
    node.x = target.leftWorldBound;
    node.vx = Math.abs(node.vx) * 0.45;
  } else if (node.x > target.rightWorldBound) {
    node.x = target.rightWorldBound;
    node.vx = -Math.abs(node.vx) * 0.45;
  }

  // UNCONDITIONAL solid floor catch: a letter can NEVER sink below its pedestal tier
  let landed = false;
  if (node.y <= target.floorWorldY) {
    node.y = target.floorWorldY;
    if (node.vy < -120) {
      node.vy = -node.vy * 0.3;
      node.vrz += clamp((target.worldX - node.x) * 0.015, -1.2, 1.2);
      node.isSettledOnFloor = false;
    } else {
      node.vy = 0;
      node.isSettledOnFloor = true;
    }
    landed = true;
  } else if (node.y > target.floorWorldY + 6) {
    node.isSettledOnFloor = false;
  }

  // Rotation dynamics: free tumble while airborne, crisp upright settle when resting on pedestal
  if (node.y > target.floorWorldY + 14) {
    node.rx += node.vrx * safeDt;
    node.ry += node.vry * safeDt;
    node.rz += node.vrz * safeDt;
    node.vrx *= 0.98;
    node.vry *= 0.98;
    node.vrz *= 0.98;
  } else {
    node.rx += shortestAngleDiff(node.rx, node.footerTargetRx) * Math.min(1, safeDt * 10);
    node.ry += shortestAngleDiff(node.ry, node.footerTargetRy) * Math.min(1, safeDt * 10);
    node.rz += (shortestAngleDiff(node.rz, node.footerTargetRz) * 9 + node.vrz) * safeDt;
    node.vrx *= 0.78;
    node.vry *= 0.78;
    node.vrz *= 0.8;
  }

  return landed;
}
