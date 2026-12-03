import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  createCreativeLetterGeometry,
  MACARON_LETTER_PALETTES,
} from '../utils/creative3DLetters';

interface Hero3DStageProps {
  userName: string;
  joltTick: number;
  onAssembledCountChange?: (count: number) => void;
}

interface StackPlatformPose {
  tier: 0 | 1 | 2;
  xUnits: number;
  yUnits: number;
  zOffset: number;
  rx: number;
  ry: number;
  rz: number;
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
  footerClearedSlot: boolean;
  footerTargetRx: number;
  footerTargetRy: number;
  footerTargetRz: number;
  pushCooldown: number;
}

// 3-Tier Pyramid Stack resting on the single Footer Biscuit Platform:
// Tier 0 (base 4: M Y U N) -> Tier 1 (middle 2: A M) -> Tier 2 (crown: E)
const STACK_PLATFORM_POSES: StackPlatformPose[] = [
  { tier: 0, xUnits: -1.72, yUnits: 0.66, zOffset: 48, rx: 0.05, ry: 0.14, rz: -0.08 },
  { tier: 0, xUnits: -0.58, yUnits: 0.66, zOffset: 62, rx: -0.04, ry: -0.12, rz: 0.06 },
  { tier: 0, xUnits: 0.58, yUnits: 0.66, zOffset: 54, rx: 0.04, ry: 0.15, rz: -0.06 },
  { tier: 0, xUnits: 1.72, yUnits: 0.66, zOffset: 60, rx: -0.05, ry: -0.14, rz: 0.09 },
  { tier: 1, xUnits: -0.68, yUnits: 1.92, zOffset: 68, rx: -0.06, ry: -0.18, rz: 0.1 },
  { tier: 1, xUnits: 0.68, yUnits: 1.92, zOffset: 76, rx: 0.06, ry: 0.16, rz: -0.1 },
  { tier: 2, xUnits: 0.0, yUnits: 3.12, zOffset: 84, rx: 0.05, ry: 0.12, rz: -0.07 },
];

// Pre-allocated scratch helpers outside animation loop
const _pointerNdc = new THREE.Vector2(0, 0);
const _pointerView = new THREE.Vector2(0, 0);
const _raycaster = new THREE.Raycaster();

function createMacaronShellGeometry(radius: number, height: number): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  pts.push(new THREE.Vector2(0, 0));
  pts.push(new THREE.Vector2(radius * 0.88, 0));
  pts.push(new THREE.Vector2(radius * 0.96, height * 0.12));
  pts.push(new THREE.Vector2(radius * 0.99, height * 0.24));
  pts.push(new THREE.Vector2(radius * 0.94, height * 0.34));
  const domeSteps = 14;
  for (let i = 0; i <= domeSteps; i++) {
    const t = i / domeSteps;
    const angle = t * (Math.PI * 0.5);
    const r = Math.cos(angle) * radius * 0.94;
    const y = height * 0.34 + Math.sin(angle) * (height * 0.66);
    pts.push(new THREE.Vector2(Math.max(0, r), y));
  }
  const geo = new THREE.LatheGeometry(pts, 56);
  geo.computeVertexNormals();
  return geo;
}

function createCreamFillingGeometry(radius: number, thickness: number): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0, -thickness * 0.5),
    new THREE.Vector2(radius * 0.82, -thickness * 0.5),
    new THREE.Vector2(radius * 0.98, -thickness * 0.28),
    new THREE.Vector2(radius * 1.03, 0),
    new THREE.Vector2(radius * 0.98, thickness * 0.28),
    new THREE.Vector2(radius * 0.82, thickness * 0.5),
    new THREE.Vector2(0, thickness * 0.5),
  ];
  const geo = new THREE.LatheGeometry(pts, 52);
  geo.computeVertexNormals();
  return geo;
}

