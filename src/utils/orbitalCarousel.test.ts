import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDepthWallEntrance,
  computeOrbitalCarouselPoses,
  getNearestOrbitalIndex,
  shortestOrbitalAngleForIndex,
  stepOrbitalCarouselAngle,
} from './orbitalCarousel';

test('computeOrbitalCarouselPoses places front card at exact center with full scale and side cards symmetrically', () => {
  const poses = computeOrbitalCarouselPoses(0, 4, 1440);
  assert.equal(poses.length, 4);

  const front = poses[0];
  assert.equal(front.isFront, true);
  assert.ok(Math.abs(front.xPx) < 0.01);
  assert.ok(Math.abs(front.zPx) < 0.01);
  assert.ok(Math.abs(front.scale - 1) < 0.001);
  assert.ok(Math.abs(front.opacity - 1) < 0.001);
  assert.equal(front.blurPx, 0, 'Front focal film must stay razor sharp');
  assert.equal(front.brightness, 1);

  // Side cards (index 1 and 3) sit symmetrically left/right and recede behind front with optical bokeh
  assert.ok(Math.abs(poses[1].xPx + poses[3].xPx) < 0.1);
  assert.ok(poses[1].zPx < -50 && poses[3].zPx < -50);
  assert.ok(poses[1].zIndex < front.zIndex);
  assert.ok(poses[1].blurPx > 0.5 && poses[1].blurPx < poses[2].blurPx);
  assert.ok(Math.abs(poses[1].rotateZDeg + poses[3].rotateZDeg) < 0.05);

  // Back card (index 2) is furthest back, most blurred, and most dimmed
  assert.ok(poses[2].zPx < poses[1].zPx);
  assert.ok(poses[2].opacity < poses[1].opacity);
  assert.ok(poses[2].blurPx >= 6);
});

test('shortestOrbitalAngleForIndex takes the short 90-degree path across the wrap boundary', () => {
  // From index 0 (angle 0) to index 3 should go -PI/2, not +3*PI/2
  const target = shortestOrbitalAngleForIndex(0, 3, 4);
  assert.ok(Math.abs(target - -Math.PI / 2) < 1e-6);
  assert.equal(getNearestOrbitalIndex(target, 4), 3);
});

test('stepOrbitalCarouselAngle coasts with inertia and snaps cleanly onto the nearest card slot', () => {
  let state = {
    angleRad: 0.42,
    velocityRad: 1.4,
    targetAngleRad: null as number | null,
    isDragging: false,
  };

  for (let i = 0; i < 180; i++) {
    state = stepOrbitalCarouselAngle(state, 0.016, 4);
  }

  const slot = Math.PI / 2;
  const distToSlot = Math.abs(state.angleRad - Math.round(state.angleRad / slot) * slot);
  assert.ok(distToSlot < 0.01, `expected snapped angle, residual ${distToSlot}`);
  assert.ok(Math.abs(state.velocityRad) < 0.02);
});

test('computeDepthWallEntrance staggers 3D unfold from tilted bokeh to crisp levitation', () => {
  const hidden = computeDepthWallEntrance(0, 1);
  assert.ok(hidden.translateYPx > 100);
  assert.ok(hidden.rotateXDeg > 10);
  assert.ok(hidden.extraBlurPx > 5);

  const midFront = computeDepthWallEntrance(0.45, 1);
  const midBack = computeDepthWallEntrance(0.45, 0);
  assert.ok(midFront.translateYPx < midBack.translateYPx, 'Front film should lead back planes');

  const settled = computeDepthWallEntrance(1, 0);
  assert.equal(settled.translateYPx, 0);
  assert.equal(settled.rotateXDeg, 0);
  assert.equal(settled.extraBlurPx, 0);
  assert.equal(settled.scaleMult, 1);
  assert.equal(settled.opacityMult, 1);
});
