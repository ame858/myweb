import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeFooterEntranceChoreography,
  computeOrbitalHollowParallaxPx,
} from './footerChoreography';

test('computeOrbitalHollowParallaxPx glides in reverse of orbital angle and wraps seamlessly', () => {
  assert.equal(computeOrbitalHollowParallaxPx(0, 1400, 115), 0);

  const forward = computeOrbitalHollowParallaxPx(Math.PI / 2, 1400, 115);
  const backward = computeOrbitalHollowParallaxPx(-Math.PI / 2, 1400, 115);
  assert.ok(forward < 0, 'Positive orbital spin should shift background hollow type leftward');
  assert.ok(backward > 0, 'Negative orbital spin should shift background hollow type rightward');
  assert.ok(Math.abs(forward + backward) < 0.05, 'Parallax should be symmetric around zero');

  // Extreme spin stays bounded inside [-cycle/2, cycle/2]
  const extreme = computeOrbitalHollowParallaxPx(42, 1200, 115);
  assert.ok(extreme >= -600 && extreme <= 600);
});

test('computeFooterEntranceChoreography draws horizon blade first and staggers masked lines cleanly', () => {
  const start = computeFooterEntranceChoreography(0, 5);
  assert.equal(start.bladeScaleX, 0);
  assert.equal(start.bladeGlowOpacity, 0);
  assert.equal(start.lines.length, 5);
  assert.equal(start.lines[0].opacity, 0);
  assert.ok(start.lines[0].translateYPct >= 110);

  // Mid-entry: blade is well along draw-in and earlier lines lead later lines
  const mid = computeFooterEntranceChoreography(0.42, 5);
  assert.ok(mid.bladeScaleX > 0.85, `Expected bladeScaleX > 0.85 mid-entry, got ${mid.bladeScaleX}`);
  assert.ok(
    mid.lines[0].opacity > mid.lines[3].opacity,
    'Earlier staggered line should lead later lines'
  );
  assert.ok(
    mid.lines[0].translateYPct < mid.lines[3].translateYPct,
    'Earlier line should have risen further out of curtain mask'
  );

  // Fully entered: blade fully drawn, all 5 lines settled at 0 offset, 0 skew, 0 extra tracking, opacity 1
  const end = computeFooterEntranceChoreography(1, 5);
  assert.equal(end.bladeScaleX, 1);
  assert.equal(end.bladeGlowOpacity, 1);
  for (const line of end.lines) {
    assert.equal(line.opacity, 1);
    assert.equal(line.translateYPct, 0);
    assert.equal(line.skewYDeg, 0);
    assert.equal(line.extraTrackingEm, 0);
  }
});
