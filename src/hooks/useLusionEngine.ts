import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import {
  type DualDampedSilkState,
  ZONE2_PEEL_CONFIG,
  computeBioLineBeat,
  computeHeadlineBeat,
  computePillarBeat,
  computeZone2ScrollState,
  stepDualDampedSilk,
} from '../utils/zone2PeelChoreography';
import { computeVelvetRevealTransform } from '../utils/velvetReveal';
import { computeFooterEntranceChoreography } from '../utils/footerChoreography';
import {
  drawKineticReelFrame,
  getSharedReelTimeSec,
} from '../utils/kineticReelCanvas';

interface UseLusionEngineOptions {
  ribbonCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  silkCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  cursorRef: React.RefObject<HTMLDivElement | null>;
  onActiveZoneChange: (zoneId: string) => void;
}

export function useLusionEngine({
  ribbonCanvasRef,
  silkCanvasRef,
  cursorRef,
  onActiveZoneChange,
}: UseLusionEngineOptions) {
  const lenisRef = useRef<Lenis | null>(null);
  const zoneCbRef = useRef(onActiveZoneChange);

  useEffect(() => {
    zoneCbRef.current = onActiveZoneChange;
  }, [onActiveZoneChange]);

  const scrollTo = (targetId: string) => {
    const lenis = lenisRef.current;
    if (targetId === 'top') {
      if (lenis) {
        lenis.scrollTo(0);
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }
    const el = document.getElementById(targetId);
    if (!el) return;
    if (lenis) {
      lenis.scrollTo(el);
    } else {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const cleanupFns: Array<() => void> = [];

    // 1. Custom Lusion Cursor (GSAP quickTo)
    const cursorEl = cursorRef.current;
    if (
      cursorEl &&
      !prefersReducedMotion &&
      window.matchMedia('(pointer: fine)').matches
    ) {
      const xTo = gsap.quickTo(cursorEl, 'x', { duration: 0.22, ease: 'power3.out' });
      const yTo = gsap.quickTo(cursorEl, 'y', { duration: 0.22, ease: 'power3.out' });

      const handleMouseMove = (e: MouseEvent) => {
        xTo(e.clientX);
        yTo(e.clientY);
      };

      const cursorTagEl = cursorEl.querySelector<HTMLElement>('.cursor-tag');

      const handlePointerOver = (e: MouseEvent) => {
        const target = (e.target as HTMLElement | null)?.closest?.('[data-cursor-label]');
        if (target) {
          const label = target.getAttribute('data-cursor-label') || '';
          if (cursorTagEl) {
            cursorTagEl.textContent = label;
          }
          cursorEl.classList.add('cursor-active');
        } else {
          if (cursorTagEl) {
            cursorTagEl.textContent = '';
          }
          cursorEl.classList.remove('cursor-active');
        }
      };

      window.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseover', handlePointerOver);

      cleanupFns.push(() => {
        window.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseover', handlePointerOver);
      });
    }

    if (prefersReducedMotion) {
      return () => {
        cleanupFns.forEach((fn) => fn());
      };
    }

    gsap.registerPlugin(ScrollTrigger);

    // 2. Lenis Smooth Inertia + Scroll Progress
    let lenisProgress = 0;
    const lenis = new Lenis({
      duration: 1.05,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });
    lenisRef.current = lenis;
    lenis.on('scroll', (e: { progress?: number }) => {
      if (typeof e?.progress === 'number' && Number.isFinite(e.progress)) {
        lenisProgress = Math.min(1, Math.max(0, e.progress));
      } else {
        const maxScroll = Math.max(
          1,
          document.documentElement.scrollHeight - window.innerHeight
        );
        lenisProgress = Math.min(
          1,
          Math.max(0, (window.scrollY || window.pageYOffset || 0) / maxScroll)
        );
      }
      ScrollTrigger.update();
    });

    const handleScrollLock = (e: Event) => {
      const locked = Boolean((e as CustomEvent<{ locked?: boolean }>).detail?.locked);
      if (locked) {
        lenis.stop();
      } else {
        lenis.start();
      }
    };
    window.addEventListener('myuname:scroll-lock', handleScrollLock);

    const tickLenis = (time: number) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(tickLenis);
    gsap.ticker.lagSmoothing(0);

    cleanupFns.push(() => {
      window.removeEventListener('myuname:scroll-lock', handleScrollLock);
      gsap.ticker.remove(tickLenis);
      lenis.destroy();
      lenisRef.current = null;
    });

    // 3. Scroll-Driven 3D Twisted Ribbon Background Canvas (Warm Macaron Strawberry #FF9AA2 -> Honey Apricot #FFD8A8)
    const ribbonCanvas = ribbonCanvasRef.current;
    let ribbonActive = false;

    if (ribbonCanvas) {
      try {
        const isSoftwareGl = (() => {
          const probeCanvas = document.createElement('canvas');
          const gl = probeCanvas.getContext('webgl2');
          if (!gl) return true;
          const ext = gl.getExtension('WEBGL_debug_renderer_info');
          const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
          const gpu = String(gl.getParameter(param));
          gl.getExtension('WEBGL_lose_context')?.loseContext();
          return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
        })();

        const rRenderer = new THREE.WebGLRenderer({
          canvas: ribbonCanvas,
          antialias: !isSoftwareGl,
          alpha: true,
          powerPreference: 'high-performance',
        });
        rRenderer.outputColorSpace = THREE.SRGBColorSpace;
        rRenderer.toneMapping = THREE.ACESFilmicToneMapping;
        rRenderer.toneMappingExposure = 1.08;
        rRenderer.setPixelRatio(
          isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
        );
        rRenderer.setSize(window.innerWidth, window.innerHeight, false);
        rRenderer.setClearColor(0x000000, 0);

        const rScene = new THREE.Scene();
        const pmremGenerator = new THREE.PMREMGenerator(rRenderer);
        const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
        rScene.environment = envRT.texture;
        pmremGenerator.dispose();

        const rCamera = new THREE.PerspectiveCamera(
          42,
          window.innerWidth / (window.innerHeight || 1),
          0.1,
          120
        );
        const CAMERA_BASE_Z = 14.5;
        rCamera.position.set(0, 0, CAMERA_BASE_Z);

        // Warm Patisserie Studio Lighting for the Lusion-style Zone 2 Ribbon Loop
        const hemiFill = new THREE.HemisphereLight(0xfff5ee, 0xffb7b2, 1.12);
        rScene.add(hemiFill);
        const rKeyLight = new THREE.DirectionalLight(0xfffaf6, 1.75);
        rKeyLight.position.set(6, 10, 12);
        rScene.add(rKeyLight);
        const rRimLight = new THREE.DirectionalLight(0xffd5b8, 1.35);
        rRimLight.position.set(-8, -6, 8);
        rScene.add(rRimLight);

        // 1. Sleek Lusion-style 3D curve sweeping across Zone 2 reading stage & looping into Zone 3
        const ribbonCurve = new THREE.CatmullRomCurve3(
          [
            new THREE.Vector3(-5.6, 7.6, -1.6),
            new THREE.Vector3(-2.1, 4.2, -0.7),
            new THREE.Vector3(1.8, 1.5, -1.3),
            new THREE.Vector3(-2.4, -0.8, 0.5),
            new THREE.Vector3(-5.8, -2.5, -0.8),
            new THREE.Vector3(-2.2, -4.4, 0.6),
            new THREE.Vector3(2.2, -5.6, -1.1),
            new THREE.Vector3(-1.8, -8.8, -1.5),
          ],
          false,
          'catmullrom',
          0.5
        );

        // 2. Slim sculptural ribbon profile (300 segments)
        const RIBBON_SEGMENTS = 300;
        const RIBBON_WIDTH = 0.72;
        const RIBBON_TWISTS = 1.55;

        const createTwistedRibbonGeometry = (
          curve: THREE.CatmullRomCurve3,
          segments: number,
          width: number,
          twists: number,
          colorStartHex: string,
          colorEndHex: string
        ) => {
          const frames = curve.computeFrenetFrames(segments, false);
          const vertexCount = (segments + 1) * 2;
          const positions = new Float32Array(vertexCount * 3);
          const normals = new Float32Array(vertexCount * 3);
          const uvs = new Float32Array(vertexCount * 2);
          const colors = new Float32Array(vertexCount * 3);
          const indices = new Uint16Array(segments * 6);

          const cStart = new THREE.Color(colorStartHex);
          const cEnd = new THREE.Color(colorEndHex);
          const tempColor = new THREE.Color();
          const widthDir = new THREE.Vector3();
          const faceNormal = new THREE.Vector3();
          const pt = new THREE.Vector3();
          const leftPt = new THREE.Vector3();
          const rightPt = new THREE.Vector3();
          const halfW = width * 0.5;

          for (let i = 0; i <= segments; i++) {
            const t = i / segments;
            curve.getPointAt(t, pt);
            const N = frames.normals[i];
            const B = frames.binormals[i];

            const angle = t * Math.PI * 2 * twists;
            const cosA = Math.cos(angle);
            const sinA = Math.sin(angle);

            widthDir.set(0, 0, 0).addScaledVector(N, cosA).addScaledVector(B, sinA).normalize();
            faceNormal
              .set(0, 0, 0)
              .addScaledVector(N, -sinA)
              .addScaledVector(B, cosA)
              .normalize();

            leftPt.copy(pt).addScaledVector(widthDir, -halfW);
            rightPt.copy(pt).addScaledVector(widthDir, halfW);

            const vBase3 = i * 6;
            positions[vBase3] = leftPt.x;
            positions[vBase3 + 1] = leftPt.y;
            positions[vBase3 + 2] = leftPt.z;
            positions[vBase3 + 3] = rightPt.x;
            positions[vBase3 + 4] = rightPt.y;
            positions[vBase3 + 5] = rightPt.z;

            normals[vBase3] = faceNormal.x;
            normals[vBase3 + 1] = faceNormal.y;
            normals[vBase3 + 2] = faceNormal.z;
            normals[vBase3 + 3] = faceNormal.x;
            normals[vBase3 + 4] = faceNormal.y;
            normals[vBase3 + 5] = faceNormal.z;

            const uvBase = i * 4;
            uvs[uvBase] = 0;
            uvs[uvBase + 1] = t;
            uvs[uvBase + 2] = 1;
            uvs[uvBase + 3] = t;

            tempColor.copy(cStart).lerp(cEnd, t);
            colors[vBase3] = tempColor.r;
            colors[vBase3 + 1] = tempColor.g;
            colors[vBase3 + 2] = tempColor.b;
            colors[vBase3 + 3] = tempColor.r;
            colors[vBase3 + 4] = tempColor.g;
            colors[vBase3 + 5] = tempColor.b;

            if (i < segments) {
              const idxBase = i * 6;
              const vIdx = i * 2;
              indices[idxBase] = vIdx;
              indices[idxBase + 1] = vIdx + 1;
              indices[idxBase + 2] = vIdx + 2;
              indices[idxBase + 3] = vIdx + 1;
              indices[idxBase + 4] = vIdx + 3;
              indices[idxBase + 5] = vIdx + 2;
            }
          }

          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
          geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
          geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
          geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
          geo.setIndex(new THREE.BufferAttribute(indices, 1));
          geo.computeBoundingSphere();
          return geo;
        };

        const ribbonGeo = createTwistedRibbonGeometry(
          ribbonCurve,
          RIBBON_SEGMENTS,
          RIBBON_WIDTH,
          RIBBON_TWISTS,
          '#FF8A95',
          '#FFD2A6'
        );

        const ribbonMat = new THREE.MeshPhysicalMaterial({
          vertexColors: true,
          side: THREE.DoubleSide,
          clearcoat: 0.45,
          clearcoatRoughness: 0.22,
          roughness: 0.32,
          metalness: 0.04,
          envMapIntensity: 1.08,
          transparent: true,
          opacity: 0,
        });

        const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
        ribbonMesh.frustumCulled = false;
        rScene.add(ribbonMesh);

        const initialMaxScroll = Math.max(
          1,
          document.documentElement.scrollHeight - window.innerHeight
        );
        lenisProgress = Math.min(
          1,
          Math.max(0, (window.scrollY || window.pageYOffset || 0) / initialMaxScroll)
        );

        let ribbonSmoothHead = 0;
        let ribbonSmoothTail = 0;
        let ribbonSmoothAlpha = 0;
        let mouseTargetX = 0;
        let mouseTargetY = 0;
        let mouseSmoothX = 0;
        let mouseSmoothY = 0;
        let ribbonRaf = 0;
        let ribbonContextLost = false;
        let ribbonWasVisible = false;
        let lastRibbonTime = performance.now();
        const _cameraLookTarget = new THREE.Vector3();

        const handleRibbonPointerMove = (e: MouseEvent) => {
          const w = window.innerWidth || 1;
          const h = window.innerHeight || 1;
          mouseTargetX = (e.clientX / w - 0.5) * 2;
          mouseTargetY = (e.clientY / h - 0.5) * 2;
        };

        const handleRibbonResize = () => {
          rRenderer.setSize(window.innerWidth, window.innerHeight, false);
          rRenderer.setPixelRatio(
            isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
          );
          rCamera.aspect = window.innerWidth / (window.innerHeight || 1);
          rCamera.updateProjectionMatrix();
        };

        const handleRibbonContextLost = (e: Event) => {
          e.preventDefault();
          ribbonContextLost = true;
        };
        const handleRibbonContextRestored = () => {
          ribbonContextLost = false;
        };

        window.addEventListener('mousemove', handleRibbonPointerMove, { passive: true });
        window.addEventListener('resize', handleRibbonResize);
        ribbonCanvas.addEventListener('webglcontextlost', handleRibbonContextLost);
        ribbonCanvas.addEventListener('webglcontextrestored', handleRibbonContextRestored);

        const tick3DRibbon = (now: number) => {
          const dt = Math.min(0.05, Math.max(0.001, (now - lastRibbonTime) / 1000));
          lastRibbonTime = now;

          if (!ribbonContextLost) {
            mouseSmoothX = THREE.MathUtils.damp(mouseSmoothX, mouseTargetX, 4.5, dt);
            mouseSmoothY = THREE.MathUtils.damp(mouseSmoothY, mouseTargetY, 4.5, dt);

            const vh = window.innerHeight || 800;
            const zoneIntroEl = document.getElementById('zone-intro');
            const zr = zoneIntroEl?.getBoundingClientRect();

            // Dual-pointer scroll ribbon: head draws in across Zone 2, tail catches up & exits into Zone 3
            let targetHead = 0;
            let targetTail = 0;
            let targetAlpha = 0;
            let camY = 0;

            if (zr) {
              const totalTravel = Math.max(1, zr.height + vh * 0.72);
              const cycle = THREE.MathUtils.clamp((vh * 0.92 - zr.top) / totalTravel, 0, 1);

              targetHead = THREE.MathUtils.smoothstep(cycle, 0.02, 0.48);
              targetTail = THREE.MathUtils.smoothstep(cycle, 0.34, 0.94);

              const activeLen = Math.max(0, targetHead - targetTail);
              const fadeIn = THREE.MathUtils.smoothstep(cycle, 0.0, 0.08);
              const fadeOut = 1 - THREE.MathUtils.smoothstep(cycle, 0.72, 0.88);
              targetAlpha = activeLen > 0.005 ? fadeIn * fadeOut * 0.82 : 0;

              // Gently pan down along the curve as user transitions from Zone 2 reading into Zone 3 reel
              camY = THREE.MathUtils.lerp(1.4, -3.2, cycle);
            }

            ribbonSmoothHead = THREE.MathUtils.damp(ribbonSmoothHead, targetHead, 13.5, dt);
            ribbonSmoothTail = THREE.MathUtils.damp(ribbonSmoothTail, targetTail, 13.5, dt);
            ribbonSmoothAlpha = THREE.MathUtils.damp(ribbonSmoothAlpha, targetAlpha, 14.0, dt);

            const startSeg = Math.floor(ribbonSmoothTail * RIBBON_SEGMENTS);
            const endSeg = Math.ceil(ribbonSmoothHead * RIBBON_SEGMENTS);
            const segCount = Math.max(0, endSeg - startSeg);

            if (ribbonSmoothAlpha < 0.01 || segCount <= 1) {
              ribbonMesh.visible = false;
              if (ribbonWasVisible) {
                ribbonWasVisible = false;
                rRenderer.clear();
              }
            } else {
              ribbonMesh.visible = true;
              ribbonWasVisible = true;
              ribbonMat.opacity = ribbonSmoothAlpha;

              rCamera.position.set(
                mouseSmoothX * 0.55,
                camY - mouseSmoothY * 0.35,
                CAMERA_BASE_Z
              );
              _cameraLookTarget.set(
                -0.4 + mouseSmoothX * 0.18,
                camY - 0.35 - mouseSmoothY * 0.12,
                0
              );
              rCamera.lookAt(_cameraLookTarget);

              ribbonGeo.setDrawRange(startSeg * 6, segCount * 6);
              rRenderer.render(rScene, rCamera);
            }
          }
          ribbonRaf = requestAnimationFrame(tick3DRibbon);
        };

        document.body.classList.add('ribbon-webgl-active');
        ribbonActive = true;
        ribbonRaf = requestAnimationFrame(tick3DRibbon);

        cleanupFns.push(() => {
          cancelAnimationFrame(ribbonRaf);
          document.body.classList.remove('ribbon-webgl-active');
          window.removeEventListener('mousemove', handleRibbonPointerMove);
          window.removeEventListener('resize', handleRibbonResize);
          ribbonCanvas.removeEventListener('webglcontextlost', handleRibbonContextLost);
          ribbonCanvas.removeEventListener('webglcontextrestored', handleRibbonContextRestored);
          ribbonGeo.dispose();
          ribbonMat.dispose();
          envRT.dispose();
          rRenderer.dispose();
        });
      } catch {
        ribbonActive = false;
      }
    }

    // 4. SVG Ribbon Fallback + Scroll Choreography (Zone 01-03)
    const gsapCtx = gsap.context(() => {
      if (!ribbonActive) {
        document.querySelectorAll<SVGGeometryElement>('.scroll-draw-path').forEach((path, idx) => {
          const len = path.getTotalLength ? path.getTotalLength() : 3800;
          gsap.set(path, { strokeDasharray: len, strokeDashoffset: len * 0.6 });
          gsap.to(path, {
            strokeDashoffset: 0,
            ease: 'none',
            scrollTrigger: {
              trigger: '#top',
              start: 'top top',
              end: 'bottom bottom',
              scrub: 1.35 + (idx % 3) * 0.2,
            },
          });
        });
      }

      // Zone 02: Per-character elastic rise & velocity skew
      document.querySelectorAll('[data-split-chars]').forEach((word) => {
        const chars = word.querySelectorAll('.split-char');
        gsap.fromTo(
          chars,
          { y: 14, rotateZ: 4, scaleY: 1.1 },
          {
            y: 0,
            rotateZ: 0,
            scaleY: 1,
            stagger: 0.04,
            ease: 'expo.out',
            scrollTrigger: {
              trigger: word,
              start: 'top 95%',
              end: 'top 45%',
              scrub: 0.8,
            },
          }
        );
      });

      const skewProxy = { skew: 0 };
      const skewSetter = gsap.quickSetter('.velocity-skew', 'skewX', 'deg');
      ScrollTrigger.create({
        onUpdate: (self) => {
          const targetSkew = Math.max(-8, Math.min(8, self.getVelocity() / -260));
          if (Math.abs(targetSkew) > Math.abs(skewProxy.skew)) {
            skewProxy.skew = targetSkew;
            gsap.to(skewProxy, {
              skew: 0,
              duration: 0.7,
              ease: 'power3.out',
              overwrite: true,
              onUpdate: () => skewSetter(skewProxy.skew),
            });
          }
        },
      });

      // Zone 03 (Slow Scroll): Damped Alternating Staggered Fill-In Reveal
      const altX = window.innerWidth < 768 ? 16 : 48;
      document.querySelectorAll('.lusion-card[data-lusion-motion="a"]').forEach((card) => {
        gsap.fromTo(
          card,
          { x: -altX, y: 24, rotateY: 8, rotateZ: -1, scale: 0.94 },
          {
            x: 0,
            y: 0,
            rotateY: 0,
            rotateZ: 0,
            scale: 1,
            ease: 'power2.out',
            scrollTrigger: {
              trigger: card,
              start: 'top 94%',
              end: 'center 60%',
              scrub: 1.45,
            },
          }
        );
        const img = card.querySelector('.lusion-inner-img');
        if (img) {
          gsap.fromTo(
            img,
            { scale: 1.16, x: -12 },
            {
              scale: 1,
              x: 0,
              ease: 'none',
              scrollTrigger: {
                trigger: card,
                start: 'top 95%',
                end: 'bottom top',
                scrub: 1.45,
              },
            }
          );
        }
      });

      document.querySelectorAll('.lusion-card[data-lusion-motion="b"]').forEach((card) => {
        gsap.fromTo(
          card,
          { x: altX, y: 44, rotateY: -8, rotateZ: 1, scale: 0.92 },
          {
            x: 0,
            y: 0,
            rotateY: 0,
            rotateZ: 0,
            scale: 1,
            ease: 'power2.out',
            scrollTrigger: {
              trigger: card,
              start: 'top 94%',
              end: 'center 60%',
              scrub: 1.45,
            },
          }
        );
        const img = card.querySelector('.lusion-inner-img');
        if (img) {
          gsap.fromTo(
            img,
            { scale: 1.22, y: 18 },
            {
              scale: 1,
              y: 0,
              ease: 'none',
              scrollTrigger: {
                trigger: card,
                start: 'top 95%',
                end: 'bottom top',
                scrub: 1,
              },
            }
          );
        }
      });

      // Zone 04 Diagonal Headline Scrub Reveal
      const galleryDiagTitle = document.getElementById('gallery-diag-title');
      if (galleryDiagTitle) {
        gsap.fromTo(
          galleryDiagTitle,
          {
            x: -44,
            y: 26,
            skewX: 11,
            opacity: 0.1,
            clipPath: 'polygon(0% 0%, 0% 0%, 0% 100%, 0% 100%)',
          },
          {
            x: 0,
            y: 0,
            skewX: 0,
            opacity: 1,
            clipPath: 'polygon(0% 0%, 110% 0%, 100% 100%, 0% 100%)',
            ease: 'power2.out',
            scrollTrigger: {
              trigger: galleryDiagTitle,
              start: 'top 92%',
              end: 'top 56%',
              scrub: 0.75,
            },
          }
        );
      }

      // Zone Navigation Highlight across all upper acts
      ['zone-hero', 'zone-intro', 'zone-reel', 'zone-tape', 'zone-odyssey'].forEach((zid) => {
        const sec = document.getElementById(zid);
        if (!sec) return;
        ScrollTrigger.create({
          trigger: sec,
          start: 'top center',
          end: 'bottom center',
          onToggle: (self) => {
            if (self.isActive) {
              zoneCbRef.current(zid);
            }
          },
        });
      });
    });

    // 5. Zone 02 Typography Beats + Lightweight 32x32 WebGL VideoTexture Silk Cloth Peel (NO Water Ripple, Zero Idle Cost)
    const zoneIntro = document.getElementById('zone-intro');
    const introKickerRow = document.getElementById('intro-kicker-row');
    const introDiagLines = Array.from(document.querySelectorAll<HTMLElement>('.intro-diag-line'));
    const introBioLines = Array.from(document.querySelectorAll<HTMLElement>('.intro-bio-line'));
    const introPillarItems = Array.from(document.querySelectorAll<HTMLElement>('.intro-pillar-item'));

    const zoneReel = document.getElementById('zone-reel');
    const reelStickyStage = document.getElementById('reel-sticky-stage');
    const reelTargetFrame = document.getElementById('reel-target-frame');
    const reelLiveCanvas = document.getElementById('reel-live-canvas') as HTMLCanvasElement | null;
    const reelStageOverlay = document.getElementById('reel-stage-overlay');
    const silkSlot = document.getElementById('silk-peel-slot');
    const silkMedia = document.getElementById('silk-peel-media');
    const silkSourceCanvas = document.getElementById('silk-source-canvas') as HTMLCanvasElement | null;
    const silkCanvas = silkCanvasRef.current;

    // Initialize ultra-lightweight 32x32 Silk Cloth Peel WebGL Renderer (no water ripple, sleeps when idle)
    interface SilkWebGLHandle {
      render: (
        silk: DualDampedSilkState,
        startRect: DOMRect,
        targetRect: { left: number; top: number; width: number; height: number }
      ) => void;
      sleep: () => void;
      dispose: () => void;
    }

    let silkHandle: SilkWebGLHandle | null = null;
    if (silkCanvas && silkSourceCanvas) {
      try {
        const sRenderer = new THREE.WebGLRenderer({
          canvas: silkCanvas,
          antialias: true,
          alpha: true,
          powerPreference: 'high-performance',
        });
        sRenderer.outputColorSpace = THREE.SRGBColorSpace;
        sRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        sRenderer.setSize(window.innerWidth, window.innerHeight, false);
        sRenderer.setClearColor(0x000000, 0);

        const sScene = new THREE.Scene();
        const SILK_FOV = 38;
        const sCamera = new THREE.PerspectiveCamera(
          SILK_FOV,
          window.innerWidth / (window.innerHeight || 1),
          1,
          4000
        );

        const updateSilkCamera = () => {
          const vw = silkCanvas.clientWidth || document.documentElement.clientWidth || window.innerWidth || 1440;
          const vh = silkCanvas.clientHeight || window.innerHeight || 900;
          sRenderer.setSize(vw, vh, false);
          sCamera.aspect = vw / vh;
          const fovRad = (SILK_FOV * Math.PI) / 180;
          sCamera.position.set(0, 0, vh / (2 * Math.tan(fovRad * 0.5)));
          sCamera.updateProjectionMatrix();
        };
        updateSilkCamera();
        window.addEventListener('resize', updateSilkCamera);

        const canvasTex = new THREE.CanvasTexture(silkSourceCanvas);
        canvasTex.minFilter = THREE.LinearFilter;
        canvasTex.magFilter = THREE.LinearFilter;
        canvasTex.generateMipmaps = false;
        canvasTex.colorSpace = THREE.NoColorSpace;

        const targetCanvasTex = reelLiveCanvas
          ? new THREE.CanvasTexture(reelLiveCanvas)
          : canvasTex;
        if (targetCanvasTex !== canvasTex) {
          targetCanvasTex.minFilter = THREE.LinearFilter;
          targetCanvasTex.magFilter = THREE.LinearFilter;
          targetCanvasTex.generateMipmaps = false;
          targetCanvasTex.colorSpace = THREE.NoColorSpace;
        }

        const silkUniforms = {
          uTexture: { value: canvasTex },
          uTargetTexture: { value: targetCanvasTex },
          uSourceSize: { value: new THREE.Vector2(silkSourceCanvas.width || 1120, silkSourceCanvas.height || 630) },
          uTargetTexSize: {
            value: new THREE.Vector2(
              reelLiveCanvas?.width || 1280,
              reelLiveCanvas?.height || 720
            ),
          },
          uTargetMix: { value: 0.0 },
          uHeadP: { value: 0 },
          uTailP: { value: 0 },
          uStretch: { value: 0 },
          uMaxDelay: { value: ZONE2_PEEL_CONFIG.maxDelay },
          uStartCenter: { value: new THREE.Vector2(0, 0) },
          uStartSize: { value: new THREE.Vector2(640, 360) },
          uTargetCenter: { value: new THREE.Vector2(0, 0) },
          uTargetSize: { value: new THREE.Vector2(1354, 762) },
          uCurrentSize: { value: new THREE.Vector2(640, 360) },
          uRadius: { value: 24.0 },
        };

        const silkGeo = new THREE.PlaneGeometry(1, 1, 64, 40);
        const silkMat = new THREE.ShaderMaterial({
          uniforms: silkUniforms,
          transparent: true,
          side: THREE.DoubleSide,
          vertexShader: /* glsl */ `
            uniform float uHeadP;
            uniform float uTailP;
            uniform float uStretch;
            uniform float uMaxDelay;
            uniform vec2 uStartCenter;
            uniform vec2 uStartSize;
            uniform vec2 uTargetCenter;
            uniform vec2 uTargetSize;

            varying vec2 vUv;
            varying vec3 vNormal;
            varying float vFoldEnv;

            float whipEase(float c) {
              float inv = 1.0 - c;
              float fastOut = 1.0 - inv * inv * inv;
              float smoothS = c < 0.5
                ? 2.0 * c * c
                : 1.0 - pow(-2.0 * c + 2.0, 2.0) * 0.5;
              return mix(smoothS, fastOut, 0.42);
            }

            vec3 evalLiquidSilk(vec2 qUv, out float outEnv) {
              // Option A: Lusion Liquid Silk Wave (1.5 traveling broad diagonal folds + S-curve borders)
              float delayNorm = (1.0 - qUv.x) * 0.72 + (1.0 - qUv.y) * 0.28;
              float drivenP = mix(uHeadP, uTailP, delayNorm);
              float rawLocal = clamp(drivenP * (1.0 + uMaxDelay) - delayNorm * uMaxDelay, 0.0, 1.0);
              float localP = whipEase(rawLocal);

              float midP = 0.5 * (uHeadP + uTailP);
              // Spec-compliant GLSL smoothstep (edge0 < edge1) guarantees exact 0.0000 distortion/sheen well before DOM handoff
              float endFlat = smoothstep(0.0, 0.035, midP) * (1.0 - smoothstep(0.92, 0.982, midP));
              float arch = sin(localP * 3.14159265) * endFlat;
              float globalEnv = sin(midP * 3.14159265) * endFlat;
              float silkEnv = arch * (0.42 + 0.58 * globalEnv);
              float stretchBoost = 1.0 + clamp(uStretch, 0.0, 1.0) * 0.55;

              float waveCoord = qUv.x * 0.76 - qUv.y * 0.48;
              float wavePhase = waveCoord * 2.75 * 3.14159265 - midP * 4.8;
              float broadFold = sin(wavePhase);
              float secondaryDrape = sin(wavePhase * 0.5 + 1.15) * 0.35;

              float billow = sin(qUv.x * 3.14159265) * sin(qUv.y * 3.14159265);
              float zOffset = silkEnv * (
                (38.0 + billow * 34.0) * stretchBoost +
                (broadFold + secondaryDrape) * 34.0 * stretchBoost +
                (qUv.x * 0.68 + qUv.y * 0.32 - 0.5) * 32.0
              );

              float edgeWeight = 0.55 + 0.45 * (1.0 - billow);
              float edgeOffsetY = sin((qUv.x * 1.35 - midP * 1.4) * 3.14159265) * silkEnv * 22.0 * stretchBoost * edgeWeight;
              float edgeOffsetX = sin((qUv.y * 1.25 - midP * 1.2) * 3.14159265) * silkEnv * 14.0 * stretchBoost * edgeWeight;

              vec2 startPos = uStartCenter + (qUv - 0.5) * uStartSize;
              vec2 targetPos = uTargetCenter + (qUv - 0.5) * uTargetSize;
              vec2 baseXY = mix(startPos, targetPos, localP);

              outEnv = silkEnv;
              return vec3(baseXY.x + edgeOffsetX, baseXY.y + edgeOffsetY, zOffset);
            }

            void main() {
              vUv = uv;
              float env = 0.0;
              vec3 pos = evalLiquidSilk(uv, env);

              // Exact 3D silk surface normal via finite-difference tangent cross product
              float eps = 0.014;
              float dummy = 0.0;
              vec3 posU1 = evalLiquidSilk(vec2(min(1.0, uv.x + eps), uv.y), dummy);
              vec3 posU0 = evalLiquidSilk(vec2(max(0.0, uv.x - eps), uv.y), dummy);
              vec3 posV1 = evalLiquidSilk(vec2(uv.x, min(1.0, uv.y + eps)), dummy);
              vec3 posV0 = evalLiquidSilk(vec2(uv.x, max(0.0, uv.y - eps)), dummy);

              vec3 n3 = normalize(cross(posU1 - posU0, posV1 - posV0));
              if (n3.z < 0.0) n3 = -n3;

              vNormal = n3;
              vFoldEnv = env;

              gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
            }
          `,
          fragmentShader: /* glsl */ `
            uniform sampler2D uTexture;
            uniform sampler2D uTargetTexture;
            uniform vec2 uSourceSize;
            uniform vec2 uTargetTexSize;
            uniform float uTargetMix;
            uniform vec2 uCurrentSize;
            uniform float uRadius;

            varying vec2 vUv;
            varying vec3 vNormal;
            varying float vFoldEnv;

            float roundedBoxSDF(vec2 p, vec2 halfSize, float radius) {
              vec2 q = abs(p) - halfSize + vec2(radius);
              return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
            }

            vec2 coverUvFor(vec2 uv, vec2 texSize, vec2 boxSize) {
              float texAspect = texSize.x / max(texSize.y, 1.0);
              float boxAspect = boxSize.x / max(boxSize.y, 1.0);
              if (abs(texAspect - boxAspect) < 0.01) return uv;
              if (boxAspect < texAspect) {
                float sx = boxAspect / texAspect;
                return vec2((uv.x - 0.5) * sx + 0.5, uv.y);
              } else {
                float sy = texAspect / boxAspect;
                return vec2(uv.x, (uv.y - 0.5) * sy + 0.5);
              }
            }

            void main() {
              vec2 localPx = (vUv - 0.5) * uCurrentSize;
              float dist = roundedBoxSDF(localPx, uCurrentSize * 0.5, uRadius);
              float alpha = 1.0 - smoothstep(-1.0, 1.0, dist);
              if (alpha <= 0.002) discard;

              vec4 srcColor = texture2D(uTexture, coverUvFor(vUv, uSourceSize, uCurrentSize));
              vec4 texColor = srcColor;
              if (uTargetMix > 0.001) {
                vec4 dstColor = texture2D(uTargetTexture, coverUvFor(vUv, uTargetTexSize, uCurrentSize));
                texColor = mix(srcColor, dstColor, uTargetMix);
              }

              // True 3D normal satin cloth lighting (zero specular/shade at rest & dock)
              vec3 N = normalize(vNormal);
              vec3 V = vec3(0.0, 0.0, 1.0);
              vec3 L1 = normalize(vec3(0.46, 0.62, 0.64));
              vec3 L2 = normalize(vec3(-0.55, -0.35, 0.76));
              vec3 H1 = normalize(L1 + V);
              vec3 H2 = normalize(L2 + V);

              float normalRelief = (max(dot(N, L1), 0.0) - L1.z) * 1.5;
              float flatSpec1 = pow(max(H1.z, 0.0), 14.0);
              float spec1 = max(0.0, pow(max(dot(N, H1), 0.0), 14.0) - flatSpec1 * 0.85);
              float flatSpec2 = pow(max(H2.z, 0.0), 10.0);
              float spec2 = max(0.0, pow(max(dot(N, H2), 0.0), 10.0) - flatSpec2 * 0.85);
              float rim = pow(1.0 - max(N.z, 0.0), 1.45);

              float shade = 1.0 + normalRelief * 0.30 * vFoldEnv;
              vec3 satinSheen = (
                vec3(1.0, 0.96, 0.92) * spec1 * 0.32 +
                vec3(0.99, 0.89, 0.94) * (spec2 * 0.16 + rim * 0.22)
              ) * vFoldEnv;

              vec3 finalRgb = clamp(texColor.rgb * shade + satinSheen, 0.0, 1.0);
              gl_FragColor = vec4(finalRgb, alpha);
            }
          `,
        });

        const silkMesh = new THREE.Mesh(silkGeo, silkMat);
        silkMesh.frustumCulled = false;
        sScene.add(silkMesh);

        // Pre-compile GLSL shader & upload initial CanvasTexture on mount to eliminate first-scroll GPU compile hitch
        canvasTex.needsUpdate = true;
        if (targetCanvasTex !== canvasTex) {
          targetCanvasTex.needsUpdate = true;
        }
        sRenderer.compile(sScene, sCamera);
        sRenderer.render(sScene, sCamera);
        sRenderer.clear();

        let silkVisible = false;
        let lastUploadedRev = '';
        let lastUploadedTargetRev = '';
        silkHandle = {
          render: (silk, startRect, targetRect) => {
            const vw = silkCanvas.clientWidth || document.documentElement.clientWidth || window.innerWidth || 1440;
            const vh = silkCanvas.clientHeight || window.innerHeight || 900;
            const midP = 0.5 * (silk.headP + silk.tailP);

            const startCx = startRect.left + startRect.width * 0.5 - vw * 0.5;
            const startCy = vh * 0.5 - (startRect.top + startRect.height * 0.5);
            const targetCx = targetRect.left + targetRect.width * 0.5 - vw * 0.5;
            const targetCy = vh * 0.5 - (targetRect.top + targetRect.height * 0.5);

            const isPortraitTarget =
              targetCanvasTex !== canvasTex && targetRect.height > targetRect.width * 1.05;
            const targetMix = isPortraitTarget
              ? THREE.MathUtils.smoothstep(midP, 0.28, 0.78)
              : 0.0;

            silkUniforms.uTargetMix.value = targetMix;
            silkUniforms.uSourceSize.value.set(
              silkSourceCanvas.width || 1120,
              silkSourceCanvas.height || 630
            );
            if (reelLiveCanvas) {
              silkUniforms.uTargetTexSize.value.set(
                reelLiveCanvas.width || 1280,
                reelLiveCanvas.height || 720
              );
            }

            silkUniforms.uHeadP.value = silk.headP;
            silkUniforms.uTailP.value = silk.tailP;
            silkUniforms.uStretch.value = silk.stretch;
            silkUniforms.uStartCenter.value.set(startCx, startCy);
            silkUniforms.uStartSize.value.set(
              Math.max(1, startRect.width),
              Math.max(1, startRect.height)
            );
            silkUniforms.uTargetCenter.value.set(targetCx, targetCy);
            silkUniforms.uTargetSize.value.set(
              Math.max(1, targetRect.width),
              Math.max(1, targetRect.height)
            );
            silkUniforms.uCurrentSize.value.set(
              THREE.MathUtils.lerp(startRect.width, targetRect.width, midP),
              THREE.MathUtils.lerp(startRect.height, targetRect.height, midP)
            );
            const radiusMix = THREE.MathUtils.smoothstep(midP, 0.03, 0.95);
            silkUniforms.uRadius.value = THREE.MathUtils.lerp(24.0, 14.0, radiusMix);

            if (!silkVisible) {
              silkVisible = true;
              silkCanvas.style.visibility = 'visible';
            }
            const currentRev = silkSourceCanvas.dataset.frameRev ?? '';
            if (!currentRev || currentRev !== lastUploadedRev) {
              lastUploadedRev = currentRev;
              canvasTex.needsUpdate = true;
            }
            if (isPortraitTarget && reelLiveCanvas && targetCanvasTex !== canvasTex) {
              const targetRev = `${reelLiveCanvas.width}x${reelLiveCanvas.height}:${reelLiveCanvas.dataset.frameRev ?? ''}`;
              if (targetRev !== lastUploadedTargetRev) {
                lastUploadedTargetRev = targetRev;
                targetCanvasTex.needsUpdate = true;
              }
            }
            sRenderer.render(sScene, sCamera);
          },
          sleep: () => {
            if (silkVisible) {
              silkVisible = false;
              silkCanvas.style.visibility = 'hidden';
              sRenderer.clear();
            }
          },
          dispose: () => {
            window.removeEventListener('resize', updateSilkCamera);
            silkGeo.dispose();
            silkMat.dispose();
            canvasTex.dispose();
            if (targetCanvasTex !== canvasTex) {
              targetCanvasTex.dispose();
            }
            sRenderer.dispose();
          },
        };

        cleanupFns.push(() => {
          silkHandle?.dispose();
          silkHandle = null;
        });
      } catch {
        silkHandle = null;
      }
    }

    let silkDualState: DualDampedSilkState = {
      headP: 0,
      tailP: 0,
      stretch: 0,
      signedStretch: 0,
    };

    const applyZone2Typography = (enterProg: number, pinProg: number) => {
      if (!zoneIntro) return;

      if (introKickerRow) {
        const kIn = THREE.MathUtils.smoothstep(enterProg, 0.12, 0.62);
        const kOut = THREE.MathUtils.smoothstep(pinProg, 0.46, 0.72);
        introKickerRow.style.opacity = (kIn * (1 - kOut)).toFixed(3);
      }

      // 1. Display Headlines: Diagonal Clip + Skew Reveal -> Diagonal Wipe-Out Exit
      introDiagLines.forEach((el, idx) => {
        const { inT, outT, opacity: op } = computeHeadlineBeat(enterProg, pinProg, idx);

        const tx = -32 * (1 - inT) + 26 * outT;
        const ty = 22 * (1 - inT) - 24 * outT;
        const sk = 9 * (1 - inT) - 6 * outT;

        const leftEdge = outT * 112;
        const bottomLeft = Math.max(0, outT * 116 - 8);
        const rightEdge = inT * 115;
        const bottomRight = Math.max(0, inT * 108 - 6);

        el.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) skewX(${sk.toFixed(2)}deg)`;
        el.style.opacity = op.toFixed(3);
        el.style.clipPath =
          inT >= 0.995 && outT <= 0.005
            ? 'none'
            : `polygon(${leftEdge.toFixed(1)}% -25%, ${rightEdge.toFixed(1)}% -25%, ${bottomRight.toFixed(1)}% 130%, ${bottomLeft.toFixed(1)}% 130%)`;
      });

      // 2. Bio Lines: Prompt Line-by-Line Masked Reveal -> Clean Upward Slide-Out Exit
      introBioLines.forEach((el, idx) => {
        const { inT, outT, opacity: op } = computeBioLineBeat(enterProg, pinProg, idx);

        const yPct = (1 - inT) * 108 - outT * 114;
        el.style.transform = `translate3d(0, ${yPct.toFixed(1)}%, 0)`;
        el.style.opacity = op.toFixed(3);
      });

      // 3. Secondary items if present
      introPillarItems.forEach((el, idx) => {
        const { inT, outT, opacity: op } = computePillarBeat(enterProg, pinProg, idx);

        const yPx = (1 - inT) * 34 - outT * 32;
        el.style.transform = `translate3d(0, ${yPx.toFixed(1)}px, 0)`;
        el.style.opacity = op.toFixed(3);
      });
    };

    const silkSourceCtx = silkSourceCanvas?.getContext('2d', { alpha: false }) ?? null;
    const reelLiveCtx = reelLiveCanvas?.getContext('2d', { alpha: false }) ?? null;
    const handoffState = {
      webglLiveFrames: 0,
      dockedDomFrames: 0,
      restDomFrames: 0,
      wasSettled: false,
      wasTakingOver: false,
      prewarmedDock: false,
    };

    const applySilkChoreography = (silk: DualDampedSilkState, dockedAlpha: number) => {
      if (!silkSlot || !silkMedia || !reelTargetFrame || !reelStickyStage) return;

      const stageRect = reelStickyStage.getBoundingClientRect();
      const vw = silkCanvas?.clientWidth || document.documentElement.clientWidth || window.innerWidth || 1440;
      const vh = silkCanvas?.clientHeight || window.innerHeight || 900;
      const targetW = reelTargetFrame.offsetWidth || Math.min(vw * 0.94, 1520);
      const targetH = reelTargetFrame.offsetHeight || targetW * (9 / 16);
      // Lock target center to viewport center while approaching (stageRect.top >= 0) so silk peels UP-RIGHT into Zone 3
      const lockedTop =
        stageRect.top >= 0
          ? (vh - targetH) * 0.5
          : stageRect.top + (stageRect.height - targetH) * 0.5;
      const targetRect = {
        left: stageRect.left + (stageRect.width - targetW) * 0.5,
        top: lockedTop,
        width: targetW,
        height: targetH,
      };
      const startRect = silkMedia.getBoundingClientRect();

      const maxP = Math.max(silk.headP, silk.tailP);
      const minP = Math.min(silk.headP, silk.tailP);
      const midP = 0.5 * (silk.headP + silk.tailP);

      const takingOver = maxP > 0.004;

      if (silkHandle) {
        // Require sticky stage to have actually pinned (stageRect.top <= 1) before handing off to DOM so there is 0px vertical snap
        const settled = minP >= 0.988 && stageRect.top <= 1;
        const syncNowSec = getSharedReelTimeSec();

        const liveW = reelLiveCanvas?.width || 1280;
        const liveH = reelLiveCanvas?.height || 720;

        // Single warm-up paint right before docking avoids heavy draw + layer promote spike on the handoff frame
        if (!settled && minP >= 0.9 && !handoffState.prewarmedDock && reelLiveCtx && reelLiveCanvas) {
          handoffState.prewarmedDock = true;
          drawKineticReelFrame(reelLiveCtx, liveW, liveH, syncNowSec);
          reelLiveCanvas.dataset.frameRev = String(Date.now());
        }
        if (minP < 0.75) {
          handoffState.prewarmedDock = false;
        }

        // Synchronize 2D canvas frame on every handoff boundary so both layers share the BIT-IDENTICAL scene & timestamp
        if (takingOver && !handoffState.wasTakingOver && silkSourceCtx && silkSourceCanvas) {
          drawKineticReelFrame(silkSourceCtx, 1120, 630, syncNowSec);
          silkSourceCanvas.dataset.frameRev = String(Date.now());
        }
        if (settled && !handoffState.wasSettled && reelLiveCtx && reelLiveCanvas) {
          drawKineticReelFrame(reelLiveCtx, liveW, liveH, syncNowSec);
          reelLiveCanvas.dataset.frameRev = String(Date.now());
        }
        if (!settled && handoffState.wasSettled && silkSourceCtx && silkSourceCanvas) {
          drawKineticReelFrame(silkSourceCtx, 1120, 630, syncNowSec);
          silkSourceCanvas.dataset.frameRev = String(Date.now());
        }

        // Double-buffered zero-flicker overlap:
        // - Keep WebGL active 2 frames AFTER Zone 3 (z-30) is opacity:1 before sleeping WebGL (z-28)
        // - Keep WebGL active 1 frame AFTER Zone 2 small card is restored before sleeping WebGL
        // - Keep Zone 2 small card / Zone 3 frame visible 1 frame AFTER WebGL wakes before hiding DOM
        const wantWebgl =
          (takingOver && !settled) ||
          (settled && handoffState.dockedDomFrames < 2) ||
          (!takingOver && handoffState.wasTakingOver && handoffState.restDomFrames < 1);

        if (wantWebgl) {
          silkHandle.render(silk, startRect, targetRect);
          handoffState.webglLiveFrames = Math.min(10, handoffState.webglLiveFrames + 1);
        } else {
          silkHandle.sleep();
          handoffState.webglLiveFrames = 0;
        }

        // Zone 2 small card visibility: hide in the same paint commit once pre-warmed WebGL (z-28) has rendered on top
        const hideZone2Card = settled || (takingOver && handoffState.webglLiveFrames >= 1);
        if (!hideZone2Card) {
          silkSlot.style.borderColor = '';
          silkSlot.style.boxShadow = '';
          silkSlot.style.backgroundColor = '';
          silkSlot.style.pointerEvents = 'auto';
          silkMedia.style.opacity = '1';
          if (!takingOver) {
            handoffState.restDomFrames = Math.min(10, handoffState.restDomFrames + 1);
          }
        } else {
          silkSlot.style.borderColor = 'transparent';
          silkSlot.style.boxShadow = 'none';
          silkSlot.style.backgroundColor = 'transparent';
          silkSlot.style.pointerEvents = maxP > 0.08 ? 'none' : 'auto';
          silkMedia.style.opacity = '0';
          handoffState.restDomFrames = 0;
        }

        // Zone 3 cinema frame visibility (z-30): reveal immediately at settled, and on reverse un-dock
        // keep visible 1 frame while WebGL paints underneath so there is zero blank flash
        const showZone3Dom =
          settled || (handoffState.wasSettled && handoffState.webglLiveFrames < 2);
        reelTargetFrame.style.transform = 'none';
        reelTargetFrame.style.borderRadius = '14px';
        reelTargetFrame.style.opacity = showZone3Dom ? '1' : '0';
        reelTargetFrame.style.boxShadow = 'none';
        if (reelLiveCanvas) {
          reelLiveCanvas.style.opacity = '1';
        }
        handoffState.dockedDomFrames = settled
          ? Math.min(10, handoffState.dockedDomFrames + 1)
          : 0;

        const settledIn = settled ? dockedAlpha : 0;
        if (reelStageOverlay) {
          reelStageOverlay.style.opacity = settledIn.toFixed(3);
          reelStageOverlay.style.transform = `translate3d(0px, ${((1 - settledIn) * 10).toFixed(1)}px, 0px)`;
        }

        reelTargetFrame.style.pointerEvents = settledIn > 0.35 ? 'auto' : 'none';

        handoffState.wasSettled = settled;
        handoffState.wasTakingOver = takingOver || handoffState.restDomFrames < 1;
      } else {
        if (!takingOver) {
          silkSlot.style.borderColor = '';
          silkSlot.style.boxShadow = '';
          silkSlot.style.backgroundColor = '';
          silkSlot.style.pointerEvents = 'auto';
          silkMedia.style.opacity = '1';
        } else {
          silkSlot.style.borderColor = 'transparent';
          silkSlot.style.boxShadow = 'none';
          silkSlot.style.backgroundColor = 'transparent';
          silkSlot.style.pointerEvents = maxP > 0.08 ? 'none' : 'auto';
          silkMedia.style.opacity = '0';
        }
        // Pure CSS fallback if WebGL is unavailable
        const reveal = computeVelvetRevealTransform({
          progress: midP,
          startRect,
          targetRect,
          pointerX01: 0.5,
          pointerY01: 0.5,
          pointerHoverMix: 0,
        });
        reelTargetFrame.style.opacity = takingOver ? '1' : '0';
        reelTargetFrame.style.transform = reveal.cssTransform;
        reelTargetFrame.style.borderRadius = `${reveal.borderRadiusPx}px`;
        reelTargetFrame.style.boxShadow = 'none';
        if (reelLiveCanvas) {
          reelLiveCanvas.style.opacity = '1';
        }
        const settledIn = THREE.MathUtils.smoothstep(minP, 0.82, 0.99) * dockedAlpha;
        if (reelStageOverlay) {
          reelStageOverlay.style.opacity = settledIn.toFixed(3);
          reelStageOverlay.style.transform = `translate3d(0px, ${((1 - settledIn) * 14).toFixed(1)}px, 0px)`;
        }
        reelTargetFrame.style.pointerEvents = settledIn > 0.35 ? 'auto' : 'none';
      }
    };

    const zoneFooter = document.getElementById('zone-footer');
    const footerPedestalWrap = document.getElementById('footer-pedestal-wrap');
    const footerBladeCore = document.getElementById('footer-blade-core');
    const footerBladeGlow = document.getElementById('footer-blade-glow');
    const footerCurtainItems = Array.from(
      document.querySelectorAll<HTMLElement>('.footer-curtain-item')
    );

    const applyFooterFade = (enterProg: number) => {
      if (!zoneFooter) return;
      const choreo = computeFooterEntranceChoreography(
        enterProg,
        Math.max(5, footerCurtainItems.length)
      );

      if (footerPedestalWrap) {
        footerPedestalWrap.style.opacity = Math.min(1, choreo.bladeScaleX * 1.4).toFixed(3);
      }
      if (footerBladeCore) {
        footerBladeCore.style.transform = `scaleX(${choreo.bladeScaleX})`;
      }
      if (footerBladeGlow) {
        footerBladeGlow.style.opacity = choreo.bladeGlowOpacity.toFixed(3);
      }

      footerCurtainItems.forEach((el, idx) => {
        const pose = choreo.lines[idx] ?? choreo.lines[choreo.lines.length - 1];
        if (!pose) return;
        el.style.opacity = pose.opacity.toFixed(3);
        el.style.transform = `translate3d(0px, ${pose.translateYPct}%, 0px) skewY(${pose.skewYDeg}deg)`;
        if (idx === 1 || idx === 2) {
          const baseTrack = idx === 1 ? 0.14 : -0.032;
          el.style.letterSpacing = `${(baseTrack + pose.extraTrackingEm).toFixed(4)}em`;
        }
      });
    };

    applyZone2Typography(0, 0);
    applySilkChoreography(silkDualState, 0);
    applyFooterFade(0);

    let scrollLoopRaf = 0;
    let lastLoopTime = performance.now();
    const tickScrollChoreography = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastLoopTime) / 1000));
      lastLoopTime = now;
      const vh = window.innerHeight || 800;

      // 1 & 2. Synchronize Zone 2 Typography + 64x40 Lusion Liquid Silk Peel (Zone 2 -> Zone 3)
      if (zoneIntro && zoneReel && reelStickyStage) {
        const zr = zoneIntro.getBoundingClientRect();
        const rr = zoneReel.getBoundingClientRect();
        const { enterProg, pinProg, targetSilkP, dockedAlpha } = computeZone2ScrollState({
          introTop: zr.top,
          introHeight: zr.height,
          reelTop: rr.top,
          viewportHeight: vh,
        });
        applyZone2Typography(enterProg, pinProg);

        silkDualState = stepDualDampedSilk(silkDualState, targetSilkP, dt);
        applySilkChoreography(silkDualState, dockedAlpha);
      } else if (zoneIntro) {
        const zr = zoneIntro.getBoundingClientRect();
        const { enterProg, pinProg } = computeZone2ScrollState({
          introTop: zr.top,
          introHeight: zr.height,
          reelTop: vh * 2,
          viewportHeight: vh,
        });
        applyZone2Typography(enterProg, pinProg);
      }

      // 3. Synchronize Zone 5 Footer Fade-In / Fade-Out with continuous scroll
      if (zoneFooter) {
        const fr = zoneFooter.getBoundingClientRect();
        const footerEnter = THREE.MathUtils.clamp(
          (vh * 0.96 - fr.top) / Math.max(1, vh * 0.68),
          0,
          1
        );
        applyFooterFade(footerEnter);
      }

      scrollLoopRaf = requestAnimationFrame(tickScrollChoreography);
    };

    scrollLoopRaf = requestAnimationFrame(tickScrollChoreography);
    ScrollTrigger.refresh();

    return () => {
      cancelAnimationFrame(scrollLoopRaf);
      gsapCtx.revert();
      cleanupFns.forEach((fn) => fn());
    };
  }, [ribbonCanvasRef, silkCanvasRef, cursorRef]);

  return { scrollTo };
}
