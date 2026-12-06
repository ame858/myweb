import React, { useEffect, useRef, useState } from 'react';
import {
  PORTFOLIO_VIDEO_PRELOAD_LIST,
  PreloadProgressSnapshot,
  isPortfolioMediaPreloaded,
  preloadAllPortfolioMedia,
} from '../utils/mediaPreloader';

interface AtelierPreloaderProps {
  onReady?: () => void;
}

interface MacaronFlavor {
  readonly shellTop: string;
  readonly shellBot: string;
  readonly cream: string;
  readonly highlight: string;
  readonly isGold?: boolean;
}

const MACARON_FLAVORS: readonly MacaronFlavor[] = [
  { shellTop: '#F7A4AE', shellBot: '#EC8A96', cream: '#FFF4E2', highlight: '#FFF9F5' }, // Strawberry Rose
  { shellTop: '#C5D8B1', shellBot: '#AEC698', cream: '#FBF3DC', highlight: '#F6FAEE' }, // Pistachio
  { shellTop: '#E8B788', shellBot: '#D69D6B', cream: '#FFF2DC', highlight: '#FFF6EB' }, // Salted Caramel
  { shellTop: '#F3DFC8', shellBot: '#E6CCB0', cream: '#FFF9F0', highlight: '#FFFFFF' }, // Vanilla Champagne
  { shellTop: '#DF8A9B', shellBot: '#CC7184', cream: '#FCE5E8', highlight: '#FFF2F4' }, // Raspberry Velvet
];

const GOLD_MACARON_FLAVOR: MacaronFlavor = {
  shellTop: '#F2CE82',
  shellBot: '#D6A853',
  cream: '#FFF6DC',
  highlight: '#FFFDF2',
  isGold: true,
};

interface MacaronBody {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  rot: number;
  vrot: number;
  squish: number;
  flavor: MacaronFlavor;
  alpha: number;
  age: number;
}

interface GoldParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vrot: number;
  color: string;
  life: number;
  maxLife: number;
  star: boolean;
}

const INITIAL_SNAPSHOT: PreloadProgressSnapshot = {
  progress01: 0,
  percent: 0,
  completedCount: 0,
  totalCount: PORTFOLIO_VIDEO_PRELOAD_LIST.length,
  loadedBytes: 0,
  totalBytes: 1,
  activeLabel: 'CLOUD PATISSERIE',
  done: false,
};

