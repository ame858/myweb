import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeVelvetRevealTransform,
  computeZone4ExitTransition,
} from './velvetReveal';

test('computeVelvetRevealTransform aligns with Zone 2 preview rect at progress=0', () => {
  const startRect = { left: 80, top: 440, width: 520, height: 292.5 };
  const targetRect = { left: 130, top: 120, width: 1180, height: 663.75 };

  const res = computeVelvetRevealTransform({
    progress: 0,
    startRect,
    targetRect,
    pointerX01: 0.5,
    pointerY01: 0.5,
    pointerHoverMix: 0,
  });

  assert.ok(Math.abs(res.scaleX - startRect.width / targetRect.width) < 0.002);
  assert.ok(Math.abs(res.scaleY - startRect.height / targetRect.height) < 0.002);
  assert.equal(res.rotateXDeg, 0);
  assert.equal(res.rotateYDeg, 0);
  assert.equal(res.foldSheenOpacity, 0);
});

test('computeVelvetRevealTransform produces origami 3D fold mid-flight and settles flat at progress=1', () => {
  const startRect = { left: 80, top: 440, width: 520, height: 292.5 };
  const targetRect = { left: 130, top: 120, width: 1180, height: 663.75 };

  const mid = computeVelvetRevealTransform({
    progress: 0.5,
    startRect,
    targetRect,
    pointerX01: 0.5,
    pointerY01: 0.5,
    pointerHoverMix: 0,
  });

  assert.ok(mid.rotateXDeg > 8, 'mid-flight should carry gentle forward perspective fold');
  assert.ok(mid.rotateYDeg < -6, 'mid-flight should carry gentle right-leading velvet yaw');
  assert.ok(mid.foldSheenOpacity > 0.25, 'mid-flight should reveal soft velvet fold sheen');

  const settled = computeVelvetRevealTransform({
    progress: 1,
    startRect,
    targetRect,
    pointerX01: 0.5,
    pointerY01: 0.5,
    pointerHoverMix: 0,
  });

  assert.equal(settled.translateX, 0);
  assert.equal(settled.translateY, 0);
  assert.equal(settled.scaleX, 1);
  assert.equal(settled.scaleY, 1);
  assert.ok(Math.abs(settled.rotateXDeg) < 0.001);
  assert.ok(Math.abs(settled.rotateYDeg) < 0.001);
});

test('computeVelvetRevealTransform applies subtle bounded pointer tilt only when settled', () => {
  const settledTilt = computeVelvetRevealTransform({
    progress: 1,
    startRect: null,
    targetRect: null,
    pointerX01: 1,
    pointerY01: 0,
    pointerHoverMix: 1,
  });

  assert.ok(settledTilt.rotateYDeg > 2 && settledTilt.rotateYDeg <= 4);
  assert.ok(settledTilt.rotateXDeg > 2 && settledTilt.rotateXDeg <= 4);
});

test('computeZone4ExitTransition stays identity before blackout and smoothly recedes upward at blackout=1', () => {
  const idle = computeZone4ExitTransition(0);
  assert.equal(idle.opacity, 1);
  assert.equal(idle.translateYPx, 0);
  assert.equal(idle.scale, 1);

  const deep = computeZone4ExitTransition(1);
  assert.ok(deep.opacity < 0.12);
  assert.ok(deep.translateYPx <= -40);
  assert.ok(deep.scale < 0.96);
  assert.equal(deep.spotlightGrowScaleY, 1);
});
