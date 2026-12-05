import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBioLineBeat,
  computeHeadlineBeat,
  computePillarBeat,
  computeSilkCornerLocalProgress,
  computeSilkTargetCenterY,
  computeSilkVelocityBend,
  computeZone2ScrollState,
  evaluateLiquidSilkSample,
  silkWhipEase,
  stepDualDampedSilk,
} from './zone2PeelChoreography';

test('silkWhipEase launches briskly and increases monotonically from 0 to 1', () => {
  assert.equal(silkWhipEase(0), 0);
  assert.equal(silkWhipEase(1), 1);

  const early = silkWhipEase(0.2);
  assert.ok(early >= 0.25, `Expected responsive lift at t=0.2, got ${early}`);

  let prev = 0;
  for (let i = 1; i <= 20; i++) {
    const cur = silkWhipEase(i / 20);
    assert.ok(cur >= prev, `Expected monotonic ease at step ${i}`);
    prev = cur;
  }
});

test('stepDualDampedSilk creates head-lead stretch during motion and irons completely flat when stopped', () => {
  let state = { headP: 0, tailP: 0, stretch: 0, signedStretch: 0 };
  for (let i = 0; i < 4; i++) {
    state = stepDualDampedSilk(state, 0.6, 0.016);
  }
  assert.ok(state.headP > state.tailP + 0.08, `Expected head to lead tail: head=${state.headP}, tail=${state.tailP}`);
  assert.ok(state.stretch > 0.3, `Expected liquid silk stretch during motion, got ${state.stretch}`);

  for (let i = 0; i < 90; i++) {
    state = stepDualDampedSilk(state, 1, 0.016);
  }
  assert.equal(state.headP, 1);
  assert.equal(state.tailP, 1);
  assert.equal(state.stretch, 0);
});

test('evaluateLiquidSilkSample irons flat at endpoints and produces traveling fold relief + S-curved edges mid-flight', () => {
  for (const [u, v] of [
    [0, 0],
    [0.5, 0.5],
    [1, 1],
  ]) {
    const s0 = evaluateLiquidSilkSample(u, v, 0, 0, 0);
    assert.equal(s0.localP, 0);
    assert.ok(Math.abs(s0.zOffsetPx) < 1e-6);
    assert.ok(Math.abs(s0.edgeOffsetYPx) < 1e-6);

    const s1 = evaluateLiquidSilkSample(u, v, 1, 1, 0);
    assert.equal(s1.localP, 1);
    assert.ok(Math.abs(s1.zOffsetPx) < 1e-6);
    assert.ok(Math.abs(s1.edgeOffsetYPx) < 1e-6);
  }

  const leftEdge = evaluateLiquidSilkSample(0.15, 0.9, 0.58, 0.38, 0.72);
  const midEdge = evaluateLiquidSilkSample(0.55, 0.9, 0.58, 0.38, 0.72);
  const rightEdge = evaluateLiquidSilkSample(0.92, 0.9, 0.58, 0.38, 0.72);
  const edgeSpread =
    Math.max(leftEdge.edgeOffsetYPx, midEdge.edgeOffsetYPx, rightEdge.edgeOffsetYPx) -
    Math.min(leftEdge.edgeOffsetYPx, midEdge.edgeOffsetYPx, rightEdge.edgeOffsetYPx);
  assert.ok(edgeSpread > 18, `Expected visible S-curve border drape mid-flight, got spread=${edgeSpread}`);

  const samples = [0.1, 0.3, 0.5, 0.7, 0.9].map((t) =>
    evaluateLiquidSilkSample(t, 1 - t * 0.5, 0.58, 0.38, 0.72).zOffsetPx
  );
  const zSpread = Math.max(...samples) - Math.min(...samples);
  assert.ok(zSpread > 35, `Expected 1.5 broad silk fold wave relief > 35px, got ${zSpread}`);
});

