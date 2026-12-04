import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBioLineBeat,
  computeHeadlineBeat,
  computePillarBeat,
  computeSilkCornerLocalProgress,
  computeSilkTargetCenterY,
  computeZone2ScrollState,
  silkWhipEase,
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

test('computeSilkCornerLocalProgress creates Lusion right-edge-leading taut sweeping arc', () => {
  // At early peel (p = 0.20), top-right (1,1) leads first, bottom-right (1,0) follows closely, while bottom-left (0,0) stays anchored
  const tr = computeSilkCornerLocalProgress(1, 1, 0.2);
  const br = computeSilkCornerLocalProgress(1, 0, 0.2);
  const tl = computeSilkCornerLocalProgress(0, 1, 0.2);
  const bl = computeSilkCornerLocalProgress(0, 0, 0.2);

  assert.ok(tr > br && br > tl && tl >= bl, `Expected ordered Lusion corner sweep: tr=${tr}, br=${br}, tl=${tl}, bl=${bl}`);
  assert.equal(bl, 0, `Expected bottom-left anchored at p=0.20, got ${bl}`);

  // At mid-peel (p = 0.45), right edge leads left edge cleanly (>= 0.30)
  const trMid = computeSilkCornerLocalProgress(1, 1, 0.45);
  const blMid = computeSilkCornerLocalProgress(0, 0, 0.45);
  assert.ok(trMid - blMid >= 0.35, `Expected clean sweeping arc delta at p=0.45, got ${trMid - blMid}`);

  // At p = 1.0, all four corners snap flat to exact 1.0
  for (const [u, v] of [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ]) {
    assert.equal(computeSilkCornerLocalProgress(u, v, 1), 1);
  }
});

test('Zone 2 peel with -34vh overlap stays idle during reading beat and docks cleanly at reelTop = 0', () => {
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
  for (let i = 0; i < 4; i++) {
    assert.ok(computeBioLineBeat(1, 0.25, i).opacity > 0.9);
  }
  assert.ok(computePillarBeat(1, 0.25, 0).opacity > 0.9);

  for (let i = 0; i < 2; i++) {
    assert.equal(computeHeadlineBeat(1, 0.9, i).opacity, 0);
  }
  for (let i = 0; i < 4; i++) {
    assert.equal(computeBioLineBeat(1, 0.9, i).opacity, 0);
  }
  assert.equal(computePillarBeat(1, 0.9, 0).opacity, 0);
});
