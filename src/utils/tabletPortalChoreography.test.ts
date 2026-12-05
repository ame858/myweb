import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TABLET_PORTAL_CONFIG,
  computeGravityGlyphTransform,
  computePortalApproachReveal,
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

test('computePortalApproachReveal eases smoothly from below viewport to exact identity when docked', () => {
  const below = computePortalApproachReveal(900, 900);
  assert.equal(below.approach01, 0);
  assert.ok(below.frameTranslateYPx > 20);
  assert.ok(below.frameScale < 1);

  const mid = computePortalApproachReveal(450, 900);
  assert.ok(mid.approach01 > 0.2 && mid.approach01 < 0.95);
  assert.ok(mid.ribbonBaseDraw01 > below.ribbonBaseDraw01);

  const docked = computePortalApproachReveal(0, 900);
  assert.equal(docked.approach01, 1);
  assert.equal(docked.frameTranslateYPx, 0);
  assert.equal(docked.frameScale, 1);
  assert.equal(docked.frameOpacity, 1);
  assert.equal(docked.wordsTranslateYPx, 0);
  assert.equal(docked.wordsOpacity, 1);
});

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
  assert.equal(rest.exitVignetteOpacity, 0);
  assert.equal(rest.videoTimeSec, TABLET_PORTAL_CONFIG.restVideoTimeSec);
});

test('evaluateTabletPortalState zooms frameless portal to full-bleed right as kitten dives through cream ring', () => {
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

  for (const sampleSec of [0.55, 2.85, 7.2, 11.45, 14.4]) {
    const p = mapVideoTimeToPortalProgress(sampleSec);
    const roundTrip = mapPortalProgressToVideoTime(p);
    assert.ok(
      Math.abs(roundTrip - sampleSec) < 0.08,
      `expected round-trip for ${sampleSec}s, got ${roundTrip}s`
    );
  }
});

test('evaluateTabletPortalState syncs nocturnal darkness underneath spotlight finale before cross-dissolving to Zone 6', () => {
  // At p = 0.87 (kitten waving in pitch-black gold spotlight), backdrop is already 100% dark while video stays crisp
  const finaleHold = evaluateTabletPortalState(0.87, DESKTOP_RECT, 1440, 900);
  assert.equal(finaleHold.nocturnalDarkness01, 1);
  assert.equal(finaleHold.videoOpacity, 1);

  // At p = 1.0, video has feathered and dissolved cleanly into the matching dark spotlight footer
  const end = evaluateTabletPortalState(1.0, DESKTOP_RECT, 1440, 900);
  assert.equal(end.nocturnalDarkness01, 1);
  assert.equal(end.videoOpacity, 0);
  assert.equal(end.exitVignetteOpacity, 1);
  assert.ok(end.videoTimeSec >= 14.8);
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
