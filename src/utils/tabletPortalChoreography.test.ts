import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SLOW_CINEMA_CONFIG,
  TABLET_PORTAL_CONFIG,
  computeBulletTimeBreath,
  computeFinaleHandoffState,
  computeGravityGlyphTransform,
  computePortalApproachReveal,
  computeTabletPortalProgress,
  computeTargetForwardPlaybackRate,
  evaluateTabletPortalState,
  mapPortalProgressToVideoTime,
  mapVideoTimeToPortalProgress,
  shouldGateDownwardScroll,
  stepCinemaPlaybackRate,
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

test('evaluateTabletPortalState keeps waving kitten fully visible through p = 1.0 and hands off cleanly as Footer enters', () => {
  // At p = 0.87 and p = 1.0, dark backdrop is synced AND kitten stays 100% visible (no empty black spotlight void)
  const finaleHold = evaluateTabletPortalState(0.87, DESKTOP_RECT, 1440, 900);
  assert.equal(finaleHold.nocturnalDarkness01, 1);
  assert.equal(finaleHold.videoOpacity, 1);

  const end = evaluateTabletPortalState(1.0, DESKTOP_RECT, 1440, 900);
  assert.equal(end.nocturnalDarkness01, 1);
  assert.equal(end.videoOpacity, 1);
  assert.ok(end.videoTimeSec >= 14.8);

  // Handoff opacity stays 1 while footer is below fold, then feathers & dissolves smoothly as footer enters
  const beforeFooter = computeFinaleHandoffState(900, 900);
  assert.equal(beforeFooter.handoffOpacity, 1);
  assert.equal(beforeFooter.handoffVignette, 0);
  assert.equal(beforeFooter.bottomFeather01, 0);
  assert.equal(beforeFooter.handoffShiftYPx, 0);

  const midHandoff = computeFinaleHandoffState(576, 900);
  assert.ok(midHandoff.handoffOpacity > 0.25 && midHandoff.handoffOpacity < 0.75);
  assert.ok(midHandoff.handoffVignette > 0.3);
  assert.equal(midHandoff.bottomFeather01, 1);
  assert.equal(midHandoff.handoffShiftYPx, 0, 'never shifts video off bottom edge to expose seam');

  const footerArrived = computeFinaleHandoffState(300, 900);
  assert.equal(footerArrived.handoffOpacity, 0);
  assert.equal(footerArrived.handoffVignette, 1);
});

test('Slow-cinema playback rate cruises at baseRate when idle, accelerates on scroll down, and coasts back smoothly', () => {
  assert.equal(computeTargetForwardPlaybackRate(0), SLOW_CINEMA_CONFIG.baseRate);
  assert.equal(computeTargetForwardPlaybackRate(-0.5), SLOW_CINEMA_CONFIG.baseRate);
  assert.ok(computeTargetForwardPlaybackRate(0.4) > 1.8);
  assert.equal(computeTargetForwardPlaybackRate(10), SLOW_CINEMA_CONFIG.maxForwardRate);

  let rate: number = SLOW_CINEMA_CONFIG.baseRate;
  for (let i = 0; i < 15; i++) {
    rate = stepCinemaPlaybackRate(rate, 2.8, 0.016);
  }
  assert.ok(rate > 2.4, `expected brisk acceleration, got ${rate}`);

  for (let i = 0; i < 70; i++) {
    rate = stepCinemaPlaybackRate(rate, SLOW_CINEMA_CONFIG.baseRate, 0.016);
  }
  assert.ok(Math.abs(rate - SLOW_CINEMA_CONFIG.baseRate) < 0.05, `expected smooth coast back to baseRate, got ${rate}`);

  // Soft gate holds downward wheel near Zone 5 exit until kitten enters the dark waving spotlight
  assert.equal(shouldGateDownwardScroll(0.5, 6.0, true), false);
  assert.equal(shouldGateDownwardScroll(0.82, 8.5, true), true);
  assert.equal(shouldGateDownwardScroll(0.82, 12.6, true), false);
  assert.equal(shouldGateDownwardScroll(0.82, 8.5, false), false);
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

test('Proposal A clip-path inset expands all four edges synchronously to 0px while keeping rounded corners until near-full', () => {
  const rest = evaluateTabletPortalState(0, DESKTOP_RECT, 1440, 900);
  assert.equal(rest.clipInsetLeftPx, 96);
  assert.equal(rest.clipInsetTopPx, 240);
  assert.equal(rest.clipInsetRightPx, 1440 - (96 + 640));
  assert.equal(rest.clipInsetBottomPx, 900 - (240 + 360));
  assert.equal(rest.clipRadiusPx, 24);

  const mid = evaluateTabletPortalState(0.185, DESKTOP_RECT, 1440, 900);
  assert.ok(mid.zoomT > 0.3 && mid.zoomT < 0.7);
  // All 4 edges shrink proportionally by the exact same (1 - zoomT) ratio
  assert.ok(Math.abs(mid.clipInsetTopPx / rest.clipInsetTopPx - (1 - mid.zoomT)) < 0.01);
  assert.ok(Math.abs(mid.clipInsetLeftPx / rest.clipInsetLeftPx - (1 - mid.zoomT)) < 0.01);
  assert.ok(mid.clipRadiusPx > 20, 'corners remain gracefully rounded mid-expansion');

  const full = evaluateTabletPortalState(TABLET_PORTAL_CONFIG.zoomEnd, DESKTOP_RECT, 1440, 900);
  assert.equal(full.clipInsetTopPx, 0);
  assert.equal(full.clipInsetRightPx, 0);
  assert.equal(full.clipInsetBottomPx, 0);
  assert.equal(full.clipInsetLeftPx, 0);
  assert.equal(full.clipRadiusPx, 0);
  assert.equal(full.innerTranslateXPx, 0);
  assert.equal(full.innerTranslateYPx, 0);
});

test('Direction 1 computeBulletTimeBreath stays neutral during active scrolling and breathes smoothly at 60fps with zero frame-stepping when idle', () => {
  const scrolling = computeBulletTimeBreath(0, 2.5, 1, 0.5);
  assert.equal(scrolling.driftXPx, 0);
  assert.equal(scrolling.driftYPx, 0);
  assert.equal(scrolling.breathScale, 1);
  assert.equal(scrolling.timeSwaySec, 0);

  const paused = computeBulletTimeBreath(1, 1.2, 1, 0.5);
  assert.ok(Math.abs(paused.driftXPx) > 1);
  assert.ok(paused.breathScale > 1.005);
  assert.equal(paused.timeSwaySec, 0, 'never frame-steps the 12fps scrub video when paused');
  assert.ok(paused.moteOpacity > 0.6);
});
