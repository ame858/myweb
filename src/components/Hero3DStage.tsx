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

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(38, 1, 10, 4500);

    const syncCamera = () => {
      const vw = window.innerWidth || 1;
      const vh = window.innerHeight || 1;
      const fov = vw < 640 ? 46 : 38;
      camera.fov = fov;
      camera.aspect = vw / vh;
      const dist = vh / (2 * Math.tan(THREE.MathUtils.degToRad(fov / 2)));
      camera.position.set(0, 0, dist);
      camera.near = Math.max(20, dist * 0.12);
      camera.far = dist * 4.8;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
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
      const geo = createCreativeLetterGeometry(ch);
      geometries.push(geo);

      const faceMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(palette.faceHex),
        roughness: 0.15,
        metalness: 0.03,
        clearcoat: 0.94,
        clearcoatRoughness: 0.08,
        iridescence: 0.24,
        iridescenceIOR: 1.32,
        sheen: 0.36,
        sheenRoughness: 0.42,
        sheenColor: new THREE.Color('#FFF8F3'),
        envMapIntensity: 1.32,
      });

      const rimMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(palette.rimHex),
        roughness: 0.28,
        metalness: 0.0,
        clearcoat: 0.52,
        clearcoatRoughness: 0.16,
        sheen: 0.52,
        sheenRoughness: 0.48,
        sheenColor: new THREE.Color('#FFFFFF'),
        envMapIntensity: 1.04,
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
      macaronSpinVel += 5.4;
      macaronBounceVel += 0.34;
      letterNodes.forEach((node, idx) => {
        const dir =
          typeof impulseOriginX === 'number'
            ? Math.sign(node.x - impulseOriginX) || (idx % 2 === 0 ? -1 : 1)
            : idx % 2 === 0
              ? -1
              : 1;
        node.vy += 180 + Math.random() * 240;
        node.vx += dir * (80 + Math.random() * 150);
        node.vz += (Math.random() - 0.5) * 140;
        node.vrx += (Math.random() - 0.5) * 5.2;
        node.vry += (Math.random() - 0.5) * 5.8;
        node.vrz += (Math.random() - 0.5) * 4.4;
      });
    };

    const handlePointerMove = (e: PointerEvent) => {
      const vw = window.innerWidth || 1;
      const vh = window.innerHeight || 1;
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
      if (hits.length > 0) {
        const hitMeta = hits[0].object.userData as { kind?: string; index?: number };
        if (hitMeta?.kind === 'letter' && typeof hitMeta.index === 'number') {
          hoveredKind = 'letter';
          hoveredLetterIndex = hitMeta.index;
          const scrollY = window.scrollY || window.pageYOffset || 0;
          const maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);
          const scrollProg = Math.min(1, Math.max(0, scrollY / maxScroll));
          if (cursorEl) {
            cursorEl.textContent =
              scrollProg > 0.78 ? 'NUDGE!' : heroDropped ? 'POP!' : 'DROP!';
            cursorEl.classList.add('cursor-active');
          }
          return;
        }
        if (hitMeta?.kind === 'macaron') {
          hoveredKind = 'macaron';
          hoveredLetterIndex = -1;
          if (cursorEl) {
            cursorEl.textContent = 'SPIN!';
            cursorEl.classList.add('cursor-active');
          }
          return;
        }
      }

      if (hoveredKind !== 'none') {
        hoveredKind = 'none';
        hoveredLetterIndex = -1;
        if (cursorEl) {
          cursorEl.textContent = '';
          cursorEl.classList.remove('cursor-active');
        }
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      const targetEl = e.target as HTMLElement | null;
      if (targetEl?.closest('button, a, input, textarea, [role="dialog"]')) {
        return;
      }
      const vw = window.innerWidth || 1;
      const vh = window.innerHeight || 1;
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
      const vw = window.innerWidth || 1;
      const vh = window.innerHeight || 1;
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

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    window.addEventListener('resize', handleResize);
    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);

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
        const vw = window.innerWidth || 1;
        const vh = window.innerHeight || 1;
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

        const collectorBinEl =
          scrollProgress > 0.62 ? document.getElementById('collector-bin') : null;
        const pedestalEl =
          scrollProgress > 0.62 ? document.getElementById('stack-pedestal-platform') : null;
        const collectorRect = collectorBinEl?.getBoundingClientRect() ?? null;
        const pedestalRect = pedestalEl?.getBoundingClientRect() ?? null;
        const inFooterMode = shouldEnterFooterMode(scrollProgress, collectorRect, pedestalRect, vh);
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

          const releaseThreshold = 0.032 + i * 0.011;

          if (inFooterMode && pedestalLayout) {
            // STAGE 3: Drop Cleanly from Above & Rest Solidly on the Left Biscuit Pedestal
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
            const pointerNudge = {
              pointerWorldX: pointerWorldX * depthScale,
              pointerWorldY: pointerWorldY * depthScale,
              pointerVelX: pointerVelX * depthScale,
              pointerVelY: pointerVelY * depthScale,
            };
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
            if (landed) {
              landedCount++;
            }
          } else if (scrollProgress > releaseThreshold) {
            // STAGE 2: Leave Zone 1 -> Drop Straight Off Bottom of Screen (No Floating Across Zones 2-4)
            node.footerInitialized = false;
            node.lastSlotFloorY = null;
            node.isSettledOnFloor = false;
            const offBottomY = -vh * 0.5 - 280;
            if (!node.wasFalling) {
              node.wasFalling = true;
              if (scrollProgress > 0.18) {
                node.y = offBottomY;
                node.vy = 0;
                node.vx = 0;
                node.group.visible = false;
                continue;
              }
              node.vx += (Math.random() - 0.5) * 140;
              node.vy = Math.min(node.vy, -140 - Math.random() * 140);
              node.vrx = (Math.random() - 0.5) * 4.0;
              node.vry = (Math.random() - 0.5) * 4.4;
              node.vrz = (Math.random() - 0.5) * 3.8;
            }

            if (node.y > offBottomY) {
              node.group.visible = true;
              node.vy -= 2950 * dt;
              node.x += node.vx * dt;
              node.y += node.vy * dt;
              node.z += node.vz * dt;
              node.vx *= 0.99;
              node.vz *= 0.96;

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
            // STAGE 1B: Clicked in Hero -> Genuine 3D Gravity Drop onto Hero Floor (perspective-safe bounds)
            node.wasFalling = false;
            node.footerInitialized = false;
            node.lastSlotFloorY = null;
            node.isSettledOnFloor = false;

            node.vy -= 1580 * dt;
            node.x += node.vx * dt;
            node.y += node.vy * dt;
            node.z += node.vz * dt;

            node.vx *= 0.986;
            node.vz *= 0.94;
            const targetDropZ = Math.min(148, camera.position.z * 0.12) + (i % 3) * 20;
            node.z = THREE.MathUtils.damp(node.z, targetDropZ, 3.0, dt);
            node.scale = THREE.MathUtils.damp(node.scale, heroLetterScale * 0.88, 6.5, dt);

            const { leftBound, rightBound, floorY } = computeHeroDropBoundsAtZ(
              vw,
              vh,
              camera.position.z,
              node.z,
              node.scale
            );

            if (node.x < leftBound) {
              node.x = leftBound;
              node.vx = Math.abs(node.vx) * 0.66;
              node.vrz -= 1.8;
            } else if (node.x > rightBound) {
              node.x = rightBound;
              node.vx = -Math.abs(node.vx) * 0.66;
              node.vrz += 1.8;
            }

            if (node.y < floorY) {
              node.y = floorY;
              if (Math.abs(node.vy) > 65) {
                node.vy = -node.vy * 0.52;
                node.vrx *= 0.68;
                node.vry *= 0.68;
                node.vrz += (Math.random() - 0.5) * 1.4;
              } else {
                node.vy = 0;
                node.vx *= 0.88;
                node.vrx *= 0.85;
                node.vry *= 0.85;
                node.vrz *= 0.85;
              }
            }

            node.rx += node.vrx * dt;
            node.ry += node.vry * dt;
            node.rz += node.vrz * dt;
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

        // Sync transforms to Three.js scene
        for (let i = 0; i < n; i++) {
          const node = letterNodes[i];
          node.group.position.set(node.x, node.y, node.z);
          node.group.rotation.set(node.rx, node.ry, node.rz);
          node.group.scale.setScalar(node.scale);
        }

        if (canvas.dataset.footerMode !== (inFooterMode ? 'true' : 'false')) {
          canvas.dataset.footerMode = inFooterMode ? 'true' : 'false';
        }
        if (canvas.dataset.footerLanded !== String(landedCount)) {
          canvas.dataset.footerLanded = String(landedCount);
        }

        if (landedCount !== lastReportedAssembled && assembledCbRef.current) {
          lastReportedAssembled = landedCount;
          assembledCbRef.current(landedCount);
        }

        renderer.render(scene, camera);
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
      className="fixed inset-0 w-screen h-screen pointer-events-none z-[42] motion-reduce:hidden"
      aria-hidden="true"
    />
  );
};
