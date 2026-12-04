import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OVEN_MAX_TEMP_C,
  applyOvenPreheatNudge,
  computeOvenTempC,
  createJellyRing,
  parseStoredPreheatMap,
  pokeJellyRing,
  stepJellyRing,
} from './vitrineLab';

test('jelly soft-body ring propagates poke ripples and settles stably back to rest', () => {
  const nodes = createJellyRing(24);
  pokeJellyRing(nodes, 0, -32);

  // Immediately after poke, impacted node has negative velocity while opposite node is nearly unaffected
  assert.ok(nodes[0].velocity < -25, `Expected strong impulse at impact node, got ${nodes[0].velocity}`);
  assert.ok(Math.abs(nodes[12].velocity) < 1, `Expected localized falloff on opposite side, got ${nodes[12].velocity}`);

  // Step 10 frames -> ripple propagates to neighbors without exploding
  for (let f = 0; f < 10; f++) {
    stepJellyRing(nodes, 1 / 60);
  }
  assert.ok(Math.abs(nodes[2].radiusOffset) > 0.1, 'Expected ripple propagation to neighboring nodes');
  for (const node of nodes) {
    assert.ok(Number.isFinite(node.radiusOffset) && Math.abs(node.radiusOffset) <= 36);
  }

  // Step 240 frames (4 seconds) -> settles smoothly back near 0
  for (let f = 0; f < 240; f++) {
    stepJellyRing(nodes, 1 / 60);
  }
  const maxResidual = Math.max(...nodes.map((n) => Math.abs(n.radiusOffset)));
  assert.ok(maxResidual < 0.25, `Expected jelly to settle cleanly, got max residual ${maxResidual}`);
});

test('oven pre-heat nudges increment cleanly and cap temperature at OVEN_MAX_TEMP_C', () => {
  const initial = { nudges: 0, userNudged: false };
  const after1 = applyOvenPreheatNudge(initial);
  assert.equal(after1.nudges, 1);
  assert.equal(after1.userNudged, true);

  assert.equal(computeOvenTempC(175, 0), 175);
  assert.equal(computeOvenTempC(175, 4), 187);
  assert.equal(computeOvenTempC(175, 50), OVEN_MAX_TEMP_C);
});

test('parseStoredPreheatMap gracefully handles valid, empty, and malformed JSON', () => {
  assert.deepEqual(parseStoredPreheatMap(null), {});
  assert.deepEqual(parseStoredPreheatMap('{bad json'), {});
  assert.deepEqual(parseStoredPreheatMap('[]'), {});

  const parsed = parseStoredPreheatMap(
    JSON.stringify({
      '05': { nudges: 3.9, userNudged: true },
      '06': { nudges: -5, userNudged: false },
    })
  );
  assert.deepEqual(parsed['05'], { nudges: 3, userNudged: true });
  assert.deepEqual(parsed['06'], { nudges: 0, userNudged: false });
});
