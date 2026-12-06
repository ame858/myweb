import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  createCreativeLetterGeometry,
  MACARON_LETTER_PALETTES,
} from '../utils/creative3DLetters';

interface MobileFooterPyramid3DProps {
  userName: string;
}

interface LocalTierPose {
  tier: 0 | 1 | 2;
  xUnits: number;
  yUnits: number;
  zOffset: number;
  rx: number;
  ry: number;
  rz: number;
}

// Crisp, balanced 3-tier pyramid anchored at exact local canvas bottom (zero perspective drift)
const LOCAL_PYRAMID_POSES: readonly LocalTierPose[] = [
  { tier: 0, xUnits: -1.62, yUnits: 0.59, zOffset: -4, rx: 0.03, ry: 0.11, rz: -0.04 },
  { tier: 0, xUnits: -0.54, yUnits: 0.59, zOffset: 4, rx: -0.02, ry: -0.09, rz: 0.03 },
  { tier: 0, xUnits: 0.54, yUnits: 0.59, zOffset: -2, rx: 0.02, ry: 0.1, rz: -0.03 },
  { tier: 0, xUnits: 1.62, yUnits: 0.59, zOffset: 3, rx: -0.03, ry: -0.11, rz: 0.05 },
  { tier: 1, xUnits: -0.58, yUnits: 1.73, zOffset: 8, rx: -0.04, ry: -0.12, rz: 0.06 },
  { tier: 1, xUnits: 0.58, yUnits: 1.73, zOffset: 12, rx: 0.04, ry: 0.12, rz: -0.06 },
  { tier: 2, xUnits: 0.0, yUnits: 2.86, zOffset: 16, rx: 0.03, ry: 0.08, rz: -0.04 },
] as const;

interface LocalLetterNode {
  group: THREE.Group;
  rimMat: THREE.MeshPhysicalMaterial;
  pose: LocalTierPose;
  index: number;
  /** Vertical bounce offset above rest slot (>= 0) */
  yOffset: number;
  vy: number;
  spinOffsetY: number;
  vSpinY: number;
  touchdownPulse: number;
  settled: boolean;
  phase: number;
}

