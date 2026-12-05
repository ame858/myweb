import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STACK_PLATFORM_POSES,
  computeFooterSlotTarget,
  computePedestalLayout,
  shouldEnterFooterMode,
  stepFooterLetterPhysics,
  type FooterLetterPhysicsState,
  type RectBounds,
} from './footerStackPhysics';

function createInitialNode(): FooterLetterPhysicsState {
  return {
    x: 0,
    y: -900,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    rx: 0,
    ry: 0,
    rz: 0,
    vrx: 0,
    vry: 0,
    vrz: 0,
    scale: 60,
    footerInitialized: false,
    lastSlotFloorY: null,
    isSettledOnFloor: false,
    footerTargetRx: 0,
    footerTargetRy: 0,
    footerTargetRz: 0,
    pushCooldown: 0,
  };
}

const DESKTOP_VW = 1440;
const DESKTOP_VH = 900;
const DESKTOP_DIST = DESKTOP_VH / (2 * Math.tan((38 * Math.PI) / 360));

const DESKTOP_COLLECTOR: RectBounds = {
  left: 112,
  right: 704,
  top: 320,
  bottom: 750,
  width: 592,
  height: 430,
};

const DESKTOP_PEDESTAL: RectBounds = {
  left: 168,
  right: 648,
  top: 680,
  bottom: 716,
  width: 480,
  height: 36,
};

test('perspective unprojection aligns 3D pedestal slot pixel-for-pixel with DOM pedestal', () => {
  const layout = computePedestalLayout(DESKTOP_PEDESTAL, DESKTOP_COLLECTOR);
  const pose = STACK_PLATFORM_POSES[0]; // Tier 0 leftmost M
  const target = computeFooterSlotTarget(pose, layout, DESKTOP_VW, DESKTOP_VH, DESKTOP_DIST);

  // Project back through perspective camera at z = DESKTOP_DIST
  const projScale = DESKTOP_DIST / (DESKTOP_DIST - target.worldZ);
  const projectedScreenX = DESKTOP_VW * 0.5 + target.worldX * projScale;
  const projectedScreenY = DESKTOP_VH * 0.5 - target.floorWorldY * projScale;
  const projectedCssHeight = target.worldScale * projScale;

  // Bottom of glyph (yUnits = 0.65) should project right onto deckTopDomY
  const projectedBottomY = projectedScreenY + pose.yUnits * projectedCssHeight;
  assert.ok(
    Math.abs(projectedBottomY - layout.deckTopDomY) < 0.01,
    `Expected letter bottom (${projectedBottomY}) to match deckTopDomY (${layout.deckTopDomY})`
  );

  // Leftmost edge of letter must stay strictly inside the biscuit pedestal horizontal bounds
  const projectedLeftEdge = projectedScreenX - 0.58 * projectedCssHeight;
  assert.ok(
    projectedLeftEdge >= DESKTOP_PEDESTAL.left,
    `Letter left edge (${projectedLeftEdge}) should be >= pedestal left (${DESKTOP_PEDESTAL.left})`
  );
});

test('all 7 letters fit within biscuit pedestal on narrow mobile viewport (390x844)', () => {
  const mobileVw = 390;
  const mobileVh = 844;
  const mobileDist = mobileVh / (2 * Math.tan((46 * Math.PI) / 360));
  const collector: RectBounds = { left: 16, right: 374, top: 380, bottom: 760, width: 358, height: 380 };
  const pedestal: RectBounds = { left: 30, right: 360, top: 700, bottom: 736, width: 330, height: 36 };

  const layout = computePedestalLayout(pedestal, collector);
  for (const pose of STACK_PLATFORM_POSES) {
    const target = computeFooterSlotTarget(pose, layout, mobileVw, mobileVh, mobileDist);
    const projScale = mobileDist / (mobileDist - target.worldZ);
    const screenX = mobileVw * 0.5 + target.worldX * projScale;
    const cssSize = target.worldScale * projScale;

    assert.ok(screenX - 0.55 * cssSize >= pedestal.left, 'Mobile left edge must fit on pedestal');
    assert.ok(screenX + 0.55 * cssSize <= pedestal.right, 'Mobile right edge must fit on pedestal');
  }
});

