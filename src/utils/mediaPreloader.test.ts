import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PORTFOLIO_VIDEO_PRELOAD_LIST,
  computePreloadProgress,
} from './mediaPreloader';

test('PORTFOLIO_VIDEO_PRELOAD_LIST includes all 5 gallery films and both 60fps odyssey streams', () => {
  assert.equal(PORTFOLIO_VIDEO_PRELOAD_LIST.length, 7);
  const ids = PORTFOLIO_VIDEO_PRELOAD_LIST.map((item) => item.id);
  assert.ok(ids.includes('cloud-patisserie'));
  assert.ok(ids.includes('odyssey-fwd'));
  assert.ok(ids.includes('odyssey-rev'));
});

test('computePreloadProgress tracks byte-level progress smoothly and caps at 99% until all items finish', () => {
  const mid = computePreloadProgress(
    [
      { loaded: 500, total: 1000, done: false },
      { loaded: 1000, total: 1000, done: true },
    ],
    'MILLE-FEUILLE'
  );
  assert.equal(mid.percent, 75);
  assert.equal(mid.completedCount, 1);
  assert.equal(mid.totalCount, 2);
  assert.equal(mid.done, false);

  const almost = computePreloadProgress(
    [
      { loaded: 1000, total: 1000, done: false },
      { loaded: 1000, total: 1000, done: true },
    ],
    'SWEET ODYSSEY 60FPS'
  );
  assert.equal(almost.percent, 99);
  assert.equal(almost.done, false);

  const finished = computePreloadProgress(
    [
      { loaded: 1000, total: 1000, done: true },
      { loaded: 0, total: 0, done: true },
    ],
    'ATELIER READY'
  );
  assert.equal(finished.percent, 100);
  assert.equal(finished.progress01, 1);
  assert.equal(finished.done, true);
});
