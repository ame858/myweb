import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { drawKineticReelFrame, getSharedReelTimeSec } from '../utils/kineticReelCanvas';
import {
  ZONE2_PEEL_CONFIG,
  computeBioLineBeat,
  computeHeadlineBeat,
  computePillarBeat,
  computeSilkTargetCenterY,
  computeZone2ScrollState,
  silkWhipEase,
} from '../utils/zone2PeelChoreography';

interface UseLusionEngineOptions {
  ribbonCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  webglCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  cursorRef: React.RefObject<HTMLDivElement | null>;
  onActiveZoneChange: (zoneId: string) => void;
}

export function useLusionEngine({
  ribbonCanvasRef,
  webglCanvasRef,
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

      const handlePointerOver = (e: MouseEvent) => {
        const target = (e.target as HTMLElement | null)?.closest?.('[data-cursor-label]');
        if (target) {
          cursorEl.textContent = target.getAttribute('data-cursor-label') || '';
          cursorEl.classList.add('cursor-active');
        } else {
          cursorEl.textContent = '';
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

    const tickLenis = (time: number) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(tickLenis);
    gsap.ticker.lagSmoothing(0);

    cleanupFns.push(() => {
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

      // Zone Navigation Highlight across all 4 upper acts
      ['zone-hero', 'zone-intro', 'zone-reel', 'zone-tape'].forEach((zid) => {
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

    // 5. Zone 02 Typography Beats (Diagonal Wipe + Line-by-Line Mask) + Zone 03 Silk Fullscreen Takeover + Zone 04 WebGL Cards
    const SILK_CONFIG = ZONE2_PEEL_CONFIG;

    const zoneIntro = document.getElementById('zone-intro');
    const introKickerRow = document.getElementById('intro-kicker-row');
    const introDiagLines = Array.from(document.querySelectorAll<HTMLElement>('.intro-diag-line'));
    const introBioLines = Array.from(document.querySelectorAll<HTMLElement>('.intro-bio-line'));
    const introPillarItems = Array.from(document.querySelectorAll<HTMLElement>('.intro-pillar-item'));

    const zoneReel = document.getElementById('zone-reel');
    const reelStickyStage = document.getElementById('reel-sticky-stage');
    const reelTargetFrame = document.getElementById('reel-target-frame');
    const reelStageOverlay = document.getElementById('reel-stage-overlay');
    const reelFallbackCanvas = document.getElementById('reel-fallback-canvas');
    const silkSlot = document.getElementById('silk-peel-slot');
    const silkSlotChrome = document.getElementById('silk-slot-chrome');
    const silkMedia = document.getElementById('silk-peel-media');
    const silkState = { p: 0, useWebGL: false };

    const applyZone2Typography = (enterProg: number, pinProg: number) => {
      if (!zoneIntro) return;

      // Kicker strip fades in early & exits cleanly at end
      if (introKickerRow) {
        const kIn = THREE.MathUtils.smoothstep(enterProg, 0.12, 0.62);
        const kOut = 1 - THREE.MathUtils.smoothstep(pinProg, 0.56, 0.82);
        introKickerRow.style.opacity = (kIn * kOut).toFixed(3);
      }

      // 1. Display Headlines: Diagonal Clip + Skew Reveal -> Crisp Hold -> Rapid Diagonal Wipe Exit
      introDiagLines.forEach((el, idx) => {
        const { inT, outT, opacity: op } = computeHeadlineBeat(enterProg, pinProg, idx);

        const tx = -32 * (1 - inT) + 54 * outT;
        const ty = 22 * (1 - inT) - 38 * outT;
        const sk = 9 * (1 - inT) - 11 * outT;

        const leftEdge = outT * 105;
        const rightEdge = inT * 115;
        const bottomLeft = outT * 88;
        const bottomRight = Math.max(0, inT * 108 - 6);

        el.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) skewX(${sk.toFixed(2)}deg)`;
        el.style.opacity = op.toFixed(3);
        el.style.clipPath = `polygon(${leftEdge.toFixed(1)}% 0%, ${rightEdge.toFixed(
          1
        )}% 0%, ${bottomRight.toFixed(1)}% 100%, ${bottomLeft.toFixed(1)}% 100%)`;
      });

      // 2. Bio Lines: Prompt Line-by-Line Masked Reveal -> Swift Masked Slide-Out Upward
      introBioLines.forEach((el, idx) => {
        const { inT, outT, opacity: op } = computeBioLineBeat(enterProg, pinProg, idx);

        const yPct = (1 - inT) * 108 - outT * 114;
        el.style.transform = `translate3d(0, ${yPct.toFixed(1)}%, 0)`;
        el.style.opacity = op.toFixed(3);
      });

      // 3. CTA Button: Prompt Masked Reveal -> Swift Slide-Out
      introPillarItems.forEach((el, idx) => {
        const { inT, outT, opacity: op } = computePillarBeat(enterProg, pinProg, idx);

        const yPx = (1 - inT) * 34 - outT * 32;
        el.style.transform = `translate3d(0, ${yPx.toFixed(1)}px, 0)`;
        el.style.opacity = op.toFixed(3);
      });
    };

    const applySilkChoreography = (p: number, dockedAlpha: number) => {
      if (!silkSlot || !silkMedia) return;
      const chromeFade = Math.min(1, Math.max(0, p / 0.14));
      const exitAlpha = 1 - chromeFade;
      const exitOpacity = exitAlpha.toFixed(3);

      if (silkSlotChrome) {
        silkSlotChrome.style.opacity = exitOpacity;
      }

      if (p <= 0.004) {
        silkSlot.style.borderColor = '';
        silkSlot.style.boxShadow = '';
        silkSlot.style.backgroundColor = '';
        silkSlot.style.transform = '';
        silkSlot.style.pointerEvents = 'auto';
      } else {
        silkSlot.style.borderColor = 'transparent';
        silkSlot.style.boxShadow = 'none';
        silkSlot.style.backgroundColor = 'transparent';
        silkSlot.style.transform = 'none';
        silkSlot.style.pointerEvents = p > 0.08 ? 'none' : 'auto';
      }

      if (silkState.useWebGL && p > 0.004) {
        silkMedia.style.opacity = '0';
      } else {
        silkMedia.style.opacity = '1';
      }

      if (reelFallbackCanvas) {
        reelFallbackCanvas.style.opacity = silkState.useWebGL ? '0' : p.toFixed(3);
      }

      const settledIn = THREE.MathUtils.smoothstep(p, 0.84, 0.99) * dockedAlpha;
      if (reelStageOverlay) {
        reelStageOverlay.style.opacity = settledIn.toFixed(3);
        reelStageOverlay.style.transform = `translate3d(0px, ${((1 - settledIn) * 14).toFixed(1)}px, 0px)`;
      }

      if (reelTargetFrame) {
        reelTargetFrame.style.pointerEvents = settledIn > 0.4 ? 'auto' : 'none';
        reelTargetFrame.style.boxShadow =
          settledIn > 0.02
            ? `0 ${(28 * settledIn).toFixed(1)}px ${(64 * settledIn).toFixed(1)}px -18px rgba(74, 52, 46, ${(0.24 * settledIn).toFixed(3)}), 0 0 0 1.5px rgba(238, 216, 204, ${(0.85 * settledIn).toFixed(3)})`
            : 'none';
      }
    };

    const zoneFooter = document.getElementById('zone-footer');
    const footerPedestalWrap = document.getElementById('footer-pedestal-wrap');
    const footerFadeItems = Array.from(
      document.querySelectorAll<HTMLElement>('.footer-fade-item')
    );

    const applyFooterFade = (enterProg: number) => {
      if (!zoneFooter) return;
      if (footerPedestalWrap) {
        const pT = THREE.MathUtils.smoothstep(enterProg, 0.05, 0.52);
        footerPedestalWrap.style.opacity = pT.toFixed(3);
        footerPedestalWrap.style.transform = `scale(${(0.94 + 0.06 * pT).toFixed(3)})`;
      }
      footerFadeItems.forEach((el, idx) => {
        const start = 0.14 + idx * 0.13;
        const end = Math.min(1, start + 0.42);
        const t = THREE.MathUtils.smoothstep(enterProg, start, end);
        el.style.opacity = t.toFixed(3);
        el.style.transform = `translate3d(0px, ${((1 - t) * 28).toFixed(1)}px, 0px)`;
      });
    };

    applyZone2Typography(0, 0);
    applySilkChoreography(0, 0);
    applyFooterFade(0);

    const warpCells = Array.from(document.querySelectorAll<HTMLElement>('.lusion-warp-cell'));
    const tapeBadge = document.getElementById('tape-velocity-badge');
    const webglCanvas = webglCanvasRef.current;
    const webglTargets = Array.from(document.querySelectorAll<HTMLElement>('.lusion-webgl-target'));

    let targetVel = 0;
    let currentVel = 0;
    let lastBadgePct = -1;

    let tapeScrollTrigger: ScrollTrigger | null = null;
    if (warpCells.length > 0) {
      tapeScrollTrigger = ScrollTrigger.create({
        trigger: '#zone-tape',
        start: 'top bottom',
        end: 'bottom top',
        onUpdate: (self) => {
          const vel = self.getVelocity();
          targetVel = Math.max(-1.0, Math.min(1.0, vel / -2400));
        },
      });
    }

    let glRenderer: THREE.WebGLRenderer | null = null;
    let glScene: THREE.Scene | null = null;
    let glCamera: THREE.PerspectiveCamera | null = null;
    const glItems: Array<{
      el: HTMLElement;
      mesh: THREE.Mesh;
      mat: THREE.ShaderMaterial;
      ready: boolean;
      synced?: boolean;
    }> = [];
    const GL_FOV = 48;

    let silkMesh: THREE.Mesh | null = null;
    let silkMat: THREE.ShaderMaterial | null = null;
    let silkReady = false;
    let silkTexCanvas: HTMLCanvasElement | null = null;
    let silkTexCtx: CanvasRenderingContext2D | null = null;
    let silkCanvasTex: THREE.CanvasTexture | null = null;
    let silkSourceCanvas: HTMLCanvasElement | null = null;
    let silkSourceTex: THREE.CanvasTexture | null = null;
    let tapeGeo: THREE.PlaneGeometry | null = null;
    let silkGeo: THREE.PlaneGeometry | null = null;
    let webglContextLost = false;

    const buildPosterTexture = (bgHex: string, numText: string | null) => {
      const c = document.createElement('canvas');
      c.width = 960;
      c.height = 640;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.fillStyle = bgHex || '#FFB7B2';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.fillStyle = '#4A342E';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '700 200px Fraunces, Georgia, serif';
        ctx.fillText(numText || '05', c.width * 0.5, c.height * 0.5);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      return tex;
    };

    if (webglCanvas && (webglTargets.length > 0 || silkMedia)) {
      try {
        const isOverlaySoftwareGl = (() => {
          const probe = document.createElement('canvas');
          const gl = probe.getContext('webgl2');
          if (!gl) return true;
          const ext = gl.getExtension('WEBGL_debug_renderer_info');
          const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
          const gpu = String(gl.getParameter(param));
          gl.getExtension('WEBGL_lose_context')?.loseContext();
          return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
        })();
        glRenderer = new THREE.WebGLRenderer({
          canvas: webglCanvas,
          alpha: true,
          antialias: !isOverlaySoftwareGl,
          powerPreference: 'high-performance',
        });
        glRenderer.setPixelRatio(
          isOverlaySoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
        );
        glRenderer.setClearColor(0x000000, 0);
        glRenderer.clear();
        webglCanvas.style.visibility = 'hidden';

        glScene = new THREE.Scene();
        glCamera = new THREE.PerspectiveCamera(
          GL_FOV,
          window.innerWidth / (window.innerHeight || 1),
          10,
          5000
        );

        const syncWebGLSize = () => {
          if (!glRenderer || !glCamera) return;
          const w = window.innerWidth;
          const h = window.innerHeight || 1;
          glRenderer.setSize(w, h, false);
          glCamera.aspect = w / h;
          // Calibrate Z so 1 Three.js unit === 1 CSS pixel at z = 0
          glCamera.position.z = h / (2 * Math.tan(THREE.MathUtils.degToRad(GL_FOV * 0.5)));
          glCamera.updateProjectionMatrix();
        };
        syncWebGLSize();
        window.addEventListener('resize', syncWebGLSize);

        const handleContextLost = (e: Event) => {
          e.preventDefault();
          webglContextLost = true;
          silkState.useWebGL = false;
          glItems.forEach((it) => {
            it.el.classList.remove('webgl-synced');
          });
          if (silkMedia) silkMedia.style.opacity = '1';
        };
        const handleContextRestored = () => {
          webglContextLost = false;
          if (silkReady) silkState.useWebGL = true;
        };

        webglCanvas.addEventListener('webglcontextlost', handleContextLost);
        webglCanvas.addEventListener('webglcontextrestored', handleContextRestored);

        cleanupFns.push(() => {
          window.removeEventListener('resize', syncWebGLSize);
          webglCanvas.removeEventListener('webglcontextlost', handleContextLost);
          webglCanvas.removeEventListener('webglcontextrestored', handleContextRestored);
        });

        tapeGeo = new THREE.PlaneGeometry(1, 1, 32, 32);
        const tapeVertexShader = `
          uniform float uVelocity;
          uniform float uVelRatio;
          uniform float uNy;
          varying vec2 vUv;
          void main() {
            vUv = uv;
            vec3 pos = position;
            float wave = sin(uv.x * 3.1415926);
            float waveY = sin(uv.y * 3.1415926);
            pos.z += wave * uVelocity * 0.12;
            pos.y += wave * uVelocity * 0.08;
            float nySq = min(1.0, uNy * uNy);
            pos.z -= (1.0 - nySq) * uVelRatio * 0.16 * waveY;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
          }
        `;
        const tapeFragmentShader = `
          uniform sampler2D uTexture;
          uniform float uVelocity;
          uniform vec2 uSize;
          uniform float uRadius;
          uniform float uContain;
          uniform float uTexAspect;
          uniform vec3 uBgColor;
          varying vec2 vUv;

          float sdRoundedBox(vec2 p, vec2 b, float r) {
            vec2 q = abs(p) - b + r;
            return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
          }

          vec4 sampleFitted(vec2 uv) {
            float boxAspect = max(uSize.x, 1.0) / max(uSize.y, 1.0);
            vec2 cuv = uv;
            if (uContain > 0.5) {
              if (boxAspect > uTexAspect) {
                cuv.x = (uv.x - 0.5) * (boxAspect / max(uTexAspect, 0.01)) + 0.5;
              } else {
                cuv.y = (uv.y - 0.5) * (uTexAspect / max(boxAspect, 0.01)) + 0.5;
              }
              cuv = (cuv - 0.5) * 1.18 + 0.5;
              if (cuv.x < 0.0 || cuv.x > 1.0 || cuv.y < 0.0 || cuv.y > 1.0) {
                return vec4(uBgColor, 1.0);
              }
              vec4 t = texture2D(uTexture, clamp(cuv, 0.002, 0.998));
              return vec4(mix(uBgColor, t.rgb, t.a), 1.0);
            }
            if (boxAspect > uTexAspect) {
              cuv.y = (uv.y - 0.5) * (uTexAspect / max(boxAspect, 0.01)) + 0.5;
            } else {
              cuv.x = (uv.x - 0.5) * (boxAspect / max(uTexAspect, 0.01)) + 0.5;
            }
            return texture2D(uTexture, clamp(cuv, 0.002, 0.998));
          }

          void main() {
            float shift = abs(uVelocity) * 0.016;
            vec2 dir = (vUv - 0.5);
            vec4 cR = sampleFitted(vUv + dir * shift);
            vec4 cG = sampleFitted(vUv);
            vec4 cB = sampleFitted(vUv - dir * shift);

            vec2 halfSize = max(uSize * 0.5, vec2(1.0));
            vec2 p = (vUv - 0.5) * uSize;
            float d = sdRoundedBox(p, halfSize, uRadius);
            float mask = 1.0 - smoothstep(-1.0, 1.0, d);

            gl_FragColor = vec4(cR.r, cG.g, cB.b, cG.a * mask);
          }
        `;

        const texLoader = new THREE.TextureLoader();
        texLoader.setCrossOrigin('anonymous');

        webglTargets.forEach((el) => {
          const kind = el.getAttribute('data-webgl-kind') || 'cover';
          const bgHex = el.getAttribute('data-webgl-bg') || '#FBE5D8';
          const imgEl = el.querySelector('img');

          const mat = new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            uniforms: {
              uTexture: { value: null },
              uVelocity: { value: 0 },
              uVelRatio: { value: 0 },
              uNy: { value: 0 },
              uSize: { value: new THREE.Vector2(400, 320) },
              uRadius: { value: 20.0 },
              uContain: { value: kind === 'contain' ? 1.0 : 0.0 },
              uTexAspect: { value: 1.0 },
              uBgColor: { value: new THREE.Color(bgHex) },
            },
            vertexShader: tapeVertexShader,
            fragmentShader: tapeFragmentShader,
          });

          const mesh = new THREE.Mesh(tapeGeo!, mat);
          mesh.visible = false;
          glScene!.add(mesh);

          const item = { el, mesh, mat, ready: false };
          glItems.push(item);

          const markReady = (texture: THREE.Texture, aspect?: number) => {
            mat.uniforms.uTexture.value = texture;
            if (aspect) mat.uniforms.uTexAspect.value = aspect;
            item.ready = true;
          };

          if (kind === 'poster') {
            const tex = buildPosterTexture(bgHex, el.getAttribute('data-webgl-num'));
            markReady(tex, 960 / 640);
          } else if (imgEl) {
            const src = imgEl.getAttribute('src');
            if (src) {
              texLoader.load(
                src,
                (tex) => {
                  tex.minFilter = THREE.LinearFilter;
                  tex.magFilter = THREE.LinearFilter;
                  const imgObj = tex.image as { width?: number; height?: number } | undefined;
                  const iw = imgObj?.width || 1;
                  const ih = imgObj?.height || 1;
                  markReady(tex, iw / ih);
                },
                undefined,
                () => {
                  item.ready = false;
                }
              );
            }
          }
        });

        // 64x64 Scroll-Driven Silk Peel Fullscreen Mesh bound directly to #silk-source-canvas (Kinetic Manifesto Reel)
        if (silkSlot && silkMedia && reelStickyStage) {
          silkSourceCanvas = document.getElementById('silk-source-canvas') as HTMLCanvasElement | null;
          if (silkSourceCanvas) {
            silkSourceTex = new THREE.CanvasTexture(silkSourceCanvas);
            silkSourceTex.minFilter = THREE.LinearFilter;
            silkSourceTex.magFilter = THREE.LinearFilter;
            silkSourceTex.generateMipmaps = false;
          } else {
            silkTexCanvas = document.createElement('canvas');
            silkTexCanvas.width = 1280;
            silkTexCanvas.height = 720;
            silkTexCtx = silkTexCanvas.getContext('2d');
            if (silkTexCtx) {
              drawKineticReelFrame(
                silkTexCtx,
                silkTexCanvas.width,
                silkTexCanvas.height,
                getSharedReelTimeSec()
              );
            }
            silkCanvasTex = new THREE.CanvasTexture(silkTexCanvas);
            silkCanvasTex.minFilter = THREE.LinearFilter;
            silkCanvasTex.magFilter = THREE.LinearFilter;
            silkCanvasTex.generateMipmaps = false;
          }

          silkGeo = new THREE.PlaneGeometry(1, 1, 64, 64);
          const silkVertexShader = `
            uniform float uProgress;
            uniform vec4 uStartRect;
            uniform vec4 uEndRect;
            uniform float uMaxDelay;
            uniform float uWaveDepth;
            varying vec2 vUv;
            varying vec3 vSmoothNormal;
            varying float vWaveStrength;

            float silkWhipEase(float t) {
              float inv = 1.0 - t;
              float fastOut = 1.0 - inv * inv * inv;
              float smoothS = t < 0.5 ? 2.0 * t * t : 1.0 - pow(-2.0 * t + 2.0, 2.0) / 2.0;
              return fastOut * 0.45 + smoothS * 0.55;
            }

            vec3 evalSilkPos(vec2 pUv, out float outBell) {
              // Lusion-style right-edge-leading silk sweep:
              // Top-right (1,1) leads first, bottom-right (1,0) follows closely so the right edge fans tall,
              // while left side (0,v) trails smoothly to create one pure, taut, sweeping concave arc.
              float delayNorm = (1.0 - pUv.x) * 0.76 + (1.0 - pUv.y) * 0.24;
              float delay = delayNorm * uMaxDelay;

              float localProg = clamp(uProgress * (1.0 + uMaxDelay) - delay, 0.0, 1.0);
              float eased = silkWhipEase(localProg);

              vec2 startPos = uStartRect.xy + (pUv - 0.5) * uStartRect.zw;
              vec2 endPos   = uEndRect.xy   + (pUv - 0.5) * uEndRect.zw;
              vec2 posXY    = mix(startPos, endPos, eased);

              float bell = sin(localProg * 3.14159265);
              float globalBell = sin(clamp(uProgress, 0.0, 1.0) * 3.14159265);

              // Single clean Lusion hammock/sail bend:
              // Top edge gently dips across the middle & sweeps high to top-right;
              // right side leans gracefully forward without pinching the vertical edges inward.
              float archX = sin(pUv.x * 3.14159265);
              float archY = sin(pUv.y * 3.14159265);
              float topSag = -archX * pUv.y * 54.0 * globalBell;
              float bottomSweep = -(pUv.x - 0.35) * (1.0 - pUv.y) * 58.0 * globalBell;
              float rightSlantX = (pUv.y - 0.5) * (0.45 + 0.55 * pUv.x) * 86.0 * globalBell;
              posXY.x += rightSlantX;
              posXY.y += topSag + bottomSweep;

              // Single sculptural Z-lift: leading right edge lifts closer to camera (natural perspective fan)
              // while the center bows gently backward like a taut silk banner catching air.
              float leadLift = (0.18 + 0.82 * pUv.x) * (0.72 + 0.28 * pUv.y);
              float centerBow = -archX * (0.45 + 0.55 * archY) * 0.38;
              float posZ = (leadLift + centerBow) * globalBell * uWaveDepth;

              outBell = bell * globalBell;
              return vec3(posXY, posZ);
            }

            void main() {
              vUv = uv;
              float centerBell = 0.0;
              vec3 p0 = evalSilkPos(uv, centerBell);

              float eps = 0.015;
              float tmpB = 0.0;
              vec3 pU = evalSilkPos(min(uv + vec2(eps, 0.0), vec2(1.0)), tmpB);
              vec3 pV = evalSilkPos(min(uv + vec2(0.0, eps), vec2(1.0)), tmpB);
              vec3 crossN = cross(pU - p0, pV - p0);
              vSmoothNormal = length(crossN) > 0.0001 ? normalize(crossN) : vec3(0.0, 0.0, 1.0);
              vWaveStrength = centerBell;

              gl_Position = projectionMatrix * modelViewMatrix * vec4(p0, 1.0);
            }
          `;
          const silkFragmentShader = `
            uniform sampler2D uTexture;
            uniform float uProgress;
            uniform vec2 uSize;
            uniform float uTexAspect;
            uniform float uSheenIntensity;
            uniform vec3 uBgColor;
            varying vec2 vUv;
            varying vec3 vSmoothNormal;
            varying float vWaveStrength;

            float roundedBoxSDF(vec2 centerPos, vec2 halfSize, float radius) {
              vec2 q = abs(centerPos) - halfSize + radius;
              return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
            }

            void main() {
              vec3 normal = normalize(vSmoothNormal);
              vec3 keyLight = normalize(vec3(0.32, 0.48, 0.96));

              // Clean, whisper-soft satin luster (keeps typography & palette pure like Lusion)
              float satin = pow(max(dot(normal, keyLight), 0.0), 8.0) * uSheenIntensity * vWaveStrength;
              float softDepth = 1.0 - (1.0 - clamp(abs(normal.z), 0.0, 1.0)) * 0.14 * vWaveStrength;

              float boxAspect = max(uSize.x, 1.0) / max(uSize.y, 1.0);
              vec2 cuv = vUv;
              if (boxAspect > uTexAspect) {
                cuv.y = (vUv.y - 0.5) * (uTexAspect / max(boxAspect, 0.01)) + 0.5;
              } else {
                cuv.x = (vUv.x - 0.5) * (boxAspect / max(uTexAspect, 0.01)) + 0.5;
              }

              vec4 texColor = texture2D(uTexture, clamp(cuv, 0.002, 0.998));
              vec3 baseColor = mix(uBgColor, texColor.rgb, texColor.a) * softDepth;
              vec3 pearlTint = vec3(1.0, 0.97, 0.94);
              vec3 finalColor = baseColor + pearlTint * satin * (1.0 - baseColor * 0.55);

              // Morph SDF rounded corners smoothly from 24px (Zone 2) to 28px (Zone 3 framed cinema stage)
              float radius = mix(24.0, 28.0, smoothstep(0.35, 0.96, uProgress));
              vec2 pixelPos = (vUv - 0.5) * uSize;
              float dist = roundedBoxSDF(pixelPos, uSize * 0.5, radius);
              float alpha = 1.0 - smoothstep(-1.0, 1.0, dist);
              if (alpha < 0.01) discard;

              gl_FragColor = vec4(finalColor, alpha);
            }
          `;

          silkMat = new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            uniforms: {
              uTexture: { value: silkSourceTex || silkCanvasTex },
              uProgress: { value: 0 },
              uStartRect: { value: new THREE.Vector4(0, 0, 360, 200) },
              uEndRect: { value: new THREE.Vector4(0, 0, window.innerWidth, window.innerHeight) },
              uSize: { value: new THREE.Vector2(360, 200) },
              uTexAspect: { value: 16 / 9 },
              uMaxDelay: { value: SILK_CONFIG.maxDelay },
              uWaveDepth: { value: SILK_CONFIG.waveDepth },
              uSheenIntensity: { value: SILK_CONFIG.sheenIntensity },
              uBgColor: { value: new THREE.Color('#341F1A') },
            },
            vertexShader: silkVertexShader,
            fragmentShader: silkFragmentShader,
          });

          silkMesh = new THREE.Mesh(silkGeo, silkMat);
          silkMesh.frustumCulled = false;
          silkMesh.visible = false;
          glScene.add(silkMesh);
          silkReady = true;
          silkState.useWebGL = true;
        }
      } catch {
        glRenderer = null;
      }
    }

    let tapeRaf = 0;
    const silkStartTime = performance.now();
    let lastTapeTime = silkStartTime;
    const tickKineticTape = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTapeTime) / 1000));
      lastTapeTime = now;

      currentVel += (targetVel - currentVel) * 0.11;
      targetVel *= 0.9;
      if (Math.abs(currentVel) < 0.001 && Math.abs(targetVel) < 0.001) {
        currentVel = 0;
        targetVel = 0;
      }

      const velRatio = Math.min(1, Math.abs(currentVel));
      const dynScale = 1.0 - 0.06 * velRatio;
      const vw = window.innerWidth;
      const vh = window.innerHeight || 800;
      const centerY = vh * 0.5;

      // 1 & 2. Synchronize Zone 2 Typography + Snappy Zone 2 -> Zone 3 Silk Peel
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

        silkState.p = THREE.MathUtils.damp(
          silkState.p,
          targetSilkP,
          ZONE2_PEEL_CONFIG.silkDampLambda,
          dt
        );
        if (Math.abs(silkState.p - targetSilkP) < 0.0005) {
          silkState.p = targetSilkP;
        }
        applySilkChoreography(silkState.p, dockedAlpha);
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

      const pct = Math.round(velRatio * 100);
      if (tapeBadge && pct !== lastBadgePct) {
        lastBadgePct = pct;
        tapeBadge.textContent = 'DEPTH WARP · ' + pct + '%';
      }

      warpCells.forEach((cell) => {
        const rect = cell.getBoundingClientRect();
        if (rect.bottom < -200 || rect.top > vh + 200) return;
        if (velRatio < 0.008) {
          cell.style.transform = 'translate3d(0px, 0px, 0px) scale(1)';
          return;
        }
        const cellCenterY = rect.top + rect.height * 0.5;
        const ny = Math.max(-1.2, Math.min(1.2, (cellCenterY - centerY) / (vh * 0.5)));
        const nySq = Math.min(1, ny * ny);
        const zDepth = -90 * velRatio * (1 - nySq);
        const pullY = ny * 20 * velRatio;
        cell.style.transform = `translate3d(0px, ${pullY.toFixed(1)}px, ${zDepth.toFixed(
          1
        )}px) scale(${dynScale.toFixed(3)})`;
      });

      if (glRenderer && glScene && glCamera && webglCanvas && !webglContextLost) {
        let anyVisible = false;

        if (silkMesh && silkMat && silkReady && silkMedia && reelStickyStage) {
          const p = silkState.p;
          const stageRect = reelStickyStage.getBoundingClientRect();
          const inView = stageRect.bottom > -40 && stageRect.top < vh + 40;

          if (inView && p > 0.004) {
            anyVisible = true;
            silkMesh.visible = true;
            silkState.useWebGL = true;

            if (silkMedia.style.opacity !== '0') {
              silkMedia.style.opacity = '0';
            }

            if (silkSourceCanvas && silkSourceTex) {
              if (silkMat.uniforms.uTexture.value !== silkSourceTex) {
                silkMat.uniforms.uTexture.value = silkSourceTex;
              }
              silkMat.uniforms.uTexAspect.value =
                silkSourceCanvas.width / Math.max(1, silkSourceCanvas.height);
              silkSourceTex.needsUpdate = true;
            } else if (silkTexCtx && silkTexCanvas && silkCanvasTex) {
              if (silkMat.uniforms.uTexture.value !== silkCanvasTex) {
                silkMat.uniforms.uTexture.value = silkCanvasTex;
              }
              drawKineticReelFrame(
                silkTexCtx,
                silkTexCanvas.width,
                silkTexCanvas.height,
                getSharedReelTimeSec(now)
              );
              silkCanvasTex.needsUpdate = true;
            }

            const mr = silkMedia.getBoundingClientRect();
            const sx = mr.left + mr.width * 0.5 - vw * 0.5;
            const sy = -(mr.top + mr.height * 0.5 - vh * 0.5);

            // End target is centered in viewport while approaching (no downward dip!), and tracks #reel-target-frame once docked / exiting
            const targetRect = (reelTargetFrame || reelStickyStage).getBoundingClientRect();
            const ex = targetRect.left + targetRect.width * 0.5 - vw * 0.5;
            const ey = computeSilkTargetCenterY(
              stageRect.top,
              targetRect.top,
              targetRect.height,
              vh
            );
            const ew = targetRect.width;
            const eh = targetRect.height;

            const easeP = silkWhipEase(p);
            silkMat.uniforms.uProgress.value = p;
            silkMat.uniforms.uStartRect.value.set(sx, sy, mr.width, mr.height);
            silkMat.uniforms.uEndRect.value.set(ex, ey, ew, eh);
            silkMat.uniforms.uSize.value.set(
              mr.width + (ew - mr.width) * easeP,
              mr.height + (eh - mr.height) * easeP
            );
          } else {
            silkMesh.visible = false;
            if (silkMedia.style.opacity !== '1') {
              silkMedia.style.opacity = '1';
            }
          }
        }

        glItems.forEach((item) => {
          if (!item.ready) {
            item.mesh.visible = false;
            if (item.synced) {
              item.synced = false;
              item.el.classList.remove('webgl-synced');
            }
            return;
          }
          const rect = item.el.getBoundingClientRect();
          if (
            rect.bottom < -200 ||
            rect.top > vh + 200 ||
            rect.width <= 0 ||
            rect.height <= 0
          ) {
            item.mesh.visible = false;
            if (item.synced) {
              item.synced = false;
              item.el.classList.remove('webgl-synced');
            }
            return;
          }
          anyVisible = true;
          item.mesh.visible = true;
          if (!item.synced) {
            item.synced = true;
            item.el.classList.add('webgl-synced');
          }
          const ny = Math.max(
            -1.2,
            Math.min(1.2, (rect.top + rect.height * 0.5 - centerY) / (vh * 0.5))
          );
          const w = rect.width;
          const h = rect.height;

          item.mesh.position.set(
            rect.left + w * 0.5 - vw * 0.5,
            -(rect.top + h * 0.5 - vh * 0.5),
            0
          );
          item.mesh.scale.set(w * dynScale, h * dynScale, w * dynScale);
          item.mat.uniforms.uVelocity.value = currentVel;
          item.mat.uniforms.uVelRatio.value = velRatio;
          item.mat.uniforms.uNy.value = ny;
          item.mat.uniforms.uSize.value.set(w * dynScale, h * dynScale);
        });

        if (anyVisible) {
          if (webglCanvas.style.visibility !== 'visible') {
            webglCanvas.style.visibility = 'visible';
          }
          glRenderer.render(glScene, glCamera);
        } else if (webglCanvas.style.visibility !== 'hidden') {
          webglCanvas.style.visibility = 'hidden';
          glRenderer.clear();
        }
      }

      tapeRaf = requestAnimationFrame(tickKineticTape);
    };

    tapeRaf = requestAnimationFrame(tickKineticTape);
    ScrollTrigger.refresh();

    return () => {
      cancelAnimationFrame(tapeRaf);
      if (tapeScrollTrigger) tapeScrollTrigger.kill();
      gsapCtx.revert();
      glItems.forEach((item) => {
        item.el.classList.remove('webgl-synced');
        item.mat.dispose();
        const tex = item.mat.uniforms.uTexture.value as THREE.Texture | null;
        if (tex) tex.dispose();
      });
      if (tapeGeo) tapeGeo.dispose();
      if (silkGeo) silkGeo.dispose();
      if (silkCanvasTex) silkCanvasTex.dispose();
      if (silkSourceTex) silkSourceTex.dispose();
      if (silkMat) silkMat.dispose();
      if (glRenderer) glRenderer.dispose();
      cleanupFns.forEach((fn) => fn());
    };
  }, [ribbonCanvasRef, webglCanvasRef, cursorRef]);

  return { scrollTo };
}