test('platform solidly catches all 7 letters even during continuous upward scroll of pedestal', () => {
  const nodes = STACK_PLATFORM_POSES.map(() => createInitialNode());
  const dt = 1 / 60;

  // Simulate scrolling from pedestal entering below viewport (top=1020) up to settled position (top=680)
  for (let frame = 0; frame < 180; frame++) {
    const scrollT = Math.min(1, frame / 45);
    const currentPedTop = 1020 - scrollT * 340;
    const ped: RectBounds = {
      ...DESKTOP_PEDESTAL,
      top: currentPedTop,
      bottom: currentPedTop + 36,
    };
    const col: RectBounds = {
      ...DESKTOP_COLLECTOR,
      top: currentPedTop - 360,
      bottom: currentPedTop + 70,
    };
    const layout = computePedestalLayout(ped, col);

    for (let i = 0; i < nodes.length; i++) {
      const pose = STACK_PLATFORM_POSES[i];
      const target = computeFooterSlotTarget(pose, layout, DESKTOP_VW, DESKTOP_VH, DESKTOP_DIST);
      stepFooterLetterPhysics(nodes[i], pose, target, i, nodes.length, dt);

      // Core invariant: letter NEVER falls below its pedestal floor or outside pedestal edges
      assert.ok(
        nodes[i].y >= target.floorWorldY - 1e-6,
        `Frame ${frame} letter ${i}: y=${nodes[i].y} fell below floor=${target.floorWorldY}`
      );
      assert.ok(
        nodes[i].x >= target.leftWorldBound - 1e-6 && nodes[i].x <= target.rightWorldBound + 1e-6,
        `Frame ${frame} letter ${i}: x=${nodes[i].x} escaped pedestal bounds [${target.leftWorldBound}, ${target.rightWorldBound}]`
      );
    }
  }

  // After 3s, all 7 letters must be calmly settled on their exact tier slots
  const finalLayout = computePedestalLayout(DESKTOP_PEDESTAL, DESKTOP_COLLECTOR);
  for (let i = 0; i < nodes.length; i++) {
    const target = computeFooterSlotTarget(
      STACK_PLATFORM_POSES[i],
      finalLayout,
      DESKTOP_VW,
      DESKTOP_VH,
      DESKTOP_DIST
    );
    assert.ok(Math.abs(nodes[i].y - target.floorWorldY) < 0.5, `Letter ${i} should rest on floor`);
    assert.ok(Math.abs(nodes[i].x - target.worldX) < 1.5, `Letter ${i} should center on slot`);
    assert.equal(nodes[i].isSettledOnFloor, true, `Letter ${i} should be marked settled`);
  }
});

test('strong mouse nudge and FEVER jolt never knock letters off or through the platform', () => {
  const layout = computePedestalLayout(DESKTOP_PEDESTAL, DESKTOP_COLLECTOR);
  const pose = STACK_PLATFORM_POSES[0];
  const target = computeFooterSlotTarget(pose, layout, DESKTOP_VW, DESKTOP_VH, DESKTOP_DIST);
  const node = createInitialNode();

  // Settle first
  for (let f = 0; f < 140; f++) {
    stepFooterLetterPhysics(node, pose, target, 0, 7, 1 / 60);
  }
  assert.equal(node.isSettledOnFloor, true);

  // Hit with huge mouse swipe & upward click jolt
  node.vx = -900;
  node.vy = 520;
  for (let f = 0; f < 160; f++) {
    stepFooterLetterPhysics(node, pose, target, 0, 7, 1 / 60, {
      pointerWorldX: node.x,
      pointerWorldY: node.y,
      pointerVelX: -1200,
      pointerVelY: 600,
    });
    assert.ok(node.y >= target.floorWorldY - 1e-6, 'Must never penetrate pedestal floor');
    assert.ok(node.x >= target.leftWorldBound - 1e-6, 'Must never fly past pedestal left edge');
    assert.ok(node.x <= target.rightWorldBound + 1e-6, 'Must never fly past pedestal right edge');
  }

  assert.ok(Math.abs(node.y - target.floorWorldY) < 1.0, 'Must re-settle back onto pedestal');
});

