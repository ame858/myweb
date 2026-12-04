import test from 'node:test';
import assert from 'node:assert/strict';
import { computeCardTilt, computePreviewShiftY, wrapIndex } from './editorialIndex';

test('computePreviewShiftY centers symmetrically and bounds to [-maxShiftPx, maxShiftPx]', () => {
  assert.equal(computePreviewShiftY(0, 4, 40), -40);
  assert.equal(computePreviewShiftY(3, 4, 40), 40);
  assert.ok(Math.abs(computePreviewShiftY(1, 3, 40)) < 1e-9);
  assert.equal(computePreviewShiftY(0, 1, 40), 0);
  assert.equal(computePreviewShiftY(99, 4, 40), 40);
  assert.equal(computePreviewShiftY(-5, 4, 40), -40);
});

test('computeCardTilt clamps extreme pointer inputs and stays within maxDeg', () => {
  const topRight = computeCardTilt(1, -1, 4);
  assert.equal(topRight.rotateX, 4);
  assert.equal(topRight.rotateY, 4);

  const clamped = computeCardTilt(50, -50, 3.5);
  assert.equal(clamped.rotateX, 3.5);
  assert.equal(clamped.rotateY, 3.5);

  const nonFinite = computeCardTilt(Number.NaN, Number.POSITIVE_INFINITY, 3.5);
  assert.equal(nonFinite.rotateX, 0);
  assert.equal(nonFinite.rotateY, 0);
});

test('wrapIndex cycles cleanly in both directions', () => {
  assert.equal(wrapIndex(0, -1, 4), 3);
  assert.equal(wrapIndex(3, 1, 4), 0);
  assert.equal(wrapIndex(1, 1, 4), 2);
  assert.equal(wrapIndex(0, 1, 0), 0);
});
