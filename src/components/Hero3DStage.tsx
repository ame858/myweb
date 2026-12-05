import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  createCreativeLetterGeometry,
  MACARON_LETTER_PALETTES,
} from '../utils/creative3DLetters';
import {
  STACK_PLATFORM_POSES,
  computeFooterSlotTarget,
  computePedestalLayout,
  shortestAngleDiff,
  shouldEnterFooterMode,
  stepFooterLetterPhysics,
  type StackPlatformPose,
} from '../utils/footerStackPhysics';
import {
  computeHeroArcLayout,
  computeHeroDropBoundsAtZ,
} from '../utils/heroArcLayout';
import {
  computeMacaronStageLayout,
  createPatisserieMacaron,
} from '../utils/patisserieMacaron';
import {
  RESTING_SPOTLIGHT,
  evaluateNightThreeLights,
  stepNightLightingMix,
} from '../utils/nightPatisserie';

interface Hero3DStageProps {
  userName: string;
  joltTick: number;
  onAssembledCountChange?: (count: number) => void;
}

interface LetterNode {
  char: string;
  index: number;
  group: THREE.Group;
  mesh: THREE.Mesh;
  faceMat: THREE.MeshPhysicalMaterial;
  rimMat: THREE.MeshPhysicalMaterial;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  scale: number;
  hoverMix: number;
  restOffsetY: number;
  restZ: number;
  restRy: number;
  restRz: number;
  fallSpreadX: number;
  fallPhase: number;
  spinSeed: number;
  stackPose: StackPlatformPose;
  wasFalling: boolean;
  footerInitialized: boolean;
  lastSlotFloorY: number | null;
  isSettledOnFloor: boolean;
  footerTargetRx: number;
  footerTargetRy: number;
  footerTargetRz: number;
  pushCooldown: number;
  airTime: number;
  touchdownPulse: number;
}

// Pre-allocated scratch helpers outside animation loop
const _pointerNdc = new THREE.Vector2(0, 0);
const _pointerView = new THREE.Vector2(0, 0);
const _raycaster = new THREE.Raycaster();