function drawCoutureMacaron(ctx: CanvasRenderingContext2D, m: MacaronBody) {
  ctx.save();
  ctx.globalAlpha = m.alpha;
  ctx.translate(m.x, m.y);
  ctx.rotate(m.rot);

  const sx = 1 + m.squish * 0.24;
  const sy = 1 - m.squish * 0.2;
  ctx.scale(sx, sy);

  const w = m.r * 1.16;
  const h = m.r * 0.78;
  const creamH = h * 0.26;

  // Soft warm shadow beneath shell
  ctx.fillStyle = 'rgba(74, 52, 46, 0.12)';
  ctx.beginPath();
  ctx.ellipse(0, h * 0.56, w * 0.88, h * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();

  // Bottom shell
  ctx.fillStyle = m.flavor.shellBot;
  ctx.beginPath();
  ctx.roundRect(-w, creamH * 0.35, w * 2, h * 0.52, [4, 4, h * 0.48, h * 0.48]);
  ctx.fill();

  // Whipped cream filling
  ctx.fillStyle = m.flavor.cream;
  ctx.beginPath();
  ctx.roundRect(-w * 1.03, -creamH * 0.5, w * 2.06, creamH * 1.15, creamH * 0.55);
  ctx.fill();

  // Top glossy shell
  ctx.fillStyle = m.flavor.shellTop;
  ctx.beginPath();
  ctx.roundRect(-w, -h * 0.82, w * 2, h * 0.66, [h * 0.56, h * 0.56, 5, 5]);
  ctx.fill();

  // Subtle ruffled pied (macaron foot)
  ctx.strokeStyle = 'rgba(74, 52, 46, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(-w, -h * 0.82, w * 2, h * 0.66, [h * 0.56, h * 0.56, 5, 5]);
  ctx.stroke();

  // Specular glaze arc
  ctx.strokeStyle = m.flavor.highlight;
  ctx.globalAlpha = m.alpha * (m.flavor.isGold ? 0.92 : 0.68);
  ctx.lineWidth = Math.max(1.6, m.r * 0.08);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, -h * 0.16, w * 0.64, Math.PI * 1.16, Math.PI * 1.58);
  ctx.stroke();

  // 24K gold leaf fleck on rare golden macaron
  if (m.flavor.isGold) {
    ctx.globalAlpha = m.alpha * 0.95;
    ctx.fillStyle = '#FFFDF5';
    ctx.beginPath();
    ctx.arc(w * 0.42, -h * 0.46, Math.max(2, m.r * 0.09), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawPeekingPuddingKitten(
  ctx: CanvasRenderingContext2D,
  x: number,
  floorY: number,
  peek01: number,
  timeSec: number,
  blushMix: number
) {
  if (peek01 <= 0.01) return;
  const rise = 62 * peek01;
  const bob = Math.sin(timeSec * 3.1) * 2.5 * peek01;
  const baseY = floorY + 24 - rise + bob;

  ctx.save();
  // Clip cleanly at the horizon floor line so kitten peeks UP out of the table!
  ctx.beginPath();
  ctx.rect(x - 70, floorY - 120, 140, 120);
  ctx.clip();

  ctx.translate(x, baseY);

  // Ears
  ctx.fillStyle = '#FFF2D6';
  ctx.strokeStyle = 'rgba(74, 52, 46, 0.22)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-22, -16);
  ctx.quadraticCurveTo(-28, -42, -9, -29);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(22, -16);
  ctx.quadraticCurveTo(28, -42, 9, -29);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Round pudding body/head
  const headGrad = ctx.createRadialGradient(-8, -14, 4, 0, -4, 34);
  headGrad.addColorStop(0, '#FFFBF0');
  headGrad.addColorStop(1, '#F8E3BE');
  ctx.fillStyle = headGrad;
  ctx.beginPath();
  ctx.ellipse(0, 2, 30, 27, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Glossy caramel glaze crown drip
  ctx.fillStyle = '#C96B28';
  ctx.beginPath();
  ctx.moveTo(-24, -12);
  ctx.quadraticCurveTo(0, -34, 24, -12);
  ctx.quadraticCurveTo(16, -4, 9, -10);
  ctx.quadraticCurveTo(2, -1, -4, -10);
  ctx.quadraticCurveTo(-13, -3, -24, -12);
  ctx.closePath();
  ctx.fill();

  // Caramel highlight
  ctx.strokeStyle = 'rgba(255, 248, 232, 0.72)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, -10, 15, Math.PI * 1.2, Math.PI * 1.55);
  ctx.stroke();

  // Eyes (periodic cute blink)
  const blinkCycle = timeSec % 3.8;
  const isBlinking = blinkCycle > 3.62;
  ctx.fillStyle = '#4A342E';
  ctx.strokeStyle = '#4A342E';
  ctx.lineWidth = 1.8;
  if (isBlinking || blushMix > 0.35) {
    // Happy curved ^_^ eyes
    ctx.beginPath();
    ctx.arc(-10, 2, 3.8, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(10, 2, 3.8, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(-10, 1, 3.1, 0, Math.PI * 2);
    ctx.arc(10, 1, 3.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-11, 0, 1.1, 0, Math.PI * 2);
    ctx.arc(9, 0, 1.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // Rosy cheeks
  ctx.fillStyle = `rgba(228, 107, 120, ${(0.34 + blushMix * 0.4).toFixed(2)})`;
  ctx.beginPath();
  ctx.ellipse(-17, 6, 4.8, 2.8, 0, 0, Math.PI * 2);
  ctx.ellipse(17, 6, 4.8, 2.8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Tiny smile
  ctx.strokeStyle = '#4A342E';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(-2.4, 5.5, 2.4, 0.1, Math.PI - 0.1);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(2.4, 5.5, 2.4, 0.1, Math.PI - 0.1);
  ctx.stroke();

  // Strawberry silk scarf + waving little paw!
  ctx.fillStyle = '#F28E9C';
  ctx.beginPath();
  ctx.roundRect(-22, 18, 44, 7.5, 4);
  ctx.fill();

  const waveAngle = -0.35 + Math.sin(timeSec * 8.5) * (0.32 + blushMix * 0.25);
  ctx.save();
  ctx.translate(25, 14);
  ctx.rotate(waveAngle);
  ctx.fillStyle = '#FFF4DC';
  ctx.strokeStyle = 'rgba(74, 52, 46, 0.22)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(0, -6, 6.2, 8.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

export const AtelierPreloader: React.FC<AtelierPreloaderProps> = ({ onReady }) => {
  // Freeze initial preloaded state ONCE so finishing preload never retriggers useEffect cleanup at 99%!
  const [initialAlreadyDone] = useState<boolean>(() => isPortfolioMediaPreloaded());
  const [snapshot, setSnapshot] = useState<PreloadProgressSnapshot>(
    initialAlreadyDone
      ? { ...INITIAL_SNAPSHOT, progress01: 1, percent: 100, done: true }
      : INITIAL_SNAPSHOT
  );
  const [displayPct, setDisplayPct] = useState<number>(initialAlreadyDone ? 100 : 0);
  const [phase, setPhase] = useState<'loading' | 'lifting' | 'gone'>(
    initialAlreadyDone ? 'gone' : 'loading'
  );
  const [droppedCount, setDroppedCount] = useState<number>(0);
  const [whisperText, setWhisperText] = useState<string>('TAP ANYWHERE · DROP A MACARON');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const macaronsRef = useRef<MacaronBody[]>([]);
  const particlesRef = useRef<GoldParticle[]>([]);
  const dropCounterRef = useRef<number>(0);
  const kittenPeekRef = useRef<number>(0);
  const kittenBlushRef = useRef<number>(0);
  const zeroGravityLiftRef = useRef<boolean>(false);
  const lastDragPtRef = useRef<{ x: number; y: number; t: number } | null>(null);

  const targetProgressRef = useRef<number>(initialAlreadyDone ? 1 : 0);
  const smoothProgressRef = useRef<number>(initialAlreadyDone ? 1 : 0);
  const doneRef = useRef<boolean>(initialAlreadyDone);
  const liftedRef = useRef<boolean>(initialAlreadyDone);
  const goneRef = useRef<boolean>(initialAlreadyDone);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  const spawnBurst = (x: number, y: number, count: number, golden: boolean) => {
    const palette = golden
      ? ['#E7BE7D', '#FFF3C4', '#F4C96B', '#E46B78']
      : ['#E46B78', '#E7BE7D', '#F7A4AE', '#C5D8B1', '#E8B788'];
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.55;
      const spd = (golden ? 95 : 65) + Math.random() * (golden ? 160 : 110);
      particlesRef.current.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 65,
        size: golden ? 3.8 + Math.random() * 4.5 : 2.5 + Math.random() * 3.5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 7,
        color: palette[i % palette.length],
        life: 0,
        maxLife: 0.65 + Math.random() * 0.45,
        star: golden || i % 2 === 0,
      });
    }
    if (particlesRef.current.length > 90) {
      particlesRef.current.splice(0, particlesRef.current.length - 90);
    }
  };

  const handleStageTap = (clientX: number, clientY: number) => {
    if (liftedRef.current) return;
    const vw = window.innerWidth || 390;
    const vh = window.innerHeight || 844;
    const floorY = vh - (vw < 768 ? 82 : 94);

    // Check if user tapped the peeking Pudding Kitten surprise!
    const kittenX = vw * 0.8;
    if (
      kittenPeekRef.current > 0.45 &&
      Math.hypot(clientX - kittenX, clientY - (floorY - 26)) < 54
    ) {
      kittenBlushRef.current = 1.0;
      spawnBurst(kittenX, floorY - 38, 16, true);
      setWhisperText('KITTEN BLUSHED ✦ 24K GOLD BLESSING');
      return;
    }

    const nextCount = dropCounterRef.current + 1;
    dropCounterRef.current = nextCount;
    setDroppedCount(nextCount);

    const isGolden = nextCount % 5 === 0;
    const flavor = isGolden
      ? GOLD_MACARON_FLAVOR
      : MACARON_FLAVORS[(nextCount - 1) % MACARON_FLAVORS.length];
    const baseRadius = vw < 768 ? 22 + Math.random() * 5 : 27 + Math.random() * 6;
    const clampedX = Math.max(baseRadius + 16, Math.min(vw - baseRadius - 16, clientX));
    const spawnY = Math.min(floorY - baseRadius - 10, Math.max(76, clientY));

    macaronsRef.current.push({
      x: clampedX,
      y: spawnY,
      vx: (Math.random() - 0.5) * 90,
      vy: -85 - Math.random() * 50,
      r: isGolden ? baseRadius * 1.12 : baseRadius,
      rot: (Math.random() - 0.5) * 0.45,
      vrot: (Math.random() - 0.5) * 3.2,
      squish: 0.45,
      flavor,
      alpha: 1,
      age: 0,
    });

    if (macaronsRef.current.length > 28) {
      macaronsRef.current.shift();
    }

    spawnBurst(clampedX, spawnY, isGolden ? 16 : 8, isGolden);

    if (isGolden) {
      setWhisperText(`RARE 24K GOLD MACARON · ×${nextCount}`);
    } else if (nextCount === 6) {
      setWhisperText('PUDDING KITTEN PEEKED OUT · TAP IT ✦');
    } else if (nextCount === 1) {
      setWhisperText('SWIPE TO FLICK · STACK MORE');
    } else {
      setWhisperText(`ATELIER STACK · ×${nextCount}`);
    }
  };

  const handleStageSwipe = (clientX: number, clientY: number) => {
    if (liftedRef.current) return;
    const now = performance.now();
    const prev = lastDragPtRef.current;
    lastDragPtRef.current = { x: clientX, y: clientY, t: now };
    if (!prev) return;
    const dtMs = Math.max(8, now - prev.t);
    const dvx = ((clientX - prev.x) / dtMs) * 1000;
    const dvy = ((clientY - prev.y) / dtMs) * 1000;
    if (Math.hypot(dvx, dvy) < 160) return;

    // Magnetic pastry whisk impulse: swiping across macarons scatters & juggles them!
    for (const m of macaronsRef.current) {
      const dist = Math.hypot(m.x - clientX, m.y - clientY);
      if (dist < m.r * 3.4) {
        const falloff = 1 - dist / (m.r * 3.4);
        m.vx += dvx * 0.32 * falloff;
        m.vy += Math.min(-120, dvy * 0.28) * falloff;
        m.vrot += (dvx > 0 ? 1 : -1) * 4.2 * falloff;
        m.squish = Math.min(0.6, m.squish + 0.25 * falloff);
      }
    }
  };

  const triggerLift = () => {
    if (liftedRef.current) return;
    liftedRef.current = true;
    zeroGravityLiftRef.current = true;
    // Zero-G celebratory upward levitation of every macaron you stacked right as the curtain rises!
    for (const m of macaronsRef.current) {
      m.vy = -340 - Math.random() * 260;
      m.vrot += (Math.random() - 0.5) * 6;
    }
    document.documentElement.style.overflow = '';
    document.body.style.overflow = '';
    window.scrollTo(0, 0);
    setDisplayPct(100);
    setPhase('lifting');
    window.dispatchEvent(
      new CustomEvent('myuname:scroll-lock', { detail: { locked: false, resetTop: true } })
    );
    onReadyRef.current?.();
    window.setTimeout(() => {
      goneRef.current = true;
      setPhase('gone');
    }, 860);
  };

  useEffect(() => {
    if (initialAlreadyDone) {
      onReadyRef.current?.();
      return;
    }

    // Lock Lenis + html/body + capture-phase touchmove/wheel so mobile swipes NEVER drift Hero off y=0
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    window.scrollTo(0, 0);

    const blockScroll = (e: Event) => {
      if (!liftedRef.current) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('touchmove', blockScroll, { passive: false, capture: true });
    window.addEventListener('wheel', blockScroll, { passive: false, capture: true });

    const emitLock = () => {
      if (!liftedRef.current) {
        window.scrollTo(0, 0);
        window.dispatchEvent(
          new CustomEvent('myuname:scroll-lock', { detail: { locked: true, resetTop: true } })
        );
      }
    };
    emitLock();
    queueMicrotask(emitLock);

    preloadAllPortfolioMedia((next) => {
      setSnapshot(next);
      targetProgressRef.current = next.progress01;
      if (next.done) {
        doneRef.current = true;
      }
    });

    // Drop 1 inviting welcome macaron gently after 450ms so the tabletop feels alive right away
    const welcomeTimer = window.setTimeout(() => {
      if (dropCounterRef.current === 0 && !liftedRef.current) {
        const vw = window.innerWidth || 390;
        const vh = window.innerHeight || 844;
        macaronsRef.current.push({
          x: vw * 0.24,
          y: vh * 0.32,
          vx: 36,
          vy: 0,
          r: vw < 768 ? 24 : 28,
          rot: -0.18,
          vrot: 1.4,
          squish: 0.2,
          flavor: MACARON_FLAVORS[0],
          alpha: 1,
          age: 0,
        });
      }
    }, 450);

    let rafId = 0;
    let lastNow = performance.now();
    let finishHoldTimer: number | null = null;

    const syncCanvas = () => {
      const c = canvasRef.current;
      if (!c) return { vw: window.innerWidth || 390, vh: window.innerHeight || 844, dpr: 1 };
      const vw = c.clientWidth || window.innerWidth || 390;
      const vh = c.clientHeight || window.innerHeight || 844;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(vw * dpr);
      const targetH = Math.round(vh * dpr);
      if (c.width !== targetW || c.height !== targetH) {
        c.width = targetW;
        c.height = targetH;
      }
      return { vw, vh, dpr };
    };

    const tick = (now: number) => {
      const dt = Math.min(0.04, Math.max(0.004, (now - lastNow) / 1000));
      lastNow = now;
      const tSec = now * 0.001;

      // 1. Smooth 60fps progress interpolation
      const target = doneRef.current ? 1 : targetProgressRef.current;
      const cur = smoothProgressRef.current;
      const lambda = doneRef.current ? 14.0 : 7.5;
      let next = cur + (target - cur) * (1 - Math.exp(-lambda * dt));
      if (Math.abs(target - next) < 0.004) {
        next = target;
      }
      smoothProgressRef.current = next;

      const rounded = doneRef.current && next >= 0.994 ? 100 : Math.min(99, Math.round(next * 100));
      setDisplayPct((prev) => (prev === rounded ? prev : rounded));

      if (doneRef.current && next >= 0.994 && finishHoldTimer === null && !liftedRef.current) {
        finishHoldTimer = window.setTimeout(() => {
          document.documentElement.style.overflow = prevHtmlOverflow;
          document.body.style.overflow = prevBodyOverflow;
          triggerLift();
        }, 320);
      }

      // 2. Step & render 60fps Macaron Physics + Gold Particles + Peeking Pudding Kitten
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        const { vw, vh, dpr } = syncCanvas();
        const floorY = vh - (vw < 768 ? 82 : 94);
        const gravity = zeroGravityLiftRef.current ? -420 : 1180;

        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, vw, vh);

        const bodies = macaronsRef.current;
        for (let i = 0; i < bodies.length; i++) {
          const m = bodies[i];
          m.age += dt;
          m.vy += gravity * dt;
          m.x += m.vx * dt;
          m.y += m.vy * dt;
          m.rot += m.vrot * dt;
          m.squish *= Math.exp(-9.5 * dt);
          m.vx *= Math.exp(-0.65 * dt);
          m.vrot *= Math.exp(-1.9 * dt);

          // Left / Right walls
          const wallPad = m.r * 1.05;
          if (m.x < wallPad) {
            m.x = wallPad;
            m.vx = Math.abs(m.vx) * 0.55;
            m.vrot *= -0.5;
          } else if (m.x > vw - wallPad) {
            m.x = vw - wallPad;
            m.vx = -Math.abs(m.vx) * 0.55;
            m.vrot *= -0.5;
          }

          // Tabletop floor (resting right atop the bottom colophon hairline!)
          const floorLimit = floorY - m.r * 0.66;
          if (!zeroGravityLiftRef.current && m.y > floorLimit) {
            const impact = Math.abs(m.vy);
            m.y = floorLimit;
            if (impact > 95) {
              m.vy = -impact * 0.36;
              m.squish = Math.min(0.68, impact / 680);
              if (impact > 240) {
                spawnBurst(m.x, floorY - 2, m.flavor.isGold ? 7 : 3, Boolean(m.flavor.isGold));
              }
            } else {
              m.vy = 0;
              m.vx *= Math.exp(-7.5 * dt);
              // Gently settle upright on the pastry table
              m.rot *= Math.exp(-6.0 * dt);
              m.vrot *= 0.82;
            }
          }
        }

        // Pairwise soft-body circle collisions so macarons stack & tumble naturally!
        for (let pass = 0; pass < 2; pass++) {
          for (let i = 0; i < bodies.length; i++) {
            for (let j = i + 1; j < bodies.length; j++) {
              const a = bodies[i];
              const b = bodies[j];
              const dx = b.x - a.x;
              const dy = b.y - a.y;
              const minDist = (a.r + b.r) * 0.86;
              const distSq = dx * dx + dy * dy;
              if (distSq > 0.001 && distSq < minDist * minDist) {
                const dist = Math.sqrt(distSq);
                const nx = dx / dist;
                const ny = dy / dist;
                const overlap = (minDist - dist) * 0.5;
                a.x -= nx * overlap;
                a.y -= ny * overlap;
                b.x += nx * overlap;
                b.y += ny * overlap;

                const rvx = b.vx - a.vx;
                const rvy = b.vy - a.vy;
                const velAlongNormal = rvx * nx + rvy * ny;
                if (velAlongNormal < 0) {
                  const impulse = -1.28 * velAlongNormal * 0.5;
                  a.vx -= impulse * nx;
                  a.vy -= impulse * ny;
                  b.vx += impulse * nx;
                  b.vy += impulse * ny;
                  const impactSq = Math.min(0.45, Math.abs(velAlongNormal) / 720);
                  a.squish = Math.max(a.squish, impactSq);
                  b.squish = Math.max(b.squish, impactSq);
                }
              }
            }
          }
        }

        // Render macarons first, then draw the Peeking Pudding Kitten cleanly in front so its waving face is never covered!
        for (let i = 0; i < bodies.length; i++) {
          drawCoutureMacaron(ctx, bodies[i]);
        }

        const wantPeek = dropCounterRef.current >= 6 ? 1 : 0;
        kittenPeekRef.current +=
          (wantPeek - kittenPeekRef.current) * (1 - Math.exp(-4.5 * dt));
        kittenBlushRef.current = Math.max(0, kittenBlushRef.current - dt * 1.1);
        drawPeekingPuddingKitten(
          ctx,
          vw * 0.8,
          floorY,
          kittenPeekRef.current,
          tSec,
          kittenBlushRef.current
        );

        // Step & render 24K gold leaf / sugar sparkles
        const parts = particlesRef.current;
        for (let i = parts.length - 1; i >= 0; i--) {
          const p = parts[i];
          p.life += dt;
          if (p.life >= p.maxLife) {
            parts.splice(i, 1);
            continue;
          }
          p.vy += 320 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.rot += p.vrot * dt;
          const alpha = 1 - p.life / p.maxLife;
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          if (p.star) {
            const s = p.size;
            ctx.beginPath();
            ctx.moveTo(0, -s);
            ctx.quadraticCurveTo(0, 0, s, 0);
            ctx.quadraticCurveTo(0, 0, 0, s);
            ctx.quadraticCurveTo(0, 0, -s, 0);
            ctx.quadraticCurveTo(0, 0, 0, -s);
            ctx.fill();
          } else {
            ctx.beginPath();
            ctx.arc(0, 0, p.size * 0.55, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        ctx.restore();
      }

      if (!goneRef.current) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(welcomeTimer);
      if (finishHoldTimer !== null) {
        window.clearTimeout(finishHoldTimer);
      }
      window.removeEventListener('touchmove', blockScroll, true);
      window.removeEventListener('wheel', blockScroll, true);
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
      window.dispatchEvent(new CustomEvent('myuname:scroll-lock', { detail: { locked: false } }));
    };
  }, [initialAlreadyDone]);

  // Background-tab safety guarantee: even if rAF is throttled while tab is hidden, lift cleanly once done
  useEffect(() => {
    if (!snapshot.done || liftedRef.current) return;
    const t = window.setTimeout(() => {
      triggerLift();
    }, 650);
    return () => window.clearTimeout(t);
  }, [snapshot.done]);

  if (phase === 'gone') return null;

  const isLifting = phase === 'lifting';

  return (
    <div
      id="atelier-preloader"
      data-testid="atelier-preloader"
      data-preloader-phase={phase}
      data-preloader-percent={String(displayPct)}
      data-macaron-count={String(droppedCount)}
      role="status"
      aria-live="polite"
      aria-label={`Loading portfolio films ${displayPct}%`}
      onPointerDown={(e) => {
        lastDragPtRef.current = { x: e.clientX, y: e.clientY, t: performance.now() };
        handleStageTap(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (e.buttons > 0 || e.pointerType === 'touch') {
          handleStageSwipe(e.clientX, e.clientY);
        }
      }}
      onPointerUp={() => {
        lastDragPtRef.current = null;
      }}
      className="fixed inset-0 h-[100dvh] z-[120] flex flex-col justify-between px-[6vw] py-8 md:py-11 select-none cursor-pointer touch-none overscroll-none overflow-hidden"
      style={{
        background:
          'radial-gradient(ellipse 110% 85% at 50% 42%, #FFF9F5 0%, #F8ECE2 58%, #F2DFD1 100%)',
        transform: isLifting ? 'translate3d(0, -104%, 0)' : 'translate3d(0, 0, 0)',
        transition: 'transform 820ms cubic-bezier(0.76, 0, 0.24, 1)',
        pointerEvents: isLifting ? 'none' : 'auto',
      }}
    >
      {/* Full-Screen Frameless 60fps Interactive Macaron Physics & Peeking Kitten Canvas */}
      <canvas
        ref={canvasRef}
        data-testid="preloader-physics-canvas"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full z-10"
      />

      {/* Top Editorial Framing Bar */}
      <div
        className="relative z-20 pointer-events-none flex items-center justify-between gap-4 border-b border-[#4A342E]/12 pb-4 font-mono text-[10.5px] md:text-[11px] tracking-[0.22em] uppercase text-[#876960] transition-opacity duration-300"
        style={{ opacity: isLifting ? 0 : 1 }}
      >
        <span>MYUNAME · ATELIER 2026</span>
        <span className="tabular-nums">
          {String(snapshot.completedCount).padStart(2, '0')} /{' '}
          {String(snapshot.totalCount).padStart(2, '0')} FILMS
        </span>
      </div>

      {/* Centerpiece: Pure Editorial Fraunces Percentage Counter + Razor-Thin Progress Thread (ZERO boxy buttons!) */}
      <div
        className="relative z-20 pointer-events-none flex flex-col items-center justify-center gap-5 md:gap-7 my-auto pb-12 md:pb-16 transition-all duration-500"
        style={{
          opacity: isLifting ? 0 : 1,
          transform: isLifting ? 'translate3d(0, -28px, 0) scale(0.96)' : 'translate3d(0, 0, 0) scale(1)',
        }}
      >
        <div className="flex items-baseline justify-center leading-none">
          <span className="font-headline font-bold text-[#4A342E] text-[clamp(4.6rem,18vw,10.5rem)] tracking-[-0.045em] tabular-nums">
            {String(displayPct).padStart(2, '0')}
          </span>
          <span className="font-headline italic font-semibold text-[#E46B78] text-[clamp(2rem,6vw,4.2rem)] ml-1.5">
            %
          </span>
        </div>

        {/* Razor-Thin Champagne-Rose Progress Thread */}
        <div className="w-full max-w-[330px] md:max-w-[430px] flex flex-col gap-3">
          <div className="w-full h-[2px] bg-[#4A342E]/12 overflow-hidden rounded-full">
            <div
              className="h-full w-full origin-left will-change-transform"
              style={{
                transform: `scaleX(${Math.max(0.02, displayPct / 100).toFixed(4)})`,
                background:
                  'linear-gradient(90deg, #E46B78 0%, #F09C8B 55%, #E7BE7D 100%)',
              }}
            />
          </div>

          <div className="flex items-center justify-center font-mono text-[10px] md:text-[10.5px] tracking-[0.18em] uppercase text-[#876960] text-center">
            <span className="truncate">
              {displayPct >= 100 ? 'ALL FILMS READY' : snapshot.activeLabel}
            </span>
          </div>
        </div>

        {/* Whisper-quiet frameless editorial interaction cue — zero pill button chrome! */}
        <span className="font-mono text-[10px] md:text-[10.5px] tracking-[0.22em] uppercase text-[#876960]/78 text-center">
          {displayPct >= 100 ? 'BON APPÉTIT ✦' : whisperText}
        </span>
      </div>

      {/* Bottom Colophon Hairline (doubles as the physical pastry tabletop for stacked macarons!) */}
      <div
        className="relative z-20 pointer-events-none flex items-center justify-between gap-4 border-t border-[#4A342E]/14 pt-4 font-mono text-[10px] tracking-[0.2em] uppercase text-[#9A7D74] transition-opacity duration-300"
        style={{ opacity: isLifting ? 0 : 1 }}
      >
        <span>PARISIAN 3D PATISSERIE</span>
        <span>60FPS CINEMA ENGINE</span>
      </div>
    </div>
  );
};