function shortestAngleDiff(current: number, target: number): number {
  let diff = (target - current) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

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
    // 1. GIANT 3D WARM MACARON SCULPTURE
    // =========================================================================
    const macaronRoot = new THREE.Group();
    scene.add(macaronRoot);

    const macaronStack = new THREE.Group();
    macaronRoot.add(macaronStack);

    const shellGeo = createMacaronShellGeometry(1.52, 0.68);
    const creamGeo = createCreamFillingGeometry(1.44, 0.44);
    const haloGeo = new THREE.TorusGeometry(2.15, 0.14, 32, 96);
    const smallTorusGeo = new THREE.TorusGeometry(0.42, 0.14, 24, 48);
    const orbGeo = new THREE.SphereGeometry(0.32, 32, 32);
    const capsuleGeo = new THREE.CapsuleGeometry(0.14, 0.32, 12, 24);
    const shadowGeo = new THREE.PlaneGeometry(4.6, 4.6);
    geometries.push(shellGeo, creamGeo, haloGeo, smallTorusGeo, orbGeo, capsuleGeo, shadowGeo);

    const strawberryMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#FFB0AA'),
      roughness: 0.44,
      metalness: 0.0,
      clearcoat: 0.18,
      clearcoatRoughness: 0.32,
      sheen: 0.68,
      sheenRoughness: 0.52,
      sheenColor: new THREE.Color('#FFF0EA'),
      envMapIntensity: 0.92,
    });
    const creamMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#FFFCF7'),
      roughness: 0.22,
      metalness: 0.0,
      clearcoat: 0.62,
      clearcoatRoughness: 0.16,
      envMapIntensity: 1.05,
    });
    const apricotMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#FFD2B3'),
      roughness: 0.44,
      metalness: 0.0,
      clearcoat: 0.18,
      clearcoatRoughness: 0.32,
      sheen: 0.68,
      sheenRoughness: 0.52,
      sheenColor: new THREE.Color('#FFF4EC'),
      envMapIntensity: 0.92,
    });
    const butterGlazeMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#FFE496'),
      roughness: 0.13,
      metalness: 0.04,
      clearcoat: 0.94,
      clearcoatRoughness: 0.09,
      iridescence: 0.36,
      iridescenceIOR: 1.32,
      envMapIntensity: 1.28,
    });
    const rosePearlMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#F79EA6'),
      roughness: 0.15,
      metalness: 0.02,
      clearcoat: 0.92,
      clearcoatRoughness: 0.11,
      envMapIntensity: 1.22,
    });
    const caramelMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#F5B890'),
      roughness: 0.2,
      metalness: 0.04,
      clearcoat: 0.74,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.12,
    });
    materials.push(
      strawberryMat,
      creamMat,
      apricotMat,
      butterGlazeMat,
      rosePearlMat,
      caramelMat
    );

    const topShell = new THREE.Mesh(shellGeo, strawberryMat);
    topShell.position.set(0, 0.22, 0);
    topShell.layers.enable(1);
    macaronStack.add(topShell);

    const filling = new THREE.Mesh(creamGeo, creamMat);
    filling.position.set(0, 0, 0);
    filling.layers.enable(1);
    macaronStack.add(filling);

    const bottomShell = new THREE.Mesh(shellGeo, apricotMat);
    bottomShell.rotation.x = Math.PI;
    bottomShell.position.set(0, -0.22, 0);
    bottomShell.layers.enable(1);
    macaronStack.add(bottomShell);

    macaronStack.rotation.set(0.32, -0.28, -0.14);

    const haloRing = new THREE.Mesh(haloGeo, butterGlazeMat);
    haloRing.rotation.set(Math.PI * 0.36, 0.22, -0.35);
    haloRing.layers.enable(1);
    macaronRoot.add(haloRing);

    const satelliteGroup = new THREE.Group();
    macaronRoot.add(satelliteGroup);

    const roseOrb = new THREE.Mesh(orbGeo, rosePearlMat);
    roseOrb.position.set(-2.25, 0.85, 0.72);
    satelliteGroup.add(roseOrb);

    const miniRing = new THREE.Mesh(smallTorusGeo, creamMat);
    miniRing.position.set(2.2, -0.58, 0.65);
    miniRing.rotation.set(0.6, 0.8, 0.3);
    satelliteGroup.add(miniRing);

    const sprinkleA = new THREE.Mesh(capsuleGeo, caramelMat);
    sprinkleA.position.set(1.82, 1.15, -0.42);
    sprinkleA.rotation.set(0.5, 0.3, 0.9);
    satelliteGroup.add(sprinkleA);

    const sprinkleB = new THREE.Mesh(capsuleGeo, butterGlazeMat);
    sprinkleB.position.set(-1.72, -1.02, 0.48);
    sprinkleB.rotation.set(-0.4, 0.6, -0.7);
    satelliteGroup.add(sprinkleB);

    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 256;
    shadowCanvas.height = 256;
    const sCtx = shadowCanvas.getContext('2d');
    if (sCtx) {
      const grad = sCtx.createRadialGradient(128, 128, 14, 128, 128, 124);
      grad.addColorStop(0, 'rgba(164, 96, 78, 0.26)');
      grad.addColorStop(0.52, 'rgba(186, 118, 98, 0.09)');
      grad.addColorStop(1, 'rgba(255, 248, 243, 0)');
      sCtx.fillStyle = grad;
      sCtx.fillRect(0, 0, 256, 256);
    }
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    shadowTex.colorSpace = THREE.SRGBColorSpace;
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    });
    materials.push(shadowMat);

    const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    contactShadow.rotation.x = -Math.PI * 0.5;
    contactShadow.position.set(0, -1.85, 0);
    macaronRoot.add(contactShadow);

    // =========================================================================
    // 2. CREATIVE THICK GLOSSY 3D MYUNAME LETTERS (Deep Cocoa + Pistachio)
    // =========================================================================
    const chars = Array.from(userName.toUpperCase());
    const frontZPattern = [158, 186, 166, 198, 170, 184, 154];
    const yWavePattern = [-24, 14, -18, 20, -16, 12, -26];
    const yawPattern = [-0.16, 0.1, -0.08, 0.05, 0.11, -0.09, 0.16];
    const tiltPattern = [-0.07, 0.06, -0.04, 0.03, -0.05, 0.07, -0.06];
    const fallSpreadPattern = [-0.34, -0.18, -0.06, 0.08, 0.21, 0.33, -0.12];

    const lettersGroup = new THREE.Group();
    scene.add(lettersGroup);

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

      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 760;
      const initScale = Math.min(vw / (chars.length * 1.18), vh * 0.22, 138);
      const spacing = initScale * 1.12;
      const startX = (idx - (chars.length - 1) * 0.5) * spacing;
      const startZ = frontZPattern[idx % frontZPattern.length];
      const startY = yWavePattern[idx % yWavePattern.length];

      group.position.set(startX, startY, startZ);
      group.scale.setScalar(initScale);

      const pose = STACK_PLATFORM_POSES[idx % STACK_PLATFORM_POSES.length];

      return {
        char: ch,
        index: idx,
        group,
        mesh,
        faceMat,
        rimMat,
        x: startX,
        y: startY,
        z: startZ,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: yawPattern[idx % yawPattern.length],
        rz: tiltPattern[idx % tiltPattern.length],
        vrx: 0,
        vry: 0,
        vrz: 0,
        scale: initScale,
        hoverMix: 0,
        restOffsetY: startY,
        restZ: startZ,
        restRy: yawPattern[idx % yawPattern.length],
        restRz: tiltPattern[idx % tiltPattern.length],
        fallSpreadX: fallSpreadPattern[idx % fallSpreadPattern.length],
        fallPhase: idx * 1.13 + 0.4,
        spinSeed: idx * 1.37 + 0.6,
        stackPose: pose,
        wasFalling: false,
        footerInitialized: false,
        footerClearedSlot: false,
        footerTargetRx: pose.rx,
        footerTargetRy: pose.ry,
        footerTargetRz: pose.rz,
        pushCooldown: 0,
      };
    });

    [topShell, filling, bottomShell, haloRing].forEach((m) => {
      m.userData = { kind: 'macaron' };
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
      topShell,
      filling,
      bottomShell,
      haloRing,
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
            node.vy += 460;
            node.vx += (Math.random() - 0.5) * 260;
            node.vrx += (Math.random() - 0.5) * 6.5;
            node.vry += (Math.random() - 0.5) * 6.5;
            node.vrz += (Math.random() - 0.5) * 6.0;
          }
          macaronSpinVel += 2.6;
          macaronBounceVel += 0.16;
        }
      }
    };

    const handleResize = () => {
      if (disposed) return;
      syncCamera();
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
      const dt = Math.min(0.045, Math.max(0.004, (now - lastTime) / 1000));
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
              node.vy += 360 + Math.random() * 200;
              node.vx += (idx % 2 === 0 ? -1 : 1) * (140 + Math.random() * 150);
              node.vrx += (Math.random() - 0.5) * 6;
              node.vry += (Math.random() - 0.5) * 6;
              node.vrz += (Math.random() - 0.5) * 5;
            });
          }
        }

        if (scrollProgress < 0.015 && heroDropped && scrollDelta < -1) {
          heroDropped = false;
        }

        // 1. Pointer Parallax
        smoothMouseX = THREE.MathUtils.damp(smoothMouseX, _pointerView.x, 4.5, dt);
        smoothMouseY = THREE.MathUtils.damp(smoothMouseY, _pointerView.y, 4.5, dt);

        // 2. Giant 3D Macaron set behind MYUNAME in Hero
        const anchorEl = document.getElementById('hero-macaron-anchor');
        const anchorRect = anchorEl?.getBoundingClientRect();
        const macaronCenterScreenX = anchorRect
          ? anchorRect.left + anchorRect.width * 0.5
          : vw * 0.5;
        const macaronCenterScreenY = anchorRect
          ? anchorRect.top + anchorRect.height * 0.5
          : vh * 0.5 - scrollY;

        const macaronWorldX = macaronCenterScreenX - vw * 0.5;
        const macaronWorldY = vh * 0.5 - macaronCenterScreenY + Math.min(44, vh * 0.05);

        const macaronScale = Math.min(vw * 0.24, vh * 0.23, 146);
        const hoverScale = hoveredKind === 'macaron' ? 1.05 : 1.0;

        macaronSpinVel = THREE.MathUtils.damp(macaronSpinVel, 0, 3.8, dt);
        macaronBounceVel = THREE.MathUtils.damp(macaronBounceVel, 0, 6.2, dt);
        macaronSpinAngle += (0.4 + macaronSpinVel) * dt;
        macaronBounceOffset = THREE.MathUtils.damp(
          macaronBounceOffset,
          macaronBounceVel,
          8.5,
          dt
        );

        const targetExpand = heroDropped || scrollProgress > 0.04 ? 1 : 0;
        macaronExpandMix = THREE.MathUtils.damp(macaronExpandMix, targetExpand, 5.2, dt);

        const floatY = (Math.sin(t * 1.45) * 0.14 + macaronBounceOffset) * macaronScale;
        macaronRoot.position.set(macaronWorldX, macaronWorldY + floatY, -185);
        macaronRoot.scale.setScalar(macaronScale * hoverScale);
        macaronRoot.rotation.y = smoothMouseX * 0.42;
        macaronRoot.rotation.x = smoothMouseY * 0.24;
        macaronRoot.visible =
          !anchorRect || (anchorRect.bottom > -380 && anchorRect.top < vh + 380);

        macaronStack.rotation.y = -0.28 + macaronSpinAngle;
        macaronStack.rotation.z = -0.14 + Math.sin(t * 1.1) * 0.04;
        const squash = 1 + macaronBounceOffset * 0.18;
        macaronStack.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));

        const gap = macaronExpandMix * 0.12;
        topShell.position.y = 0.22 + gap;
        bottomShell.position.y = -0.22 - gap;

        haloRing.rotation.z = -0.35 + t * 0.28 + macaronSpinAngle * 0.25;
        haloRing.rotation.x = Math.PI * 0.36 + Math.sin(t * 0.8) * 0.08;

        satelliteGroup.rotation.y = -t * 0.22 - smoothMouseX * 0.25;
        roseOrb.position.y = 0.85 + Math.sin(t * 1.9 + 0.5) * 0.16;
        miniRing.position.y = -0.58 + Math.cos(t * 1.6) * 0.15;
        miniRing.rotation.x += dt * 0.65;
        sprinkleA.rotation.z += dt * 0.5;
        sprinkleB.rotation.y -= dt * 0.55;

        const shadowScale = 1 - (macaronBounceOffset + Math.sin(t * 1.45) * 0.14) * 0.2;
        contactShadow.scale.set(shadowScale, shadowScale, 1);

        // 3. 3-Stage Choreography for the 7 Cocoa + Pistachio 3D Letters
        const n = letterNodes.length;
        const heroLetterScale = Math.min(vw / (n * 1.18), vh * 0.22, 138);
        const heroSpacing = heroLetterScale * 1.12;

        const collectorBinEl =
          scrollProgress > 0.72 ? document.getElementById('collector-bin') : null;
        const pedestalEl =
          scrollProgress > 0.72 ? document.getElementById('stack-pedestal-platform') : null;
        const collectorRect = collectorBinEl?.getBoundingClientRect() ?? null;
        const pedestalRect = pedestalEl?.getBoundingClientRect() ?? null;
        const inFooterMode =
          scrollProgress > 0.72 &&
          collectorRect !== null &&
          collectorRect.height > 40 &&
          collectorRect.top < vh * 0.86;

        const footerScale = inFooterMode
          ? Math.max(38, Math.min(collectorRect.width * 0.145, collectorRect.height * 0.23, 62))
          : heroLetterScale * 0.6;

        const platformCenterX = pedestalRect
          ? pedestalRect.left + pedestalRect.width * 0.5 - vw * 0.5
          : collectorRect
            ? collectorRect.left + collectorRect.width * 0.5 - vw * 0.5
            : 0;
        const platformTopWorldY = pedestalRect
          ? vh * 0.5 - pedestalRect.top
          : collectorRect
            ? vh * 0.5 - (collectorRect.bottom - 48)
            : -vh * 0.5 + 80;

        let landedCount = 0;

        for (let i = 0; i < n; i++) {
          const node = letterNodes[i];
          const isHovered = hoveredKind === 'letter' && hoveredLetterIndex === i;
          node.hoverMix = THREE.MathUtils.damp(node.hoverMix, isHovered ? 1 : 0, 10, dt);
          node.pushCooldown = Math.max(0, node.pushCooldown - dt);

          const releaseThreshold = 0.032 + i * 0.011;

          if (inFooterMode && collectorRect) {
            // STAGE 3: Burst Upward from Below Screen & Stack onto Left Biscuit Pedestal!
            node.wasFalling = false;
            node.group.visible = true;
            const pose = node.stackPose;
            const slotTargetX = platformCenterX + pose.xUnits * footerScale;
            const slotFloorY = platformTopWorldY + pose.yUnits * footerScale;

            if (!node.footerInitialized) {
              node.footerInitialized = true;
              node.footerClearedSlot = false;
              node.footerTargetRx = pose.rx;
              node.footerTargetRy = pose.ry;
              node.footerTargetRz = pose.rz;
              node.x = slotTargetX + (i - (n - 1) * 0.5) * 18;
              node.y = -vh * 0.5 - 110 - i * 32;
              node.z = pose.zOffset;
              node.scale = footerScale;
              const peakAboveSlot = 95 + pose.tier * 46 + (i % 2) * 24;
              const riseDist = Math.max(240, slotFloorY + peakAboveSlot - node.y);
              node.vy = Math.sqrt(2 * 2250 * riseDist);
              node.vx = (slotTargetX - node.x) * 2.1;
              node.vrx = (Math.random() - 0.5) * 4.2;
              node.vry = (Math.random() - 0.5) * 4.8;
              node.vrz = (Math.random() - 0.5) * 4.0;
            }

            if (node.y >= slotFloorY + 18) {
              node.footerClearedSlot = true;
            }

            // Gravity + horizontal spring onto the stacked tier slot
            node.vy -= 2250 * dt;
            node.vx += ((slotTargetX - node.x) * 24 - node.vx * 5.6) * dt;

            // Mouse-sweep nudge pops stacked letters joyfully before they settle back!
            const dxMouse = node.x - pointerWorldX;
            const dyMouse = node.y - pointerWorldY;
            const distMouse = Math.hypot(dxMouse, dyMouse);
            const pushRadius = footerScale * 0.85;
            const cursorSpeed = Math.hypot(pointerVelX, pointerVelY);

            if (
              node.footerClearedSlot &&
              distMouse < pushRadius &&
              node.pushCooldown <= 0 &&
              cursorSpeed > 60
            ) {
              node.pushCooldown = 0.14;
              const pushVx = THREE.MathUtils.clamp(pointerVelX * 0.42, -520, 520);
              const pushVy = THREE.MathUtils.clamp(160 + cursorSpeed * 0.18, 160, 440);
              node.vx += pushVx;
              node.vy = Math.max(node.vy, pushVy);
              node.vrz += THREE.MathUtils.clamp(-pushVx * 0.008, -4.5, 4.5);
              node.vry += (Math.random() - 0.5) * 3.8;
            }

            node.x += node.vx * dt;
            node.y += node.vy * dt;
            node.z = THREE.MathUtils.damp(node.z, pose.zOffset, 6.5, dt);
            node.scale = THREE.MathUtils.damp(node.scale, footerScale, 8.0, dt);

            const leftBound = collectorRect.left - vw * 0.5 + footerScale * 0.55;
            const rightBound = collectorRect.right - vw * 0.5 - footerScale * 0.55;
            if (node.x < leftBound) {
              node.x = leftBound;
              node.vx = Math.abs(node.vx) * 0.55;
            } else if (node.x > rightBound) {
              node.x = rightBound;
              node.vx = -Math.abs(node.vx) * 0.55;
            }

            if (node.footerClearedSlot && node.vy <= 0 && node.y <= slotFloorY) {
              node.y = slotFloorY;
              if (node.vy < -95) {
                node.vy = -node.vy * 0.34;
                node.vrz += (Math.random() - 0.5) * 1.6;
              } else {
                node.vy = 0;
              }
              landedCount++;
            }

            if (!node.footerClearedSlot || node.y > slotFloorY + 14) {
              node.rx += node.vrx * dt;
              node.ry += node.vry * dt;
              node.rz += node.vrz * dt;
              node.vrx *= 0.985;
              node.vry *= 0.985;
              node.vrz *= 0.985;
            } else {
              node.rx += shortestAngleDiff(node.rx, node.footerTargetRx) * Math.min(1, dt * 8.5);
              node.ry += shortestAngleDiff(node.ry, node.footerTargetRy) * Math.min(1, dt * 8.5);
              node.rz +=
                (shortestAngleDiff(node.rz, node.footerTargetRz) * 7.8 + node.vrz) * dt;
              node.vrx *= 0.82;
              node.vry *= 0.82;
              node.vrz *= 0.84;
            }
          } else if (scrollProgress > releaseThreshold) {
            // STAGE 2: Leave Zone 1 -> Drop Straight Off Bottom of Screen (No Floating Across Zones 2-4)
            node.footerInitialized = false;
            node.footerClearedSlot = false;
            if (!node.wasFalling) {
              node.wasFalling = true;
              node.vx += (Math.random() - 0.5) * 140;
              node.vy = Math.min(node.vy, -140 - Math.random() * 140);
              node.vrx = (Math.random() - 0.5) * 4.0;
              node.vry = (Math.random() - 0.5) * 4.4;
              node.vrz = (Math.random() - 0.5) * 3.8;
            }

            const offBottomY = -vh * 0.5 - 280;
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
            // STAGE 1B: Clicked in Hero -> Genuine 3D Gravity Drop onto Hero Floor
            node.wasFalling = false;
            node.footerInitialized = false;
            const floorY = -vh * 0.5 + Math.max(58, heroLetterScale * 0.52);
            const leftBound = -vw * 0.5 + heroLetterScale * 0.55;
            const rightBound = vw * 0.5 - heroLetterScale * 0.55;

            node.vy -= 1580 * dt;
            node.x += node.vx * dt;
            node.y += node.vy * dt;
            node.z += node.vz * dt;

            node.vx *= 0.986;
            node.vz *= 0.94;
            node.z = THREE.MathUtils.damp(node.z, 120 + (i % 3) * 28, 3.0, dt);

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
            node.scale = THREE.MathUtils.damp(node.scale, heroLetterScale * 0.88, 6.5, dt);
          } else {
            // STAGE 1A: Hero Formation — Cleanly in front of Macaron
            node.group.visible = true;
            node.wasFalling = false;
            node.footerInitialized = false;
            node.footerClearedSlot = false;
            const restX = (i - (n - 1) * 0.5) * heroSpacing;
            const hoverLift = node.hoverMix * 24;
            const restY =
              macaronWorldY -
              Math.min(54, vh * 0.06) +
              node.restOffsetY +
              Math.sin(t * 1.55 + node.spinSeed) * 12 +
              hoverLift;
            const restZ = node.restZ + node.hoverMix * 55;

            node.x = THREE.MathUtils.damp(node.x, restX, 6.5, dt);
            node.y = THREE.MathUtils.damp(node.y, restY, 6.5, dt);
            node.z = THREE.MathUtils.damp(node.z, restZ, 6.5, dt);
            node.vx *= 0.8;
            node.vy *= 0.8;
            node.vz *= 0.8;
            node.scale = THREE.MathUtils.damp(
              node.scale,
              heroLetterScale * (1 + node.hoverMix * 0.08),
              7.5,
              dt
            );

            const targetRx = smoothMouseY * 0.22 + Math.cos(t * 1.2 + node.spinSeed) * 0.06;
            const targetRy =
              node.restRy + smoothMouseX * 0.32 + Math.sin(t * 1.1 + node.spinSeed) * 0.1;
            const targetRz = node.restRz + Math.sin(t * 1.35 + node.spinSeed) * 0.04;

            node.rx += shortestAngleDiff(node.rx, targetRx) * Math.min(1, dt * 6.5);
            node.ry += shortestAngleDiff(node.ry, targetRy) * Math.min(1, dt * 6.5);
            node.rz += shortestAngleDiff(node.rz, targetRz) * Math.min(1, dt * 6.5);
          }
        }

        // Sync transforms to Three.js scene
        for (let i = 0; i < n; i++) {
          const node = letterNodes[i];
          node.group.position.set(node.x, node.y, node.z);
          node.group.rotation.set(node.rx, node.ry, node.rz);
          node.group.scale.setScalar(node.scale);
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

      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      shadowTex.dispose();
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
