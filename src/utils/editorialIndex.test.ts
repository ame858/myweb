import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCardTilt,
  computePreviewShiftY,
  getStudyMoodPalette,
  stepInertialPreview,
  wrapIndex,
} from './editorialIndex';

test('computePreviewShiftY centers symmetrically and bounds to [-maxShiftPx, maxShiftPx]', () => {
  assert.equal(computePreviewShiftY(0, 4, 30), -30);
  assert.equal(computePreviewShiftY(3, 4, 30), 30);
  assert.ok(Math.abs(computePreviewShiftY(1, 3, 40)) < 1e-6);
  assert.equal(computePreviewShiftY(0, 1, 30), 0);
});

test('computeCardTilt clamps extreme pointer inputs and stays within maxDeg', () => {
  const extreme = computeCardTilt(5, -10, 4);
  assert.equal(extreme.rotateY, 4);
  assert.equal(extreme.rotateX, 4);

  const centered = computeCardTilt(0, 0, 4);
  assert.equal(centered.rotateX, 0);
  assert.equal(centered.rotateY, 0);
});

test('wrapIndex cycles cleanly in both directions', () => {
  assert.equal(wrapIndex(0, -1, 4), 3);
  assert.equal(wrapIndex(3, 1, 4), 0);
  assert.equal(wrapIndex(1, 1, 4), 2);
  assert.equal(wrapIndex(0, 1, 0), 0);
});

test('getStudyMoodPalette returns distinct light/dark editorial mood palettes with safe fallback', () => {
  const travertine = getStudyMoodPalette('01');
  const darkSilk = getStudyMoodPalette('02');
  const blush = getStudyMoodPalette('03');
  const pistachio = getStudyMoodPalette('04');
  const fallback = getStudyMoodPalette('99');

  assert.equal(travertine.isDark, false);
  assert.equal(darkSilk.isDark, true);
  assert.equal(blush.isDark, false);
  assert.equal(pistachio.isDark, false);
  assert.equal(fallback.id, '01');
  assert.notEqual(travertine.sectionBg, darkSilk.sectionBg);
  assert.notEqual(blush.sectionBg, pistachio.sectionBg);
});

test('stepInertialPreview glides smoothly within bounds and damps tilt back to rest', () => {
  const bounds = { minX: 400, maxX: 900, minY: 20, maxY: 420 };
  let state = { x: 450, y: 80, vx: 0, vy: 0, tiltZ: 0, tiltY: 0, tiltX: 0 };

  // Push toward extreme out-of-bounds target
  for (let i = 0; i < 6; i++) {
    state = stepInertialPreview(state, 1600, 900, bounds, 0.016);
  }
  assert.ok(state.x > 450 && state.x <= bounds.maxX, `x=${state.x} must stay clamped`);
  assert.ok(state.y > 80 && state.y <= bounds.maxY, `y=${state.y} must stay clamped`);
  assert.ok(Math.abs(state.tiltZ) > 0.05 && Math.abs(state.tiltZ) <= 3.2, 'glide generates bounded velocity tilt');

  // Settle toward target and confirm convergence + tilt decay
  for (let i = 0; i < 160; i++) {
    state = stepInertialPreview(state, 700, 220, bounds, 0.016);
  }
  assert.ok(Math.abs(state.x - 700) < 1.5);
  assert.ok(Math.abs(state.y - 220) < 1.5);
  assert.ok(Math.abs(state.tiltZ) < 0.05);
});
