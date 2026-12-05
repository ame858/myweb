import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RESTING_SPOTLIGHT,
  computeFooterBeamAnchor,
  computeFooterBlackoutProgress,
  computeSpotlightConeOpacity,
  evaluateNightThreeLights,
  stepFooterSpotlight,
  stepNightLightingMix,
} from './nightPatisserie';

test('evaluateNightThreeLights preserves exact daytime Hero lighting at nightMix = 0', () => {
  const day = evaluateNightThreeLights(0, 0.5, 0.5, 1440, 900);
  assert.equal(day.hemiIntensity, 1.2);
  assert.equal(day.keyIntensity, 1.85);
  assert.equal(day.fillIntensity, 0.98);
  assert.equal(day.rimIntensity, 1.3);
  assert.equal(day.spotIntensity, 0);
});

test('evaluateNightThreeLights shifts to high-contrast gallery spotlight + rim glow at nightMix = 1', () => {
  const night = evaluateNightThreeLights(1, RESTING_SPOTLIGHT.x01, RESTING_SPOTLIGHT.y01, 1440, 900);
  assert.ok(night.hemiIntensity < 0.45, 'ambient dims dramatically for gallery mood');
  assert.ok(night.rimIntensity > 2.0, 'warm rim highlights sculpt letters against dark backdrop');
  assert.ok(night.spotIntensity > 3.0, 'overhead gallery spotlight illuminates the sculpture');
});

test('stepFooterSpotlight clamps out-of-range inputs and glides smoothly', () => {
  let spot = { ...RESTING_SPOTLIGHT };
  for (let i = 0; i < 40; i++) {
    spot = stepFooterSpotlight(spot, 1.8, -0.5, 0.016);
  }
  assert.ok(spot.x01 <= 0.94 && spot.x01 > 0.8);
  assert.ok(spot.y01 >= 0.1 && spot.y01 < 0.25);
});

test('stepNightLightingMix smoothly rises in dark footer mode and resets cleanly to 0 outside footer', () => {
  let mix = 0;
  for (let i = 0; i < 60; i++) {
    mix = stepNightLightingMix(mix, true, true, 0.03);
  }
  assert.ok(mix > 0.98, `expected night mix near 1, got ${mix}`);

  for (let i = 0; i < 60; i++) {
    mix = stepNightLightingMix(mix, false, true, 0.03);
  }
  assert.ok(mix < 0.02, `expected hero mix reset near 0, got ${mix}`);
});

test('computeFooterBlackoutProgress smoothly dims across the Zone 4 -> Footer runway without abrupt jumps', () => {
  const vh = 900;
  assert.equal(computeFooterBlackoutProgress(vh * 1.4, vh, true), 0);
  const mid = computeFooterBlackoutProgress(vh * 0.62, vh, true);
  assert.ok(mid > 0.35 && mid < 0.65, `expected smooth mid-fade near 0.5, got ${mid}`);
  assert.equal(computeFooterBlackoutProgress(vh * 0.08, vh, true), 1);
  assert.equal(computeFooterBlackoutProgress(0, vh, false), 0);

  assert.equal(computeSpotlightConeOpacity(0.1), 0);
  assert.ok(computeSpotlightConeOpacity(0.6) > 0.35);
  assert.equal(computeSpotlightConeOpacity(1), 1);
});

test('computeFooterBeamAnchor locks spotlight center onto pedestal across desktop, ultrawide, and zoomed single-column layouts', () => {
  // Zoomed / mobile single-column: pedestal centered at x=450 in 900px viewport
  const stacked = computeFooterBeamAnchor({ left: 250, top: 380, width: 400, height: 40 }, 900, 900);
  assert.ok(Math.abs(stacked.beamX01 - 0.5) < 1e-6);
  assert.equal(stacked.editorialX01, 0.5);
  assert.ok(Math.abs(stacked.restingSpot.x01 - 0.5) < 1e-6);

  // Ultrawide desktop 2-column: pedestal centered at x=860 in 2560px viewport (~33.6%)
  const ultra = computeFooterBeamAnchor({ left: 615, top: 680, width: 490, height: 40 }, 2560, 1080);
  assert.ok(Math.abs(ultra.beamX01 - 860 / 2560) < 1e-6);
  assert.equal(ultra.editorialX01, 0.74);

  // Fallback when pedestal is not yet measured
  const fallback = computeFooterBeamAnchor(null, 1440, 900);
  assert.equal(fallback.beamX01, 0.285);
});