test('computeSilkVelocityBend is 0 when stationary, symmetric in direction, and bounded to [0, 1]', () => {
  assert.equal(computeSilkVelocityBend(0), 0);
  const forward = computeSilkVelocityBend(1.1);
  const reverse = computeSilkVelocityBend(-1.1);
  assert.equal(forward, reverse);
  assert.ok(forward > 0.5 && forward < 1, `Expected smooth mid bend, got ${forward}`);
  assert.equal(computeSilkVelocityBend(8.5), 1);
  assert.equal(computeSilkVelocityBend(Number.NaN), 0);
});

test('computeSilkCornerLocalProgress creates Lusion right-edge-leading taut sweeping arc', () => {
  const tr = computeSilkCornerLocalProgress(1, 1, 0.2);
  const br = computeSilkCornerLocalProgress(1, 0, 0.2);
  const tl = computeSilkCornerLocalProgress(0, 1, 0.2);
  const bl = computeSilkCornerLocalProgress(0, 0, 0.2);

  assert.ok(tr > br && br > tl && tl >= bl, `Expected ordered Lusion corner sweep: tr=${tr}, br=${br}, tl=${tl}, bl=${bl}`);
  assert.equal(bl, 0, `Expected bottom-left anchored at p=0.20, got ${bl}`);

  const trMid = computeSilkCornerLocalProgress(1, 1, 0.45);
  const blMid = computeSilkCornerLocalProgress(0, 0, 0.45);
  assert.ok(trMid - blMid >= 0.3, `Expected clean sweeping arc delta at p=0.45, got ${trMid - blMid}`);

  for (const [u, v] of [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ]) {
    assert.equal(computeSilkCornerLocalProgress(u, v, 1), 1);
  }
});

test('Zone 2 peel with 138vh intro and -34vh overlap stays idle during reading beat and docks cleanly at reelTop = 0', () => {
  const vh = 900;
  const introHeight = Math.round(vh * 1.38);
  const overlap = Math.round(vh * 0.34);

  const s0 = computeZone2ScrollState({
    introTop: 0,
    introHeight,
    reelTop: introHeight - overlap,
    viewportHeight: vh,
  });
  assert.equal(s0.enterProg, 1);
  assert.equal(s0.pinProg, 0);
  assert.equal(s0.targetSilkP, 0);
  assert.equal(s0.dockedAlpha, 0);

  const sMid = computeZone2ScrollState({
    introTop: 0.35 * vh - (introHeight - overlap),
    introHeight,
    reelTop: 0.35 * vh,
    viewportHeight: vh,
  });
  assert.ok(Math.abs(sMid.targetSilkP - 0.5) < 0.01);
  assert.equal(sMid.dockedAlpha, 0);

  const sDocked = computeZone2ScrollState({
    introTop: -(introHeight - overlap),
    introHeight,
    reelTop: 0,
    viewportHeight: vh,
  });
  assert.equal(sDocked.targetSilkP, 1);
  assert.equal(sDocked.dockedAlpha, 1);
});

test('computeSilkTargetCenterY locks to viewport center during approach and tracks frame during exit', () => {
  const vh = 900;
  assert.equal(computeSilkTargetCenterY(420, 538, 664, vh), 0);
  assert.equal(computeSilkTargetCenterY(0, 118, 664, vh), 0);
  assert.equal(computeSilkTargetCenterY(-200, -82, 664, vh), 200);
});

test('Zone 2 typography reveals promptly for reading and clears completely before peel completes', () => {
  for (let i = 0; i < 2; i++) {
    assert.equal(computeHeadlineBeat(1, 0.25, i).opacity, 1);
  }
  for (let i = 0; i < 2; i++) {
    assert.ok(computeBioLineBeat(1, 0.25, i).opacity > 0.9);
  }
  assert.ok(computePillarBeat(1, 0.25, 0).opacity > 0.9);

  for (let i = 0; i < 2; i++) {
    assert.equal(computeHeadlineBeat(1, 0.9, i).opacity, 0);
  }
  for (let i = 0; i < 2; i++) {
    assert.equal(computeBioLineBeat(1, 0.9, i).opacity, 0);
  }
  assert.equal(computePillarBeat(1, 0.9, 0).opacity, 0);
});