export const Hero3DStage: React.FC<Hero3DStageProps> = ({
  userName,
  joltTick,
  onAssembledCountChange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const assembledCbRef = useRef(onAssembledCountChange);
  const joltSignalRef = useRef<number>(0);

  useEffect(() => {
    assembledCbRef.current = onAssembledCountChange;
  }, [onAssembledCountChange]);

  useEffect(() => {
    if (joltTick === 0) return;
    joltSignalRef.current += 1;
  }, [joltTick]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    let frameId = 0;
    let disposed = false;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    const isMobileDevice =
      window.innerWidth < 768 ||
      (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

    const getCanvasSize = () => ({
      vw: canvas.clientWidth || document.documentElement.clientWidth || window.innerWidth || 1,
      vh: canvas.clientHeight || window.innerHeight || 1,
    });

    const getTargetPixelRatio = () =>
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, isMobileDevice ? 1.25 : 2);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(getTargetPixelRatio());
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(38, 1, 10, 4500);
    let lastSyncedW = 0;
    let lastSyncedH = 0;

    const syncCamera = () => {
      const { vw, vh } = getCanvasSize();
      lastSyncedW = vw;
      lastSyncedH = vh;
      const fov = vw < 640 ? 46 : 38;
      camera.fov = fov;
      camera.aspect = vw / vh;
      const dist = vh / (2 * Math.tan(THREE.MathUtils.degToRad(fov / 2)));
      camera.position.set(0, 0, dist);
      camera.near = Math.max(20, dist * 0.12);
      camera.far = dist * 4.8;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(getTargetPixelRatio());
      renderer.setSize(vw, vh, false);
    };
    syncCamera();

    // Warm Patisserie Studio 3-Point Lighting
    const hemiLight = new THREE.HemisphereLight(0xfff7f2, 0xe8b4a8, 1.2);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff6ec, 1.85);
    keyLight.position.set(420, 620, 720);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xffe0eb, 0.98);
    fillLight.position.set(-480, 220, 500);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffd2a6, 1.3);
    rimLight.position.set(-240, -380, -380);
    scene.add(rimLight);

    // Overhead warm champagne gallery spotlight for After-Hours Night Patisserie Footer
    const gallerySpot = new THREE.SpotLight(0xffe2be, 0, 2200, Math.PI / 3.6, 0.72, 0);
    gallerySpot.position.set(-220, 520, 420);
    scene.add(gallerySpot);
    scene.add(gallerySpot.target);

    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];

    // =========================================================================
    // 1. ENLARGED PARISIAN PATISSERIE 3D MACARON SCULPTURE
    // =========================================================================
    const macaron = createPatisserieMacaron(renderer.capabilities.getMaxAnisotropy());
    scene.add(macaron.root);

    // =========================================================================
    // 2. CREATIVE THICK GLOSSY 3D MYUNAME LETTERS (Deep Cocoa + Pistachio)
    // =========================================================================
    const chars = Array.from(userName.toUpperCase());
    const fallSpreadPattern = [-0.34, -0.18, -0.06, 0.08, 0.21, 0.33, -0.12];

    const lettersGroup = new THREE.Group();
    scene.add(lettersGroup);

    const initVw = window.innerWidth || 1280;
    const initVh = window.innerHeight || 760;
    const initMacLayout = computeMacaronStageLayout(initVw, initVh, camera.position.z);
    macaron.root.position.set(0, initMacLayout.yLift, initMacLayout.z);
    macaron.root.scale.setScalar(initMacLayout.scale);

    const initialHeroArc = computeHeroArcLayout(
      chars.length,
      initVw,
      initVh,
      camera.position.z,
      initMacLayout.yLift - Math.min(10, initVh * 0.012)
    );

    const letterNodes: LetterNode[] = chars.map((ch, idx) => {
      const palette = MACARON_LETTER_PALETTES[idx % MACARON_LETTER_PALETTES.length];
      const geo = createCreativeLetterGeometry(ch, { lowPoly: isMobileDevice });
      geometries.push(geo);

      const faceMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(palette.faceHex),
        roughness: palette.faceRoughness,
        metalness: palette.faceMetalness,
        clearcoat: palette.faceClearcoat,
        clearcoatRoughness: 0.07,
        iridescence: isMobileDevice ? 0 : palette.faceIridescence,
        iridescenceIOR: 1.35,
        sheen: isMobileDevice ? 0 : palette.faceMetalness < 0.4 ? 0.34 : 0.08,
        sheenRoughness: 0.42,
        sheenColor: new THREE.Color('#FFF6EC'),
        envMapIntensity: palette.faceMetalness > 0.5 ? 1.85 : 1.38,
      });

      const rimMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(palette.rimHex),
        roughness: palette.rimRoughness,
        metalness: palette.rimMetalness,
        clearcoat: 0.65,
        clearcoatRoughness: 0.14,
        emissive: new THREE.Color(palette.rimEmissiveHex),
        emissiveIntensity: 0.06,
        envMapIntensity: 1.75,
      });
      materials.push(faceMat, rimMat);

      const mesh = new THREE.Mesh(geo, [faceMat, rimMat]);
      mesh.layers.enable(1);
      mesh.userData = { kind: 'letter', index: idx };

      const group = new THREE.Group();
      group.add(mesh);
      lettersGroup.add(group);

      const arcPose = initialHeroArc.poses[idx];
      group.position.set(arcPose.x, arcPose.y, arcPose.z);
      group.rotation.set(0, arcPose.ry, arcPose.rz);
      group.scale.setScalar(arcPose.scale);

      const pose = STACK_PLATFORM_POSES[idx % STACK_PLATFORM_POSES.length];

      return {
        char: ch,
        index: idx,
        group,
        mesh,
        faceMat,
        rimMat,
        x: arcPose.x,
        y: arcPose.y,
        z: arcPose.z,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: arcPose.ry,
        rz: arcPose.rz,
        vrx: 0,
        vry: 0,
        vrz: 0,
        scale: arcPose.scale,
        hoverMix: 0,
        restOffsetY: arcPose.y,
        restZ: arcPose.z,
        restRy: arcPose.ry,
        restRz: arcPose.rz,
        fallSpreadX: fallSpreadPattern[idx % fallSpreadPattern.length],
        fallPhase: idx * 1.13 + 0.4,
        spinSeed: idx * 1.37 + 0.6,
        stackPose: pose,
        wasFalling: false,
        footerInitialized: false,
        lastSlotFloorY: null,
        isSettledOnFloor: false,
        footerTargetRx: pose.rx,
        footerTargetRy: pose.ry,
        footerTargetRz: pose.rz,
        pushCooldown: 0,
        airTime: 0,
        touchdownPulse: 0,
      };
    });

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let smoothMouseX = 0;
    let smoothMouseY = 0;
    let pointerWorldX = 0;
    let pointerWorldY = 0;
    let pointerVelX = 0;
    let pointerVelY = 0;
    let lastPointerClientX = window.innerWidth * 0.5;
    let lastPointerClientY = window.innerHeight * 0.5;
    let lastPointerTime = performance.now();

    let macaronSpinVel = 0;
    let macaronSpinAngle = 0;
    let macaronBounceVel = 0;
    let macaronBounceOffset = 0;
    let macaronExpandMix = 0;
    let heroDropped = false;
    let lastHandledJolt = joltSignalRef.current;
    let hoveredKind: 'none' | 'macaron' | 'letter' = 'none';
    let hoveredLetterIndex = -1;
    let lastReportedAssembled = -1;

    let prevScrollY = window.scrollY || window.pageYOffset || 0;
    let lastTime = performance.now();
    let contextLost = false;

    const raycastTargets: THREE.Object3D[] = [
      ...macaron.raycastTargets,
      ...letterNodes.map((n) => n.mesh),
    ];

    const triggerDropInHero = (impulseOriginX?: number) => {
      heroDropped = true;
      macaronSpinVel += 3.8;
      macaronBounceVel += 0.24;
      letterNodes.forEach((node, idx) => {
        const dir =
          typeof impulseOriginX === 'number'
            ? Math.sign(node.x - impulseOriginX) || (idx % 2 === 0 ? -1 : 1)
            : idx % 2 === 0
              ? -1
              : 1;
        // Weightless gold-leaf release: soft staggered upward breath + airy flutter
        node.vy += 48 + (idx % 3) * 26 + Math.random() * 28;
        node.vx += dir * (28 + Math.random() * 44);
        node.vz += (Math.random() - 0.5) * 48;
        node.vrx += (Math.random() - 0.5) * 1.4;
        node.vry += dir * (0.9 + Math.random() * 0.9);
        node.vrz += (Math.random() - 0.5) * 1.1;
      });
    };

    const handlePointerMove = (e: PointerEvent) => {
      // Ignore touch drags so mobile vertical scrolling never knocks the 4 footer base letters askew
      if (e.pointerType === 'touch') return;
      const { vw, vh } = getCanvasSize();
      const nowP = performance.now();
      const dtP = Math.max(0.008, (nowP - lastPointerTime) / 1000);

      const rawVx = (e.clientX - lastPointerClientX) / dtP;
      const rawVy = -(e.clientY - lastPointerClientY) / dtP;
      pointerVelX = THREE.MathUtils.clamp(rawVx, -1800, 1800);
      pointerVelY = THREE.MathUtils.clamp(rawVy, -1800, 1800);
      lastPointerClientX = e.clientX;
      lastPointerClientY = e.clientY;
      lastPointerTime = nowP;

      pointerWorldX = e.clientX - vw * 0.5;
      pointerWorldY = vh * 0.5 - e.clientY;

      _pointerView.set((e.clientX / vw - 0.5) * 2, (e.clientY / vh - 0.5) * 2);
      _pointerNdc.set((e.clientX / vw) * 2 - 1, -(e.clientY / vh) * 2 + 1);

      _raycaster.layers.set(1);
      _raycaster.setFromCamera(_pointerNdc, camera);
      const hits = _raycaster.intersectObjects(raycastTargets, false);

      const cursorEl = document.getElementById('lusion-cursor');
      const cursorTagEl = cursorEl?.querySelector<HTMLElement>('.cursor-tag') ?? null;
      if (hits.length > 0) {
        const hitMeta = hits[0].object.userData as { kind?: string; index?: number };
        if (hitMeta?.kind === 'letter' && typeof hitMeta.index === 'number') {
          hoveredKind = 'letter';
          hoveredLetterIndex = hitMeta.index;
          const scrollY = window.scrollY || window.pageYOffset || 0;
          const maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);
          const scrollProg = Math.min(1, Math.max(0, scrollY / maxScroll));
          if (cursorEl) {
            if (cursorTagEl) {
              cursorTagEl.textContent =
                scrollProg > 0.78 ? 'NUDGE' : heroDropped ? 'POP' : 'DROP';
            }
            cursorEl.classList.add('cursor-active');
          }
          return;
        }
        if (hitMeta?.kind === 'macaron') {
          hoveredKind = 'macaron';
          hoveredLetterIndex = -1;
          if (cursorEl) {
            if (cursorTagEl) {
              cursorTagEl.textContent = 'SPIN';
            }
            cursorEl.classList.add('cursor-active');
          }
          return;
        }
      }

      if (hoveredKind !== 'none') {
        hoveredKind = 'none';
        hoveredLetterIndex = -1;
        if (cursorEl) {
          if (cursorTagEl) {
            cursorTagEl.textContent = '';
          }
          cursorEl.classList.remove('cursor-active');
        }
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      const targetEl = e.target as HTMLElement | null;
      if (targetEl?.closest('button, a, input, textarea, [role="dialog"]')) {
        return;
      }
      const { vw, vh } = getCanvasSize();
      _pointerNdc.set((e.clientX / vw) * 2 - 1, -(e.clientY / vh) * 2 + 1);
      _raycaster.layers.set(1);
      _raycaster.setFromCamera(_pointerNdc, camera);
      const hits = _raycaster.intersectObjects(raycastTargets, false);
      if (hits.length === 0) return;

      const hitMeta = hits[0].object.userData as { kind?: string; index?: number };
      const worldX = e.clientX - vw * 0.5;

      if (hitMeta?.kind === 'macaron') {
        macaronSpinVel += 6.2;
        macaronBounceVel += 0.36;
        letterNodes.forEach((node, idx) => {
          node.vy += 120;
          node.vrz += (idx % 2 === 0 ? -1 : 1) * 1.4;
        });
      } else if (hitMeta?.kind === 'letter' && typeof hitMeta.index === 'number') {
        const scrollY = window.scrollY || window.pageYOffset || 0;
        const maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);
        const scrollProgress = Math.min(1, Math.max(0, scrollY / maxScroll));

        if (scrollProgress <= 0.06 && !heroDropped) {
          triggerDropInHero(worldX);
        } else {
          const node = letterNodes[hitMeta.index];
          if (node) {
            node.isSettledOnFloor = false;
            node.vy = Math.max(node.vy, 380);
            node.vx += (Math.random() - 0.5) * 200;
            node.vrx += (Math.random() - 0.5) * 5.2;
            node.vry += (Math.random() - 0.5) * 5.2;
            node.vrz += (Math.random() - 0.5) * 4.8;
          }
          macaronSpinVel += 2.6;
          macaronBounceVel += 0.16;
        }
      }
    };

    const handleResize = () => {
      if (disposed) return;
      syncCamera();
      const { vw, vh } = getCanvasSize();
      const scrollY = window.scrollY || window.pageYOffset || 0;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);
      const scrollProgress = Math.min(1, Math.max(0, scrollY / maxScroll));
      if (!heroDropped && scrollProgress <= 0.032) {
        const anchorEl = document.getElementById('hero-macaron-anchor');
        const anchorRect = anchorEl?.getBoundingClientRect();
        const macaronCenterX = anchorRect
          ? anchorRect.left + anchorRect.width * 0.5
          : vw * 0.5;
        const macaronCenterY = anchorRect
          ? anchorRect.top + anchorRect.height * 0.5
          : vh * 0.5 - scrollY;
        const macLayout = computeMacaronStageLayout(vw, vh, camera.position.z);
        const macY = vh * 0.5 - macaronCenterY + macLayout.yLift;
        macaron.root.position.set(macaronCenterX - vw * 0.5, macY, macLayout.z);
        macaron.root.scale.setScalar(macLayout.scale);

        const arc = computeHeroArcLayout(
          letterNodes.length,
          vw,
          vh,
          camera.position.z,
          macY - Math.min(10, vh * 0.012)
        );
        letterNodes.forEach((node, idx) => {
          const p = arc.poses[idx];
          node.x = p.x;
          node.y = p.y;
          node.z = p.z;
          node.scale = p.scale;
          node.ry = p.ry;
          node.rz = p.rz;
        });
      }
    };

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    const handleContextRestored = () => {
      contextLost = false;
    };

    let isNightFooterEnabled = true;
    let nightSpotX01 = RESTING_SPOTLIGHT.x01;
    let nightSpotY01 = RESTING_SPOTLIGHT.y01;
    let nightBeamX01 = 0.285;
    let nightBlackout01 = 0;
    let nightLightingMix = 0;

    const handleNightSpotlight = (e: Event) => {
      const detail = (
        e as CustomEvent<{
          enabled?: boolean;
          x01?: number;
          y01?: number;
          beamX01?: number;
          blackout01?: number;
        }>
      ).detail;
      if (typeof detail?.enabled === 'boolean') {
        isNightFooterEnabled = detail.enabled;
      }
      if (typeof detail?.x01 === 'number') {
        nightSpotX01 = detail.x01;
      }
      if (typeof detail?.y01 === 'number') {
        nightSpotY01 = detail.y01;
      }
      if (typeof detail?.beamX01 === 'number') {
        nightBeamX01 = detail.beamX01;
      }
      if (typeof detail?.blackout01 === 'number') {
        nightBlackout01 = Math.max(0, Math.min(1, detail.blackout01));
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    window.addEventListener('resize', handleResize);
    window.visualViewport?.addEventListener('resize', handleResize);
    window.addEventListener('myuname:night-spotlight', handleNightSpotlight);
    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);

    let wasCanvasActive = true;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext | null;
      if (!gl || !gl.fenceSync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const renderFrame = (now: number) => {
      if (disposed) return;
      const elapsedSec = Math.min(0.32, Math.max(0.004, (now - lastTime) / 1000));
      const dt = Math.min(0.045, elapsedSec);
      lastTime = now;
      const t = now * 0.001;

      if (!contextLost) {
        const { vw, vh } = getCanvasSize();
        // Auto-resync camera & projection whenever mobile browser chrome expands/collapses canvas height
        if (Math.abs(vw - lastSyncedW) >= 1 || Math.abs(vh - lastSyncedH) >= 1) {
          syncCamera();
        }
        const scrollY = window.scrollY || window.pageYOffset || 0;
        const scrollDelta = scrollY - prevScrollY;
        prevScrollY = scrollY;

        // Gentle pointer velocity decay when mouse pauses
        pointerVelX *= Math.pow(0.03, dt);
        pointerVelY *= Math.pow(0.03, dt);

        const maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);
        const scrollProgress = Math.min(1, Math.max(0, scrollY / maxScroll));

        if (joltSignalRef.current !== lastHandledJolt) {
          lastHandledJolt = joltSignalRef.current;
          macaronSpinVel += 7.5;
          macaronBounceVel += 0.42;
          if (scrollProgress <= 0.06 && !heroDropped) {
            triggerDropInHero(0);
          } else {
            letterNodes.forEach((node, idx) => {
              node.isSettledOnFloor = false;
              node.vy = Math.max(node.vy, 320 + Math.random() * 160);
              node.vx += (idx % 2 === 0 ? -1 : 1) * (110 + Math.random() * 120);
              node.vrx += (Math.random() - 0.5) * 5.2;
              node.vry += (Math.random() - 0.5) * 5.2;
              node.vrz += (Math.random() - 0.5) * 4.5;
            });
          }
        }

        if (scrollProgress < 0.015 && heroDropped && scrollDelta < -1) {
          heroDropped = false;
        }

        // 1. Pointer Parallax
        smoothMouseX = THREE.MathUtils.damp(smoothMouseX, _pointerView.x, 4.5, dt);
        smoothMouseY = THREE.MathUtils.damp(smoothMouseY, _pointerView.y, 4.5, dt);

        // 2. Enlarged Parisian Patisserie 3D Macaron set behind MYUNAME in Hero
        const anchorEl = document.getElementById('hero-macaron-anchor');
        const anchorRect = anchorEl?.getBoundingClientRect();
        const macaronCenterScreenX = anchorRect
          ? anchorRect.left + anchorRect.width * 0.5
          : vw * 0.5;
        const macaronCenterScreenY = anchorRect
          ? anchorRect.top + anchorRect.height * 0.5
          : vh * 0.5 - scrollY;

        const macLayout = computeMacaronStageLayout(vw, vh, camera.position.z);
        const macaronWorldX = macaronCenterScreenX - vw * 0.5;
        const macaronWorldY = vh * 0.5 - macaronCenterScreenY + macLayout.yLift;
        const hoverScale = hoveredKind === 'macaron' ? 1.04 : 1.0;

        macaronSpinVel = THREE.MathUtils.damp(macaronSpinVel, 0, 3.8, dt);
        macaronBounceVel = THREE.MathUtils.damp(macaronBounceVel, 0, 6.2, dt);
        macaronSpinAngle += (0.36 + macaronSpinVel) * dt;
        macaronBounceOffset = THREE.MathUtils.damp(
          macaronBounceOffset,
          macaronBounceVel,
          8.5,
          dt
        );

        const targetExpand = heroDropped || scrollProgress > 0.04 ? 1 : 0;
        macaronExpandMix = THREE.MathUtils.damp(macaronExpandMix, targetExpand, 5.2, dt);

        const floatY = (Math.sin(t * 1.45) * 0.11 + macaronBounceOffset) * macLayout.scale;
        macaron.root.position.set(macaronWorldX, macaronWorldY + floatY, macLayout.z);
        macaron.root.scale.setScalar(macLayout.scale * hoverScale);
        macaron.root.visible =
          !anchorRect || (anchorRect.bottom > -240 && anchorRect.top < vh + 240);

        macaron.update({
          time: t,
          dt,
          spinAngle: macaronSpinAngle,
          bounceOffset: macaronBounceOffset,
          expandMix: macaronExpandMix,
          smoothMouseX,
          smoothMouseY,
          isHovered: hoveredKind === 'macaron',
        });

        // 3. 3-Stage Choreography for the 7 Cocoa + Pistachio 3D Letters
        const n = letterNodes.length;
        const heroArcLayout = computeHeroArcLayout(
          n,
          vw,
          vh,
          camera.position.z,
          macaronWorldY - Math.min(10, vh * 0.012)
        );
        const heroLetterScale = heroArcLayout.baseScale;

        const useLocalMobileFooter = vw < 768;
        const collectorBinEl =
          !useLocalMobileFooter && scrollProgress > 0.62
            ? document.getElementById('collector-bin')
            : null;
        const pedestalEl =
          !useLocalMobileFooter && scrollProgress > 0.62
            ? document.getElementById('stack-pedestal-platform')
            : null;
        const collectorRect = collectorBinEl?.getBoundingClientRect() ?? null;
        const pedestalRect = pedestalEl?.getBoundingClientRect() ?? null;
        const inFooterMode =
          !useLocalMobileFooter &&
          shouldEnterFooterMode(scrollProgress, collectorRect, pedestalRect, vh);
        const pedestalLayout =
          inFooterMode && collectorRect && pedestalRect
            ? computePedestalLayout(pedestalRect, collectorRect)
            : null;

        let landedCount = 0;

        for (let i = 0; i < n; i++) {
          const node = letterNodes[i];
          const isHovered = hoveredKind === 'letter' && hoveredLetterIndex === i;
          node.hoverMix = THREE.MathUtils.damp(node.hoverMix, isHovered ? 1 : 0, 10, dt);
          node.pushCooldown = Math.max(0, node.pushCooldown - dt);

          // Piano-key sequential release (M -> Y -> U -> N -> A -> M -> E)
          const releaseThreshold = 0.024 + i * 0.013;

          if (inFooterMode && pedestalLayout) {
            // STAGE 3: Weightless Gold-Leaf Descent through Spotlight -> Velvet Touchdown on Champagne-Gold Blade
            node.wasFalling = false;
            node.group.visible = true;
            const pose = node.stackPose;
            const slotTarget = computeFooterSlotTarget(
              pose,
              pedestalLayout,
              vw,
              vh,
              camera.position.z
            );
            const depthScale = (camera.position.z - slotTarget.worldZ) / camera.position.z;
            const subSteps = Math.max(1, Math.ceil(elapsedSec / 0.025));
            const stepDt = elapsedSec / subSteps;
            const pointerNudge = isMobileDevice
              ? undefined
              : {
                  pointerWorldX: pointerWorldX * depthScale,
                  pointerWorldY: pointerWorldY * depthScale,
                  pointerVelX: pointerVelX * depthScale,
                  pointerVelY: pointerVelY * depthScale,
                };
            const wasSettledBefore = node.isSettledOnFloor;
            let landed = false;
            for (let s = 0; s < subSteps; s++) {
              landed = stepFooterLetterPhysics(
                node,
                pose,
                slotTarget,
                i,
                n,
                stepDt,
                s === 0 ? pointerNudge : undefined
              );
            }
            // Dispatch champagne-gold horizon blade ripple the instant a letter kisses the blade!
            if (!wasSettledBefore && node.isSettledOnFloor && node.touchdownPulse > 0.2) {
              const spanW = Math.max(1, slotTarget.rightWorldBound - slotTarget.leftWorldBound);
              const x01 = THREE.MathUtils.clamp(
                (node.x - slotTarget.leftWorldBound) / spanW,
                0.08,
                0.92
              );
              window.dispatchEvent(
                new CustomEvent('myuname:blade-ripple', {
                  detail: { x01, intensity: node.touchdownPulse, tier: pose.tier },
                })
              );
            }
            if (landed) {
              landedCount++;
            }
          } else if (scrollProgress > releaseThreshold) {
            // STAGE 2: Piano-Key Weightless Gold-Leaf Drift Out of Hero (gentle air drag + slow tumble)
            node.footerInitialized = false;
            node.lastSlotFloorY = null;
            node.isSettledOnFloor = false;
            node.touchdownPulse = 0;
            const offBottomY = -vh * 0.5 - 280;
            if (!node.wasFalling) {
              node.wasFalling = true;
              if (scrollProgress > 0.22) {
                node.y = offBottomY;
                node.vy = 0;
                node.vx = 0;
                node.group.visible = false;
                continue;
              }
              const leafDir = i % 2 === 0 ? 1 : -1;
              node.vx += leafDir * (22 + Math.random() * 28);
              node.vy = Math.min(node.vy, -36 - (i % 3) * 14);
              node.vrx = leafDir * (0.55 + Math.random() * 0.45);
              node.vry = -leafDir * (0.9 + Math.random() * 0.6);
              node.vrz = leafDir * (0.45 + Math.random() * 0.4);
            }

            if (node.y > offBottomY) {
              node.group.visible = true;
              // Viscous gold-leaf air drag & sinusoidal flutter as it glides off-screen
              node.vy = Math.max(-540, node.vy - 680 * dt);
              const flutterVx = Math.sin(t * 2.9 + node.fallPhase) * 38;
              node.x += (node.vx + flutterVx) * dt;
              node.y += node.vy * dt;
              node.z += node.vz * dt;
              node.vx *= Math.exp(-1.4 * dt);
              node.vz *= Math.exp(-1.8 * dt);

              node.rx += node.vrx * dt;
              node.ry += node.vry * dt;
              node.rz += node.vrz * dt;
            } else {
              node.y = offBottomY;
              node.vy = 0;
              node.vx = 0;
              node.group.visible = false;
            }
          } else if (heroDropped) {
            node.group.visible = true;
            // STAGE 1B: Clicked in Hero -> Weightless Slow-Motion Gold-Leaf Drift onto Velvet Hero Floor
            node.wasFalling = false;
            node.footerInitialized = false;
            node.lastSlotFloorY = null;
            node.isSettledOnFloor = false;

            // Gentle gold-leaf glide (low gravity + capped terminal velocity + sinusoidal air flutter)
            node.vy = Math.max(-235, node.vy - 430 * dt);
            const airFlutter =
              Math.sin(t * 2.4 + node.fallPhase) * (Math.abs(node.vy) > 12 ? 34 : 0);
            node.x += (node.vx + airFlutter) * dt;
            node.y += node.vy * dt;
            node.z += node.vz * dt;

            node.vx *= Math.exp(-1.8 * dt);
            node.vz *= Math.exp(-2.4 * dt);
            const targetDropZ = Math.min(148, camera.position.z * 0.12) + (i % 3) * 20;
            node.z = THREE.MathUtils.damp(node.z, targetDropZ, 2.8, dt);
            node.scale = THREE.MathUtils.damp(node.scale, heroLetterScale * 0.88, 5.5, dt);

            const { leftBound, rightBound, floorY } = computeHeroDropBoundsAtZ(
              vw,
              vh,
              camera.position.z,
              node.z,
              node.scale
            );

            if (node.x < leftBound) {
              node.x = leftBound;
              node.vx = Math.abs(node.vx) * 0.3;
            } else if (node.x > rightBound) {
              node.x = rightBound;
              node.vx = -Math.abs(node.vx) * 0.3;
            }

            if (node.y <= floorY) {
              // Velvet touchdown: zero harsh clunk bounce, settles gracefully upright
              node.y = floorY;
              node.vy = 0;
              node.vx *= Math.exp(-6.0 * dt);
              node.rx += shortestAngleDiff(node.rx, 0) * Math.min(1, dt * 6.5);
              node.ry += shortestAngleDiff(node.ry, node.restRy * 0.5) * Math.min(1, dt * 6.5);
              node.rz += shortestAngleDiff(node.rz, node.restRz * 0.6) * Math.min(1, dt * 6.5);
              node.vrx *= 0.82;
              node.vry *= 0.82;
              node.vrz *= 0.82;
            } else {
              node.rx += node.vrx * dt;
              node.ry += node.vry * dt;
              node.rz += node.vrz * dt;
              node.vrx *= Math.exp(-1.1 * dt);
              node.vry *= Math.exp(-1.0 * dt);
              node.vrz *= Math.exp(-1.1 * dt);
            }
          } else {
            // STAGE 1A: 3D Orbital Arc Formation — Wrapping Gracefully Around the Macaron
            node.group.visible = true;
            node.wasFalling = false;
            node.footerInitialized = false;
            node.lastSlotFloorY = null;
            node.isSettledOnFloor = false;

            const arcPose = heroArcLayout.poses[i];
            const hoverLift = node.hoverMix * Math.min(22, arcPose.scale * 0.22);
            const bobAmp = Math.min(11, arcPose.scale * 0.11);
            const restX = arcPose.x;
            const restY = arcPose.y + Math.sin(t * 1.55 + node.spinSeed) * bobAmp + hoverLift;
            const restZ = arcPose.z + node.hoverMix * arcPose.hoverZPop;

            node.x = THREE.MathUtils.damp(node.x, restX, 6.5, elapsedSec);
            node.y = THREE.MathUtils.damp(node.y, restY, 6.5, elapsedSec);
            node.z = THREE.MathUtils.damp(node.z, restZ, 6.5, elapsedSec);
            node.vx *= 0.8;
            node.vy *= 0.8;
            node.vz *= 0.8;
            node.scale = THREE.MathUtils.damp(
              node.scale,
              arcPose.scale * (1 + node.hoverMix * 0.07),
              7.5,
              elapsedSec
            );

            const targetRx = smoothMouseY * 0.2 + Math.cos(t * 1.2 + node.spinSeed) * 0.05;
            const targetRy =
              arcPose.ry + smoothMouseX * 0.28 + Math.sin(t * 1.1 + node.spinSeed) * 0.07;
            const targetRz = arcPose.rz + Math.sin(t * 1.35 + node.spinSeed) * 0.035;

            node.rx += shortestAngleDiff(node.rx, targetRx) * Math.min(1, elapsedSec * 6.5);
            node.ry += shortestAngleDiff(node.ry, targetRy) * Math.min(1, elapsedSec * 6.5);
            node.rz += shortestAngleDiff(node.rz, targetRz) * Math.min(1, elapsedSec * 6.5);
          }
        }

        // Smoothly transition 3D lighting between bright Parisian Hero & scroll-blackout Spotlight Footer
        const nightStageActive =
          inFooterMode || (scrollProgress > 0.55 && nightBlackout01 > 0.04);
        const steppedNightMix = stepNightLightingMix(
          nightLightingMix,
          nightStageActive,
          isNightFooterEnabled,
          elapsedSec
        );
        nightLightingMix =
          isNightFooterEnabled && scrollProgress > 0.55
            ? Math.max(steppedNightMix, nightBlackout01)
            : steppedNightMix;
        const lightRig = evaluateNightThreeLights(
          nightLightingMix,
          nightSpotX01,
          nightSpotY01,
          vw,
          vh,
          nightBeamX01
        );
        hemiLight.intensity = lightRig.hemiIntensity;
        keyLight.intensity = lightRig.keyIntensity;
        fillLight.intensity = lightRig.fillIntensity;
        rimLight.intensity = lightRig.rimIntensity;
        gallerySpot.intensity = lightRig.spotIntensity;
        gallerySpot.position.set(lightRig.spotPosX, lightRig.spotPosY, 440);
        gallerySpot.target.position.set(lightRig.spotTargetX, lightRig.spotTargetY, 60);
        gallerySpot.target.updateMatrixWorld();

        // Sync transforms, velvet touchdown micro-cushion & live brushed-gold rim shimmer
        for (let i = 0; i < n; i++) {
          const node = letterNodes[i];
          const cushionSin = Math.sin(node.touchdownPulse * Math.PI);
          const cushionY = -cushionSin * node.scale * 0.045;
          const cushionScaleX = 1 + cushionSin * 0.032;
          const cushionScaleY = 1 - cushionSin * 0.04;

          node.group.position.set(node.x, node.y + cushionY, node.z);
          node.group.rotation.set(node.rx, node.ry, node.rz);
          node.group.scale.set(
            node.scale * cushionScaleX,
            node.scale * cushionScaleY,
            node.scale
          );
          node.rimMat.emissiveIntensity =
            0.06 +
            node.hoverMix * 0.28 +
            nightLightingMix * 0.24 +
            cushionSin * 0.42;
        }

        if (canvas.dataset.footerMode !== (inFooterMode ? 'true' : 'false')) {
          canvas.dataset.footerMode = inFooterMode ? 'true' : 'false';
        }
        if (canvas.dataset.footerLanded !== String(landedCount)) {
          canvas.dataset.footerLanded = String(landedCount);
        }
        canvas.dataset.nightMix = nightLightingMix.toFixed(2);

        if (landedCount !== lastReportedAssembled && assembledCbRef.current) {
          lastReportedAssembled = landedCount;
          assembledCbRef.current(landedCount);
        }

        const anyLetterVisible = letterNodes.some((node) => node.group.visible);
        const stageNeedsRender = macaron.root.visible || anyLetterVisible || inFooterMode;

        if (stageNeedsRender) {
          wasCanvasActive = true;
          renderer.render(scene, camera);
        } else if (wasCanvasActive) {
          // Pause 3D WebGL rendering completely while scrolling Zones 2-5 (0% GPU cost!)
          wasCanvasActive = false;
          renderer.clear();
        }
      }

      if (isSoftwareGl) {
        afterDraw(() => renderFrame(performance.now()));
      } else {
        frameId = requestAnimationFrame(renderFrame);
      }
    };

    frameId = requestAnimationFrame(renderFrame);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('resize', handleResize);
      window.visualViewport?.removeEventListener('resize', handleResize);
      window.removeEventListener('myuname:night-spotlight', handleNightSpotlight);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);

      macaron.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      envRT.dispose();
      renderer.dispose();
    };
  }, [userName]);

  return (
    <canvas
      id="hero-3d-stage-canvas"
      ref={canvasRef}
      className="fixed inset-0 w-full h-full pointer-events-none z-[42] motion-reduce:hidden"
      aria-hidden="true"
    />
  );
};
