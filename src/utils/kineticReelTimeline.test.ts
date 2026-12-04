import test from 'node:test';
import assert from 'node:assert/strict';
import {
  KINETIC_REEL_SCENES,
  REEL_DURATION_SEC,
  formatReelTimecode,
  getKineticReelState,
  getSceneStartTime,
  normalizeReelTime,
} from './kineticReelTimeline';

test('reel defines 6 contiguous 2-second scenes totaling 12 seconds', () => {
  assert.equal(KINETIC_REEL_SCENES.length, 6);
  assert.equal(REEL_DURATION_SEC, 12);

  for (let i = 0; i < KINETIC_REEL_SCENES.length; i++) {
    const scene = KINETIC_REEL_SCENES[i];
    assert.equal(scene.index, i);
    assert.equal(scene.startSec, i * 2);
    assert.equal(scene.endSec, (i + 1) * 2);
  }
});

test('normalizeReelTime wraps positive, boundary, negative, and non-finite inputs', () => {
  assert.equal(normalizeReelTime(0), 0);
  assert.equal(normalizeReelTime(12), 0);
  assert.equal(normalizeReelTime(14.5), 2.5);
  assert.equal(normalizeReelTime(-1.5), 10.5);
  assert.equal(normalizeReelTime(Number.NaN), 0);
});

test('getKineticReelState maps timestamps to expected scene indices and normalized progress', () => {
  const s0 = getKineticReelState(0.0);
  assert.equal(s0.sceneIndex, 0);
  assert.equal(s0.scene.id, 'intro');
  assert.equal(s0.sceneProgress, 0);
  assert.equal(s0.beatInScene, 0);
  assert.equal(s0.exitT, 0);

  const s1Mid = getKineticReelState(3.0);
  assert.equal(s1Mid.sceneIndex, 1);
  assert.equal(s1Mid.scene.id, 'honesty');
  assert.equal(s1Mid.sceneProgress, 0.5);
  assert.equal(s1Mid.beatInScene, 2);
  assert.ok(s1Mid.enterT > 0.99);
  assert.equal(s1Mid.exitT, 0);

  const s5Exit = getKineticReelState(11.9);
  assert.equal(s5Exit.sceneIndex, 5);
  assert.equal(s5Exit.scene.id, 'signoff');
  assert.ok(s5Exit.exitT > 0.5 && s5Exit.exitT <= 1);
});

test('getSceneStartTime and formatReelTimecode stay deterministic', () => {
  assert.equal(getSceneStartTime(0), 0);
  assert.equal(getSceneStartTime(3), 6);
  assert.equal(getSceneStartTime(6), 0);
  assert.equal(getSceneStartTime(-1), 10);

  assert.equal(formatReelTimecode(0), '00:00.0');
  assert.equal(formatReelTimecode(6.75), '00:06.7');
  assert.equal(formatReelTimecode(12.25), '00:00.2');
});
