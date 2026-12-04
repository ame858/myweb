import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MACARON_SHELL_HEIGHT,
  MACARON_SHELL_RADIUS,
  computeMacaronStageLayout,
  macaronDomeSurfaceY,
} from './patisserieMacaron.ts';
import { computeHeroArcLayout } from './heroArcLayout.ts';

function cameraDistForViewport(vw: number, vh: number): number {
  const fov = vw < 640 ? 46 : 38;
  return vh / (2 * Math.tan(((fov / 2) * Math.PI) / 180));
}

test('enlarged Macaron achieves prominent hero presence on desktop while staying inside viewport on all sizes', () => {
  const viewports = [
    { name: 'desktop', vw: 1440, vh: 900, minBodyPx: 500 },
    { name: 'laptop', vw: 1024, vh: 640, minBodyPx: 360 },
    { name: 'mobile', vw: 390, vh: 844, minBodyPx: 215 },
  ];

  for (const vp of viewports) {
    const dist = cameraDistForViewport(vp.vw, vp.vh);
    const layout = computeMacaronStageLayout(vp.vw, vp.vh, dist);

    assert.ok(
      layout.projectedBodyDiameter >= vp.minBodyPx,
      `${vp.name}: expected body >= ${vp.minBodyPx}px, got ${layout.projectedBodyDiameter.toFixed(1)}px`
    );

    assert.ok(
      layout.projectedOuterRingHalfWidth <= vp.vw * 0.48,
      `${vp.name}: outer ring half-width ${layout.projectedOuterRingHalfWidth.toFixed(1)}px clips viewport half ${vp.vw * 0.5}px`
    );

    assert.ok(
      layout.projectedOuterRingTopPx >= 88,
      `${vp.name}: outer ring top (${layout.projectedOuterRingTopPx.toFixed(1)}px) encroaches on top navigation bar`
    );
  }
});

test('Macaron + outer orbit rings stay strictly behind MYUNAME back faces on desktop, laptop, and mobile', () => {
  const viewports = [
    { name: 'desktop', vw: 1440, vh: 900 },
    { name: 'laptop', vw: 1024, vh: 640 },
    { name: 'mobile', vw: 390, vh: 844 },
  ];

  for (const vp of viewports) {
    const dist = cameraDistForViewport(vp.vw, vp.vh);
    const macLayout = computeMacaronStageLayout(vp.vw, vp.vh, dist);
    const arcLayout = computeHeroArcLayout(7, vp.vw, vp.vh, dist, macLayout.yLift);

    // Backmost possible Z of any extruded letter (glyph half-depth = 0.31 * scale)
    const minLetterBackZ = Math.min(
      ...arcLayout.poses.map((p) => p.z - 0.31 * p.scale)
    );

    assert.ok(
      macLayout.maxFrontZ < minLetterBackZ - 12,
      `${vp.name}: Macaron front Z (${macLayout.maxFrontZ.toFixed(1)}) must stay >12 units behind MYUNAME back Z (${minLetterBackZ.toFixed(1)})`
    );
  }
});

test('macaronDomeSurfaceY is monotonically decreasing from crown to shoulder and continuous at boundary', () => {
  const crownY = macaronDomeSurfaceY(0);
  const midY = macaronDomeSurfaceY(MACARON_SHELL_RADIUS * 0.5);
  const edgeY = macaronDomeSurfaceY(MACARON_SHELL_RADIUS * 0.962);

  assert.ok(Math.abs(crownY - MACARON_SHELL_HEIGHT) < 1e-6);
  assert.ok(crownY > midY && midY > edgeY);
  assert.ok(Math.abs(edgeY - MACARON_SHELL_HEIGHT * 0.24) < 1e-6);
});