export const MobileFooterPyramid3D: React.FC<MobileFooterPyramid3DProps> = ({ userName }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hopSignalRef = useRef<number>(0);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmremGenerator.dispose();

    const FOV = 34;
    const camera = new THREE.PerspectiveCamera(FOV, 1, 10, 3000);

    let stageW = Math.max(260, container.clientWidth || 390);
    let stageH = Math.max(300, container.clientHeight || 385);
    const REST_HEIGHT_BUDGET = 255;
    const computeLetterScale = (w: number) =>
      Math.min((Math.min(w, 376) - 24) / 4.85, REST_HEIGHT_BUDGET / 3.95, 64);
    let letterScale = computeLetterScale(stageW);

    const syncStageSize = () => {
      stageW = Math.max(260, container.clientWidth || 390);
      stageH = Math.max(300, container.clientHeight || 385);
      letterScale = computeLetterScale(stageW);
      camera.aspect = stageW / stageH;
      const dist = stageH / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
      camera.position.set(0, 0, dist);
      camera.near = Math.max(10, dist * 0.1);
      camera.far = dist * 4.2;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(stageW, stageH, false);
    };
    syncStageSize();

    // Luminous Nocturnal Gallery Spotlight Lighting (warm couture highlights on mobile OLED)
    const hemiLight = new THREE.HemisphereLight(0xfff8f0, 0xdba092, 0.56);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff5e8, 1.18);
    keyLight.position.set(160, 280, 340);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xffe2ec, 0.58);
    fillLight.position.set(-220, 140, 280);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffd6a8, 2.85);
    rimLight.position.set(-140, -160, -220);
    scene.add(rimLight);

    const gallerySpot = new THREE.SpotLight(0xffe8c6, 4.9, 1500, Math.PI / 3.1, 0.78, 0);
    gallerySpot.position.set(0, stageH * 1.05, 310);
    gallerySpot.target.position.set(0, -stageH * 0.1, 0);
    scene.add(gallerySpot);
    scene.add(gallerySpot.target);
    gallerySpot.target.updateMatrixWorld();

    const chars = Array.from(userName.toUpperCase()).slice(0, LOCAL_PYRAMID_POSES.length);
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];

    const nodes: LocalLetterNode[] = chars.map((ch, idx) => {
      const palette = MACARON_LETTER_PALETTES[idx % MACARON_LETTER_PALETTES.length];
      const geo = createCreativeLetterGeometry(ch, { lowPoly: true });
      geometries.push(geo);

      const faceMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(palette.faceHex),
        roughness: palette.faceRoughness,
        metalness: palette.faceMetalness,
        clearcoat: palette.faceClearcoat,
        clearcoatRoughness: 0.08,
        envMapIntensity: palette.faceMetalness > 0.5 ? 1.85 : 1.35,
      });

      const rimMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(palette.rimHex),
        roughness: palette.rimRoughness,
        metalness: palette.rimMetalness,
        clearcoat: 0.65,
        clearcoatRoughness: 0.14,
        emissive: new THREE.Color(palette.rimEmissiveHex),
        emissiveIntensity: 0.28,
        envMapIntensity: 1.75,
      });

      materials.push(faceMat, rimMat);

      const mesh = new THREE.Mesh(geo, [faceMat, rimMat]);
      const group = new THREE.Group();
      group.add(mesh);
      scene.add(group);

      const pose = LOCAL_PYRAMID_POSES[idx];
      return {
        group,
        rimMat,
        pose,
        index: idx,
        yOffset: 48 + pose.tier * 28 + (idx % 3) * 10,
        vy: -40,
        spinOffsetY: (idx % 2 === 0 ? 1 : -1) * 0.42,
        vSpinY: 0,
        touchdownPulse: 0,
        settled: false,
        phase: idx * 0.92 + 0.4,
      };
    });

    let isVisible = false;
    let hasEnteredOnce = false;
    let lastHandledHop = hopSignalRef.current;
    let rafId = 0;
    let lastNow = performance.now();
    let disposed = false;

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (!disposed) syncStageSize();
          })
        : null;
    ro?.observe(container);

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              const nowVis = Boolean(entries[0]?.isIntersecting);
              isVisible = nowVis;
              if (nowVis && !hasEnteredOnce) {
                hasEnteredOnce = true;
                nodes.forEach((n) => {
                  n.yOffset = 44 + n.pose.tier * 24 + (n.index % 3) * 8;
                  n.vy = -50;
                  n.settled = false;
                });
              }
            },
            { rootMargin: '220px 0px', threshold: 0.02 }
          )
        : null;
    if (io) {
      io.observe(container);
    } else {
      isVisible = true;
      hasEnteredOnce = true;
    }

    const renderLoop = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.045, Math.max(0.004, (now - lastNow) / 1000));
      lastNow = now;
      const t = now * 0.001;

      if (isVisible) {
        if (hopSignalRef.current !== lastHandledHop) {
          lastHandledHop = hopSignalRef.current;
          nodes.forEach((n) => {
            n.settled = false;
            // Joyful upward bounce with soft velocity cap so rapid multi-taps stay comfortably inside safe headroom
            n.vy = Math.min(185, Math.max(n.vy * 0.35, 0) + 112 + n.pose.tier * 14 + (n.index % 3) * 12);
            n.vSpinY = (n.index % 2 === 0 ? 1 : -1) * (2.9 + (n.index % 3) * 0.5);
          });
        }

        const baseFloorY = -stageH * 0.5 + 4;

        for (let i = 0; i < nodes.length; i++) {
          const n = nodes[i];
          if (n.touchdownPulse > 0) {
            n.touchdownPulse = Math.max(0, n.touchdownPulse - dt * 2.1);
          }

          if (!n.settled || n.yOffset > 0.05 || Math.abs(n.vy) > 0.5) {
            n.vy = Math.max(-220, n.vy - 580 * dt);
            n.yOffset += n.vy * dt;
            // Elastic top soft-ceiling guarantees even top tier 'E' can NEVER touch or clip the canvas top edge
            const maxSafeJumpY = Math.max(
              44,
              stageH - (n.pose.yUnits + 0.96) * letterScale - 18
            );
            if (n.yOffset > maxSafeJumpY) {
              n.yOffset = maxSafeJumpY;
              if (n.vy > 0) n.vy *= -0.18;
            }
            if (n.yOffset <= 0) {
              n.yOffset = 0;
              if (!n.settled && Math.abs(n.vy) > 20) {
                n.touchdownPulse = 0.8;
                window.dispatchEvent(
                  new CustomEvent('myuname:blade-ripple', {
                    detail: {
                      x01: THREE.MathUtils.clamp(0.5 + n.pose.xUnits * 0.22, 0.12, 0.88),
                      intensity: 0.72,
                      tier: n.pose.tier,
                    },
                  })
                );
              }
              n.vy = 0;
              n.settled = true;
            }
          }

          n.spinOffsetY += n.vSpinY * dt;
          n.vSpinY *= Math.exp(-5.2 * dt);
          n.spinOffsetY *= Math.exp(-5.8 * dt);

          const cushionSin = Math.sin(n.touchdownPulse * Math.PI);
          const cushionY = -cushionSin * letterScale * 0.04;
          const cushionScaleX = 1 + cushionSin * 0.03;
          const cushionScaleY = 1 - cushionSin * 0.038;

          const restX = n.pose.xUnits * letterScale;
          const restY = baseFloorY + n.pose.yUnits * letterScale;
          const subtleBreathRy = Math.sin(t * 1.15 + n.phase) * 0.065;
          const subtleBreathRx = Math.cos(t * 0.95 + n.phase) * 0.035;

          n.group.position.set(restX, restY + n.yOffset + cushionY, n.pose.zOffset);
          n.group.rotation.set(
            n.pose.rx + subtleBreathRx,
            n.pose.ry + subtleBreathRy + n.spinOffsetY,
            n.pose.rz
          );
          n.group.scale.set(
            letterScale * cushionScaleX,
            letterScale * cushionScaleY,
            letterScale
          );
          n.rimMat.emissiveIntensity = 0.28 + cushionSin * 0.42;
        }

        renderer.render(scene, camera);
      }

      rafId = window.requestAnimationFrame(renderLoop);
    };

    rafId = window.requestAnimationFrame(renderLoop);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      io?.disconnect();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      envRT.dispose();
      renderer.dispose();
    };
  }, [userName]);

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="轻点让尾屏 3D MYUNAME 字母轻盈弹跳"
      onClick={() => {
        hopSignalRef.current += 1;
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          hopSignalRef.current += 1;
        }
      }}
      data-testid="mobile-footer-pyramid-3d"
      className="relative z-10 w-full max-w-[360px] h-[255px] -mb-[4px] overflow-visible cursor-pointer select-none motion-reduce:hidden focus-visible:outline-none"
    >
      {/* Oversized invisible safe-zone canvas (+130px top headroom & full-viewport width) so tapped bouncing letters NEVER clip */}
      <div
        ref={containerRef}
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 w-[min(100vw,480px)] h-[385px]"
      >
        <canvas
          ref={canvasRef}
          className="w-full h-full block pointer-events-none"
          aria-hidden="true"
        />
      </div>
    </div>
  );
};
