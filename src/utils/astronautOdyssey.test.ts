import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ASTRONAUT_ACTS,
  ASTRONAUT_DURATION_SEC,
  computeLusionCinemaTilt,
  formatOdysseyTimecode,
  getAstronautActAtTime,
  normalizeOdysseyTime,
} from './astronautOdyssey';

test('astronaut odyssey defines 3 contiguous acts spanning the full 15s journey', () => {
  assert.equal(ASTRONAUT_ACTS.length, 3);
  assert.equal(ASTRONAUT_ACTS[0].startSec, 0);
  assert.equal(ASTRONAUT_ACTS[0].endSec, ASTRONAUT_ACTS[1].startSec);
  assert.equal(ASTRONAUT_ACTS[1].endSec, ASTRONAUT_ACTS[2].startSec);
  assert.equal(ASTRONAUT_ACTS[2].endSec, ASTRONAUT_DURATION_SEC);
});

test('getAstronautActAtTime maps 3rd-person -> 1st-person POV -> 3rd-person wave cleanly', () => {
  const s1 = getAstronautActAtTime(1.5);
  assert.equal(s1.act.id, 'approach');
  assert.equal(s1.isFirstPerson, false);

  const s2 = getAstronautActAtTime(7.2);
  assert.equal(s2.act.id, 'pov');
  assert.equal(s2.isFirstPerson, true);
  assert.ok(s2.act.povDepthBoost > s1.act.povDepthBoost);

  const s3 = getAstronautActAtTime(13.8);
  assert.equal(s3.act.id, 'greeting');
  assert.equal(s3.isFirstPerson, false);
});

test('normalizeOdysseyTime wraps negative, boundary, and non-finite inputs safely', () => {
  assert.equal(normalizeOdysseyTime(0), 0);
  assert.equal(normalizeOdysseyTime(ASTRONAUT_DURATION_SEC), 0);
  assert.ok(Math.abs(normalizeOdysseyTime(-1.5) - (ASTRONAUT_DURATION_SEC - 1.5)) < 1e-6);
  assert.equal(normalizeOdysseyTime(Number.NaN), 0);
});

test('computeLusionCinemaTilt stays neutral at center/unhovered and amplifies gently during 1st-person POV', () => {
  const idle = computeLusionCinemaTilt(0.5, 0.5, 0, 1.45);
  assert.equal(idle.rotateXDeg, 0);
  assert.equal(idle.rotateYDeg, 0);
  assert.equal(idle.mediaScale, 1);

  const thirdPerson = computeLusionCinemaTilt(1, 0, 1, 1.0);
  const firstPerson = computeLusionCinemaTilt(1, 0, 1, 1.45);
  assert.ok(firstPerson.rotateYDeg > thirdPerson.rotateYDeg);
  assert.ok(firstPerson.mediaScale > thirdPerson.mediaScale);
  assert.ok(Math.abs(firstPerson.rotateYDeg) <= 4.0, 'Tilt must remain subtle and refined');
});

test('formatOdysseyTimecode formats 15s timeline crisply', () => {
  assert.equal(formatOdysseyTimecode(0), '00:00.0');
  assert.equal(formatOdysseyTimecode(4.25), '00:04.3');
  assert.equal(formatOdysseyTimecode(15), '00:15.0');
});
