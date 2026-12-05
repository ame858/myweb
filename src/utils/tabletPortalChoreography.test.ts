import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TABLET_PORTAL_CONFIG,
  computeGravityGlyphTransform,
  computeTabletPortalProgress,
  evaluateTabletPortalState,
  mapPortalProgressToVideoTime,
  mapVideoTimeToPortalProgress,
  stepSmoothedScrubTime,
} from './tabletPortalChoreography';

const DESKTOP_RECT = {
  left: 96,
  top: 240,
  width: 640,
  height: 360,
};

test('computeTabletPortalProgress clamps cleanly from section top to sticky bottom', () => {
  const vh = 900;
  const sectionH = vh * 4.2;
  assert.equal(computeTabletPortalProgress(200, sectionH, vh), 0);
  assert.equal(computeTabletPortalProgress(0, sectionH, vh), 0);
  assert.ok(Math.abs(computeTabletPortalProgress(-1440, sectionH, vh) - 0.5) < 0.001);
  assert.equal(computeTabletPortalProgress(-2880, sectionH, vh), 1);
  assert.equal(computeTabletPortalProgress(-4000, sectionH, vh), 1);
});

test('evaluateTabletPortalState rests cleanly at identity in left column at p = 0', () => {
  const rest = evaluateTabletPortalState(0, DESKTOP_RECT, 1440, 900);
  assert.equal(rest.zoomT, 0);
  assert.equal(rest.translateXPx, 0);
  assert.equal(rest.translateYPx, 0);
  assert.equal(rest.scale, 1);
  assert.equal(rest.editorialScatterT, 0);
  assert.equal(rest.editorialOpacity, 1);
  assert.equal(rest.bezelOpacity, 1);
  assert.equal(rest.nocturnalDarkness01, 0);
  assert.equal(rest.videoTimeSec, TABLET_PORTAL_CONFIG.restVideoTimeSec);
});

test('evaluateTabletPortalState zooms tablet to full-bleed center right as visor dive begins', () => {
  const zoomed = evaluateTabletPortalState(
    TABLET_PORTAL_CONFIG.zoomEnd,
    DESKTOP_RECT,
    1440,
    900
  );
  assert.equal(zoomed.zoomT, 1);
  assert.ok(Math.abs(zoomed.translateXPx - 304) < 0.5);
  assert.ok(Math.abs(zoomed.translateYPx - 30) < 0.5);
  assert.ok(zoomed.scale >= 2.5);
  assert.equal(zoomed.editorialScatterT, 1);
  assert.equal(zoomed.editorialOpacity, 0);
  assert.equal(zoomed.screenRadiusPx, 0);
  assert.ok(Math.abs(zoomed.videoTimeSec - TABLET_PORTAL_CONFIG.visorDiveTimeSec) < 0.05);
});

test('computeGravityGlyphTransform rests cleanly at scatter=0 and scatters glyphs at distinct depth speeds', () => {
  const rest0 = computeGravityGlyphTransform(0, 0, 0);
  assert.equal(rest0.txPx, 0);
  assert.equal(rest0.scale, 1);
  assert.equal(rest0.opacity, 1);
  assert.equal(rest0.blurPx, 0);

  const mid0 = computeGravityGlyphTransform(0, 0.55, 0);
  const mid3 = computeGravityGlyphTransform(3, 0.55, 0);
  // Glyph 0 drifts left, glyph 3 drifts right at different angles/scales
  assert.ok(mid0.txPx < -30);
  assert.ok(mid3.txPx > 30);
  assert.notEqual(mid0.rotDeg, mid3.rotDeg);

  const end0 = computeGravityGlyphTransform(0, 1, 0);
  assert.equal(end0.opacity, 0);
});

test('mapPortalProgressToVideoTime increases monotonically and round-trips with inverse mapping', () => {
  let prev = -1;
  for (let i = 0; i <= 100; i++) {
    const t = mapPortalProgressToVideoTime(i / 100);
    assert.ok(t >= prev, `expected monotonic video time at p=${i / 100}`);
    assert.ok(t >= 0 && t <= 15);
    prev = t;
  }

  for (const sampleSec of [0.5, 3.85, 7.6, 11.4, 14.5]) {
    const p = mapVideoTimeToPortalProgress(sampleSec);
    const roundTrip = mapPortalProgressToVideoTime(p);
    assert.ok(
      Math.abs(roundTrip - sampleSec) < 0.08,
      `expected round-trip for ${sampleSec}s, got ${roundTrip}s`
    );
  }
});

test('evaluateTabletPortalState dissolves video cleanly to nocturnal darkness = 1 at end', () => {
  const end = evaluateTabletPortalState(1.0, DESKTOP_RECT, 1440, 900);
  assert.equal(end.nocturnalDarkness01, 1);
  assert.equal(end.videoOpacity, 0);
  assert.ok(end.videoTimeSec >= 14.9);
});

test('stepSmoothedScrubTime glides smoothly forward and backward and snaps cleanly', () => {
  let cur = 2.0;
  for (let i = 0; i < 40; i++) {
    cur = stepSmoothedScrubTime(cur, 8.0, 0.016);
  }
  assert.ok(cur > 7.9 && cur <= 8.0);

  let back = 10.0;
  for (let i = 0; i < 50; i++) {
    back = stepSmoothedScrubTime(back, 3.0, 0.016);
  }
  assert.ok(back >= 3.0 && back < 3.05);
});