test('shouldEnterFooterMode waits until pedestal nears viewport and ignores upper sections', () => {
  assert.equal(shouldEnterFooterMode(0.2, DESKTOP_COLLECTOR, DESKTOP_PEDESTAL, 900), false);
  assert.equal(
    shouldEnterFooterMode(0.85, DESKTOP_COLLECTOR, { ...DESKTOP_PEDESTAL, top: 1200, bottom: 1236 }, 900),
    false
  );
  assert.equal(
    shouldEnterFooterMode(0.85, DESKTOP_COLLECTOR, { ...DESKTOP_PEDESTAL, top: 960, bottom: 996 }, 900),
    true
  );
});

test('gold-leaf drift caps fall speed gracefully and settles with velvet zero-bounce touchdown pulse', () => {
  const layout = computePedestalLayout(DESKTOP_PEDESTAL, DESKTOP_COLLECTOR);
  const pose = STACK_PLATFORM_POSES[6]; // Crown 'E' starts highest
  const target = computeFooterSlotTarget(pose, layout, DESKTOP_VW, DESKTOP_VH, DESKTOP_DIST);
  const node = createInitialNode();

  let sawPulse = false;
  let maxFallSpeed = 0;

  for (let f = 0; f < 140; f++) {
    const landed = stepFooterLetterPhysics(node, pose, target, 6, 7, 1 / 60);
    if (node.vy < 0) {
      maxFallSpeed = Math.max(maxFallSpeed, Math.abs(node.vy));
    }
    if (landed) {
      // Velvet stop: vy must immediately settle to 0 (no harsh rebound)
      assert.equal(node.vy, 0, 'Velvet touchdown should have zero harsh bounce velocity');
      if ((node.touchdownPulse ?? 0) > 0.2) {
        sawPulse = true;
      }
    }
  }

  assert.ok(maxFallSpeed <= 300, `Expected gentle gold-leaf glide speed <= 300, got ${maxFallSpeed.toFixed(1)}`);
  assert.equal(sawPulse, true, 'Expected velvet touchdownPulse > 0.2 on landing');
  assert.equal(node.isSettledOnFloor, true);
});

test('narrow mobile pedestal scales below 30px without inward clamping and converges zOffset', () => {
  const narrowVw = 360;
  const narrowVh = 780;
  const narrowDist = narrowVh / (2 * Math.tan((46 * Math.PI) / 360));
  const collector: RectBounds = { left: 16, right: 344, top: 320, bottom: 700, width: 328, height: 380 };
  const pedestal: RectBounds = { left: 100, right: 260, top: 640, bottom: 676, width: 160, height: 36 };

  const layout = computePedestalLayout(pedestal, collector);
  assert.ok(layout.cssLetterScale >= 22 && layout.cssLetterScale < 30, `expected compact mobile scale, got ${layout.cssLetterScale}`);

  const baseTargets = STACK_PLATFORM_POSES.slice(0, 4).map((pose) =>
    computeFooterSlotTarget(pose, layout, narrowVw, narrowVh, narrowDist)
  );
  // Converged zOffset on mobile keeps wide-angle perspective uniform
  assert.ok(baseTargets[0].worldZ < STACK_PLATFORM_POSES[0].zOffset * 0.5);
  // All 4 base letters stay strictly ordered left-to-right
  for (let i = 1; i < baseTargets.length; i++) {
    assert.ok(baseTargets[i].worldX > baseTargets[i - 1].worldX);
  }
});

