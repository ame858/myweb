import test from 'node:test';
import assert from 'node:assert/strict';
import { computeHeroArcLayout, computeHeroDropBoundsAtZ } from './heroArcLayout';

function cameraDistFor(vw: number, vh: number): number {
  const fov = vw < 640 ? 46 : 38;
  return vh / (2 * Math.tan((fov * Math.PI) / 360));
}

const VIEWPORTS: Array<{ name: string; vw: number; vh: number; minMarginRatio: number }> = [
  { name: 'Desktop 1440x900', vw: 1440, vh: 900, minMarginRatio: 0.075 },
  { name: 'Laptop 1280x720', vw: 1280, vh: 720, minMarginRatio: 0.075 },
  { name: 'Compact 1024x640', vw: 1024, vh: 640, minMarginRatio: 0.075 },
  { name: 'Tablet 768x1024', vw: 768, vh: 1024, minMarginRatio: 0.075 },
  { name: 'Mobile 390x844', vw: 390, vh: 844, minMarginRatio: 0.05 },
  { name: 'Small Mobile 360x640', vw: 360, vh: 640, minMarginRatio: 0.05 },
];

test('Hero 3D orbital arc stays strictly within viewport margins across all screen sizes (even when hovered)', () => {
  for (const vp of VIEWPORTS) {
    const dist = cameraDistFor(vp.vw, vp.vh);
    const { poses } = computeHeroArcLayout(7, vp.vw, vp.vh, dist, 20);
    assert.equal(poses.length, 7);

    const minXAllowed = vp.vw * vp.minMarginRatio;
    const maxXAllowed = vp.vw * (1 - vp.minMarginRatio);

    for (const pose of poses) {
      // Check worst-case hovered projection (hoverZPop + 1.07x hover scale)
      const zHover = pose.z + pose.hoverZPop;
      const proj = dist / (dist - zHover);
      const halfW = (0.61 * Math.cos(Math.abs(pose.ry)) + 0.31 * Math.sin(Math.abs(pose.ry))) * pose.scale * 1.07;
      const screenLeft = vp.vw * 0.5 + (pose.x - halfW) * proj;
      const screenRight = vp.vw * 0.5 + (pose.x + halfW) * proj;

      assert.ok(
        screenLeft >= minXAllowed - 1,
        `${vp.name} letter ${pose.index}: left edge ${screenLeft.toFixed(1)} clipped past margin ${minXAllowed.toFixed(1)}`
      );
      assert.ok(
        screenRight <= maxXAllowed + 1,
        `${vp.name} letter ${pose.index}: right edge ${screenRight.toFixed(1)} clipped past margin ${maxXAllowed.toFixed(1)}`
      );
    }
  }
});

test('Hero 3D orbital arc curves forward at center and sweeps back symmetrically at outer letters', () => {
  const dist = cameraDistFor(1440, 900);
  const { poses } = computeHeroArcLayout(7, 1440, 900, dist, 0);

  // Center letter 'N' (idx 3) is closest to camera; outer letters 'M' (0) and 'E' (6) sweep back
  assert.ok(poses[3].z > poses[1].z, 'Center letter should be in front of intermediate letters');
  assert.ok(poses[1].z > poses[0].z, 'Intermediate letters should be in front of outer tips');
  assert.ok(Math.abs(poses[0].z - poses[6].z) < 0.01, 'Arc Z depth should be symmetric');

  // Outer letters lift slightly higher than center to form a smile ribbon around the Macaron
  assert.ok(poses[0].y > poses[3].y, 'Left outer letter should curve gently upward relative to center');
  assert.ok(poses[6].y > poses[3].y, 'Right outer letter should curve gently upward relative to center');

  // Natural convex tangent yaw: left faces slightly left (ry < 0), right faces slightly right (ry > 0)
  assert.ok(poses[0].ry < -0.2, 'Leftmost letter should yaw convexly outward');
  assert.ok(Math.abs(poses[3].ry) < 0.001, 'Center letter should face straight forward');
  assert.ok(poses[6].ry > 0.2, 'Rightmost letter should yaw convexly outward');
});

test('Hero click-drop bounds keep dropped letters inside viewport after perspective projection', () => {
  const dist = cameraDistFor(1280, 720);
  const z = 148;
  const scale = 95;
  const bounds = computeHeroDropBoundsAtZ(1280, 720, dist, z, scale);

  const proj = dist / (dist - z);
  const projectedLeftEdge = 1280 * 0.5 + (bounds.leftBound - scale * 0.62) * proj;
  const projectedRightEdge = 1280 * 0.5 + (bounds.rightBound + scale * 0.62) * proj;
  const projectedBottomEdge = 720 * 0.5 - (bounds.floorY - scale * 0.64) * proj;

  assert.ok(projectedLeftEdge >= 20, `Projected left edge ${projectedLeftEdge} must stay inside screen`);
  assert.ok(projectedRightEdge <= 1260, `Projected right edge ${projectedRightEdge} must stay inside screen`);
  assert.ok(projectedBottomEdge <= 700, `Projected bottom edge ${projectedBottomEdge} must stay above bottom`);
});
