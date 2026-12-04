import React, { useCallback, useEffect, useRef, useState } from 'react';
import { WorkItem } from '../data/portfolioData';
import {
  computeOvenTempC,
  createJellyRing,
  JellyNode,
  OvenPreheatState,
  pokeJellyRing,
  stepJellyRing,
  VitrineToyKind,
} from '../utils/vitrineLab';

interface SparkleParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  size: number;
  color: string;
}

const JellyMochiToy: React.FC<{ expanded?: boolean }> = ({ expanded = false }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const nodesRef = useRef<JellyNode[]>(createJellyRing(28));
  const sparklesRef = useRef<SparkleParticle[]>([]);
  const lastPointerAngleRef = useRef<number | null>(null);
  const lastPokeTsRef = useRef<number>(0);
  const visibleRef = useRef<boolean>(true);
  const [pokeCount, setPokeCount] = useState<number>(0);

  const spawnSparkles = useCallback((x: number, y: number, count: number) => {
    const palette = ['#FFF8F3', '#FFE8A3', '#FFB7B2', '#FFFFFF'];
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 28 + Math.random() * 82;
      sparklesRef.current.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 24,
        life: 1,
        size: 2 + Math.random() * 3.2,
        color: palette[i % palette.length],
      });
    }
    if (sparklesRef.current.length > 48) {
      sparklesRef.current.splice(0, sparklesRef.current.length - 48);
    }
  }, []);

  const triggerPoke = useCallback(
    (clientX: number, clientY: number, strong: boolean) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const lx = clientX - rect.left;
      const ly = clientY - rect.top;
      const cx = rect.width * 0.5;
      const cy = rect.height * 0.5;
      const dx = lx - cx;
      const dy = ly - cy;
      const dist = Math.hypot(dx, dy);
      const baseR = Math.min(rect.width, rect.height) * (expanded ? 0.31 : 0.32);

      if (!strong && dist > baseR * 1.45) {
        lastPointerAngleRef.current = null;
        return;
      }

      const angle = Math.atan2(dy, dx);
      const now = performance.now();
      if (!strong) {
        if (now - lastPokeTsRef.current < 48) return;
        const prevAngle = lastPointerAngleRef.current;
        if (prevAngle !== null && Math.abs(angle - prevAngle) < 0.06) return;
        lastPointerAngleRef.current = angle;
      }
      lastPokeTsRef.current = now;

      pokeJellyRing(nodesRef.current, angle, strong ? -155 : -54);
      spawnSparkles(lx, ly, strong ? 10 : 3);
      if (strong) {
        setPokeCount((c) => c + 1);
      }
    },
    [expanded, spawnSparkles]
  );

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();
    let width = 0;
    let height = 0;
    let dpr = 1;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const io = new IntersectionObserver(
      (entries) => {
        visibleRef.current = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    io.observe(container);

    // Gentle initial welcome wobble so it feels alive immediately
    pokeJellyRing(nodesRef.current, -Math.PI * 0.35, -70);

    const draw = (now: number) => {
      rafId = window.requestAnimationFrame(draw);
      if (!visibleRef.current) {
        lastTime = now;
        return;
      }

      const dt = Math.min(0.032, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;
      stepJellyRing(nodesRef.current, dt);

      ctx.clearRect(0, 0, width, height);

      const cx = width * 0.5;
      const cy = height * 0.52;
      const baseR = Math.min(width, height) * (expanded ? 0.3 : 0.31);

      // Soft warm ceramic studio backdrop glow
      const bgGrad = ctx.createRadialGradient(cx, cy - baseR * 0.25, baseR * 0.1, cx, cy, Math.max(width, height) * 0.72);
      bgGrad.addColorStop(0, '#FFFDFB');
      bgGrad.addColorStop(0.55, '#FFF1E8');
      bgGrad.addColorStop(1, '#F8E0D4');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Porcelain patisserie saucer under jelly
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy + baseR * 0.74, baseR * 1.18, baseR * 0.28, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFCF9';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(238, 216, 204, 0.95)';
      ctx.stroke();

      // Inner saucer ring & soft jelly contact shadow
      ctx.beginPath();
      ctx.ellipse(cx, cy + baseR * 0.72, baseR * 0.84, baseR * 0.17, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(228, 107, 120, 0.16)';
      ctx.fill();
      ctx.restore();

      // Compute smooth closed spline points from coupled spring nodes
      const nodes = nodesRef.current;
      const n = nodes.length;
      const breath = Math.sin(now * 0.0022) * 2.2;
      const pts: Array<{ x: number; y: number }> = new Array(n);
      for (let i = 0; i < n; i++) {
        const node = nodes[i];
        const r = baseR + node.radiusOffset + breath * Math.cos(node.angle * 2);
        // Slightly squished mochi proportions (wider than tall)
        const px = cx + Math.cos(node.angle) * r * 1.1;
        const py = cy + Math.sin(node.angle) * r * 0.88;
        pts[i] = { x: px, y: py };
      }

      const traceJellyPath = () => {
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const curr = pts[i];
          const next = pts[(i + 1) % n];
          const midX = (curr.x + next.x) * 0.5;
          const midY = (curr.y + next.y) * 0.5;
          if (i === 0) {
            const prev = pts[n - 1];
            ctx.moveTo((prev.x + curr.x) * 0.5, (prev.y + curr.y) * 0.5);
          }
          ctx.quadraticCurveTo(curr.x, curr.y, midX, midY);
        }
        ctx.closePath();
      };

      // Main translucent strawberry jelly body
      traceJellyPath();
      const jellyGrad = ctx.createRadialGradient(
        cx - baseR * 0.34,
        cy - baseR * 0.36,
        baseR * 0.08,
        cx,
        cy + baseR * 0.15,
        baseR * 1.25
      );
      jellyGrad.addColorStop(0, '#FFD4DA');
      jellyGrad.addColorStop(0.28, '#FF9AA8');
      jellyGrad.addColorStop(0.72, '#E46B78');
      jellyGrad.addColorStop(1, '#C44B59');
      ctx.fillStyle = jellyGrad;
      ctx.fill();

      // Soft warm subsurface rim bounce
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = 'rgba(255, 248, 243, 0.72)';
      ctx.stroke();

      // Inner translucent syrup core glow
      ctx.save();
      traceJellyPath();
      ctx.clip();

      const coreGrad = ctx.createRadialGradient(
        cx + baseR * 0.14,
        cy + baseR * 0.32,
        baseR * 0.05,
        cx + baseR * 0.1,
        cy + baseR * 0.3,
        baseR * 0.75
      );
      coreGrad.addColorStop(0, 'rgba(255, 232, 163, 0.45)');
      coreGrad.addColorStop(1, 'rgba(255, 232, 163, 0)');
      ctx.fillStyle = coreGrad;
      ctx.fillRect(cx - baseR * 1.5, cy - baseR * 1.5, baseR * 3, baseR * 3);

      // Glossy crescent specular highlight
      ctx.beginPath();
      ctx.ellipse(
        cx - baseR * 0.36,
        cy - baseR * 0.34,
        baseR * 0.28,
        baseR * 0.13,
        -0.55,
        0,
        Math.PI * 2
      );
      ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx - baseR * 0.1, cy - baseR * 0.48, baseR * 0.055, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.fill();

      // Tiny powdered pistachio + cream topper dot at crown
      const topNode = pts[Math.round(n * 0.75) % n];
      ctx.beginPath();
      ctx.arc(topNode.x, topNode.y + baseR * 0.12, baseR * 0.09, 0, Math.PI * 2);
      ctx.fillStyle = '#FFF8F3';
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(
        topNode.x + baseR * 0.1,
        topNode.y + baseR * 0.05,
        baseR * 0.12,
        baseR * 0.055,
        -0.4,
        0,
        Math.PI * 2
      );
      ctx.fillStyle = '#9BC29A';
      ctx.fill();
      ctx.restore();

      // Update & render sugar sparkle particles
      const sparkles = sparklesRef.current;
      for (let i = sparkles.length - 1; i >= 0; i--) {
        const s = sparkles[i];
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vy += 120 * dt;
        s.life -= dt * 1.75;
        if (s.life <= 0) {
          sparkles.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, s.life);
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size * s.life, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    };

    rafId = window.requestAnimationFrame(draw);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
    };
  }, [expanded]);

  return (
    <div
      ref={containerRef}
      data-testid="vitrine-toy-jelly"
      className="relative w-full h-full select-none touch-none cursor-pointer"
      onPointerMove={(e) => triggerPoke(e.clientX, e.clientY, false)}
      onPointerDown={(e) => {
        e.stopPropagation();
        triggerPoke(e.clientX, e.clientY, true);
      }}
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
      <div className="pointer-events-none absolute left-4 bottom-3.5 right-4 flex items-center justify-between text-[11px] font-mono tracking-wider text-[#876960]">
        <span>POKE OR SWIPE THE JELLY</span>
        {pokeCount > 0 && <span className="text-[#C94F5D] font-bold">×{pokeCount} WOBBLES</span>}
      </div>
    </div>
  );
};

interface SilkGust {
  x: number;
  y: number;
  age: number;
  strength: number;
}

const SILK_RIBBONS = [
  { color: '#E46B78', sheen: '#FFD8DE', amp: 15, freq: 0.011, speed: 1.05, yRatio: 0.24, width: 18 },
  { color: '#FFB7B2', sheen: '#FFF1EE', amp: 18, freq: 0.0095, speed: 0.85, yRatio: 0.34, width: 22 },
  { color: '#FFD5B8', sheen: '#FFF7EE', amp: 16, freq: 0.012, speed: 1.18, yRatio: 0.45, width: 20 },
  { color: '#FFE8A3', sheen: '#FFFDF2', amp: 14, freq: 0.0105, speed: 0.92, yRatio: 0.56, width: 18 },
  { color: '#E46B78', sheen: '#FFC7CE', amp: 19, freq: 0.0085, speed: 0.78, yRatio: 0.66, width: 24 },
  { color: '#D6EAD5', sheen: '#F5FBF4', amp: 13, freq: 0.0115, speed: 1.1, yRatio: 0.76, width: 16 },
];

const SilkLoomToy: React.FC<{ expanded?: boolean }> = ({ expanded = false }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef<{ x: number; y: number; active: boolean }>({ x: 0.5, y: 0.5, active: false });
  const gustsRef = useRef<SilkGust[]>([]);
  const visibleRef = useRef<boolean>(true);
  const [gustCount, setGustCount] = useState(0);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;
    let lastTime = performance.now();

    const resize = () => {
      const rect = container.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const io = new IntersectionObserver(
      (entries) => {
        visibleRef.current = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    io.observe(container);

    const render = (now: number) => {
      rafId = window.requestAnimationFrame(render);
      if (!visibleRef.current) {
        lastTime = now;
        return;
      }

      const dt = Math.min(0.032, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;
      const t = now * 0.001;

      const bgGrad = ctx.createRadialGradient(width * 0.5, height * 0.42, 20, width * 0.5, height * 0.5, width * 0.8);
      bgGrad.addColorStop(0, '#492B24');
      bgGrad.addColorStop(1, '#241410');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Decay gusts
      const gusts = gustsRef.current;
      for (let i = gusts.length - 1; i >= 0; i--) {
        gusts[i].age += dt;
        if (gusts[i].age > 1.8) gusts.splice(i, 1);
      }

      const ptr = pointerRef.current;
      const px = ptr.x * width;
      const py = ptr.y * height;
      const stepX = expanded ? 14 : 16;

      SILK_RIBBONS.forEach((ribbon, rIdx) => {
        const baseY = ribbon.yRatio * height;
        const pts: Array<{ x: number; y: number }> = [];

        for (let x = -stepX; x <= width + stepX; x += stepX) {
          let y =
            baseY +
            Math.sin(x * ribbon.freq + t * ribbon.speed + rIdx * 1.1) * ribbon.amp +
            Math.cos(x * ribbon.freq * 0.55 - t * ribbon.speed * 0.7 + rIdx) * (ribbon.amp * 0.42);

          if (ptr.active) {
            const dx = x - px;
            const dy = baseY - py;
            const distSq = dx * dx + dy * dy;
            const radius = expanded ? 190 : 145;
            const influence = Math.exp(-distSq / (radius * radius));
            const pushDir = dy >= 0 ? 1 : -1;
            y += pushDir * influence * 34 + Math.sin(dx * 0.045 - t * 5) * influence * 8;
          }

          for (let g = 0; g < gusts.length; g++) {
            const gust = gusts[g];
            const dist = Math.hypot(x - gust.x, baseY - gust.y);
            const waveFront = gust.age * 280;
            const band = Math.exp(-Math.pow((dist - waveFront) / 56, 2));
            const fade = Math.max(0, 1 - gust.age / 1.8);
            y += Math.sin((dist - waveFront) * 0.07) * band * fade * gust.strength;
          }

          pts.push({ x, y });
        }

        // Satin ribbon body
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) {
          ctx.lineTo(pts[i].x, pts[i].y);
        }
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.lineWidth = expanded ? ribbon.width * 1.15 : ribbon.width;
        ctx.strokeStyle = ribbon.color;
        ctx.globalAlpha = 0.86;
        ctx.stroke();

        // Top specular satin thread highlight
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y - ribbon.width * 0.24);
        for (let i = 1; i < pts.length; i++) {
          ctx.lineTo(pts[i].x, pts[i].y - ribbon.width * 0.24);
        }
        ctx.lineWidth = Math.max(2, ribbon.width * 0.18);
        ctx.strokeStyle = ribbon.sheen;
        ctx.globalAlpha = 0.65;
        ctx.stroke();
        ctx.restore();
      });
    };

    rafId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
    };
  }, [expanded]);

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    pointerRef.current = {
      x: (e.clientX - rect.left) / Math.max(1, rect.width),
      y: (e.clientY - rect.top) / Math.max(1, rect.height),
      active: true,
    };
  };

  const handleClick = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    gustsRef.current.push({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      age: 0,
      strength: 34,
    });
    if (gustsRef.current.length > 6) gustsRef.current.shift();
    setGustCount((c) => c + 1);
  };

  return (
    <div
      ref={containerRef}
      data-testid="vitrine-toy-silk"
      className="relative w-full h-full select-none touch-none cursor-crosshair"
      onPointerMove={handleMove}
      onPointerLeave={() => {
        pointerRef.current.active = false;
      }}
      onPointerDown={handleClick}
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
      <div className="pointer-events-none absolute left-4 bottom-3.5 right-4 flex items-center justify-between text-[11px] font-mono tracking-wider text-[#FFD5B8]/85">
        <span>GLIDE TO WEAVE · CLICK FOR WIND</span>
        {gustCount > 0 && <span className="text-[#FFE8A3] font-bold">×{gustCount} GUSTS</span>}
      </div>
    </div>
  );
};

interface MacaronKey {
  id: string;
  note: string;
  solfege: string;
  flavor: string;
  freq: number;
  shell: string;
  shellShadow: string;
  cream: string;
}

const MACARON_KEYS: MacaronKey[] = [
  { id: 'c5', note: 'C5', solfege: 'Do', flavor: '草莓', freq: 523.25, shell: '#FFB7B2', shellShadow: '#E8928C', cream: '#FFF8F3' },
  { id: 'd5', note: 'D5', solfege: 'Re', flavor: '蜜桃', freq: 587.33, shell: '#FFD5B8', shellShadow: '#E9B18A', cream: '#FFFBF6' },
  { id: 'e5', note: 'E5', solfege: 'Mi', flavor: '香草', freq: 659.25, shell: '#FFE8A3', shellShadow: '#E5C66D', cream: '#FFFDF8' },
  { id: 'g5', note: 'G5', solfege: 'Sol', flavor: '开心果', freq: 783.99, shell: '#D6EAD5', shellShadow: '#A9CFA8', cream: '#FFF9F3' },
  { id: 'a5', note: 'A5', solfege: 'La', flavor: '覆盆子', freq: 880.0, shell: '#E46B78', shellShadow: '#C24D5A', cream: '#FFE8EE' },
];

const MacaronSynthToy: React.FC<{ expanded?: boolean }> = ({ expanded = false }) => {
  const audioCtxRef = useRef<AudioContext | null>(null);
  const [pressedId, setPressedId] = useState<string | null>(null);
  const [lastPlayed, setLastPlayed] = useState<MacaronKey | null>(null);
  const [playSequence, setPlaySequence] = useState<string[]>([]);

  const playNote = useCallback((key: MacaronKey) => {
    setPressedId(key.id);
    setLastPlayed(key);
    setPlaySequence((prev) => [...prev.slice(-5), key.note]);
    window.setTimeout(() => {
      setPressedId((curr) => (curr === key.id ? null : curr));
    }, 240);

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }

      const now = ctx.currentTime;
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.001, now);
      master.gain.exponentialRampToValueAtTime(0.22, now + 0.015);
      master.gain.exponentialRampToValueAtTime(0.0008, now + 0.72);
      master.connect(ctx.destination);

      // Warm Rhodes / marimba fundamental + gentle 2nd harmonic
      const osc1 = ctx.createOscillator();
      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(key.freq, now);
      osc1.connect(master);

      const overtoneGain = ctx.createGain();
      overtoneGain.gain.setValueAtTime(0.08, now);
      overtoneGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.32);
      overtoneGain.connect(master);

      const osc2 = ctx.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(key.freq * 2, now);
      osc2.connect(overtoneGain);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.76);
      osc2.stop(now + 0.36);
    } catch {
      // AudioContext unavailable in restricted headless environments — visual feedback still works
    }
  }, []);

  return (
    <div
      data-testid="vitrine-toy-macaron"
      className="relative w-full h-full flex flex-col items-center justify-between px-4 sm:px-6 py-5 bg-gradient-to-b from-[#FFFDF9] via-[#FFF6EE] to-[#F9E7DB] select-none"
    >
      {/* Top melody echo line */}
      <div className="w-full flex items-center justify-between text-[11px] font-mono tracking-wider text-[#876960]">
        <span>PENTATONIC PATISSERIE PAD</span>
        <span className="text-[#C94F5D] font-bold">
          {lastPlayed ? `♪ ${lastPlayed.note} · ${lastPlayed.flavor}` : 'TAP ANY MACARON'}
        </span>
      </div>

      {/* 5 Tactile Sculpted Macaron Buttons */}
      <div className="w-full flex items-end justify-center gap-2.5 sm:gap-4 my-auto">
        {MACARON_KEYS.map((key) => {
          const isPressed = pressedId === key.id;
          return (
            <button
              key={key.id}
              type="button"
              aria-label={`弹奏 ${key.flavor} 马卡龙音符 ${key.note}`}
              onClick={(e) => {
                e.stopPropagation();
                playNote(key);
              }}
              className="group relative flex flex-col items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46B78] rounded-2xl p-1 cursor-pointer"
            >
              {/* Expanding chime halo */}
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute -top-3 w-12 h-12 rounded-full border-2 border-[#E46B78]/45 transition-all duration-300 ${
                  isPressed ? 'opacity-100 scale-125' : 'opacity-0 scale-75'
                }`}
              />

              {/* Sculpted Macaron Body */}
              <div
                className={`relative flex flex-col items-center transition-transform duration-150 ease-out ${
                  isPressed
                    ? 'translate-y-2 scale-y-90 scale-x-105'
                    : 'group-hover:-translate-y-1.5'
                }`}
              >
                {/* Top domed shell */}
                <div
                  className={`${
                    expanded ? 'w-14 sm:w-16 h-7 sm:h-8' : 'w-11 sm:w-13 h-6'
                  } rounded-t-full border border-[#4A342E]/15 relative overflow-hidden`}
                  style={{
                    backgroundColor: key.shell,
                    boxShadow: `inset 0 -3px 0 ${key.shellShadow}`,
                  }}
                >
                  <div className="absolute top-1.5 left-2.5 w-4 h-1.5 rounded-full bg-white/55" />
                </div>

                {/* Cream ganache center */}
                <div
                  className={`${
                    expanded ? 'w-13 sm:w-15 h-2.5' : 'w-10 sm:w-12 h-2'
                  } rounded-full border-x border-[#4A342E]/10 -my-0.5 z-10`}
                  style={{ backgroundColor: key.cream }}
                />

                {/* Bottom shell */}
                <div
                  className={`${
                    expanded ? 'w-14 sm:w-16 h-5 sm:h-6' : 'w-11 sm:w-13 h-4.5'
                  } rounded-b-[14px] rounded-t-[4px] border border-[#4A342E]/15`}
                  style={{
                    backgroundColor: key.shell,
                    boxShadow: `0 6px 12px -4px rgba(74, 52, 46, 0.2), inset 0 -3px 0 ${key.shellShadow}`,
                  }}
                />
              </div>

              <span className="mt-2.5 font-mono text-[11px] font-bold text-[#4A342E] tracking-wider">
                {key.note}
              </span>
              <span className="font-body text-[10px] text-[#876960]">{key.solfege}</span>
            </button>
          );
        })}
      </div>

      {/* Bottom played notes trail */}
      <div className="w-full flex items-center justify-between border-t border-[#EED8CC] pt-2.5 text-[11px] font-mono text-[#876960]">
        <span>C MAJOR PENTATONIC</span>
        <span className="tabular-nums text-[#4A342E]">
          {playSequence.length > 0 ? playSequence.join(' · ') : 'C5 · D5 · E5 · G5 · A5'}
        </span>
      </div>
    </div>
  );
};

const CARAMEL_LINES = ['SWEET', 'CRAFT'];

const CaramelTypeToy: React.FC<{ expanded?: boolean }> = ({ expanded = false }) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const letterRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const [pointer, setPointer] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });
  const [waveTick, setWaveTick] = useState<number>(0);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setPointer({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      active: true,
    });
  };

  let globalIdx = 0;

  return (
    <div
      ref={stageRef}
      data-testid="vitrine-toy-type"
      onPointerMove={handlePointerMove}
      onPointerLeave={() => setPointer((p) => ({ ...p, active: false }))}
      onPointerDown={(e) => {
        e.stopPropagation();
        setWaveTick((w) => w + 1);
      }}
      className="relative w-full h-full flex flex-col items-center justify-between px-5 py-5 bg-[#FFF9F2] select-none overflow-hidden cursor-pointer"
      style={{
        backgroundImage:
          'radial-gradient(rgba(135, 105, 96, 0.16) 1px, transparent 1px)',
        backgroundSize: '18px 18px',
      }}
    >
      <div className="w-full flex items-center justify-between text-[11px] font-mono tracking-wider text-[#876960]">
        <span>FRAUNCES ELASTIC FIELD</span>
        <span className="text-[#C94F5D] font-bold">
          {pointer.active ? 'PULLING CARAMEL' : 'HOVER OR CLICK'}
        </span>
      </div>

      <div className="my-auto flex flex-col items-center justify-center gap-1 leading-none">
        {CARAMEL_LINES.map((word) => (
          <div key={word} className="flex items-center justify-center gap-0.5 sm:gap-1">
            {Array.from(word).map((ch) => {
              const idx = globalIdx++;
              let proximity = 0;
              let dxNorm = 0;

              const el = letterRefs.current[idx];
              const stage = stageRef.current;
              if (pointer.active && el && stage) {
                const sRect = stage.getBoundingClientRect();
                const lRect = el.getBoundingClientRect();
                const cx = lRect.left - sRect.left + lRect.width * 0.5;
                const cy = lRect.top - sRect.top + lRect.height * 0.5;
                const dx = pointer.x - cx;
                const dy = pointer.y - cy;
                const dist = Math.hypot(dx, dy);
                const radius = expanded ? 145 : 115;
                proximity = Math.exp(-(dist * dist) / (radius * radius));
                dxNorm = Math.max(-1, Math.min(1, dx / radius));
              }

              const waveBounce = waveTick > 0 ? Math.sin(waveTick * 1.9 + idx * 0.65) * 4 : 0;
              const scaleY = 1 + proximity * 0.42;
              const scaleX = 1 - proximity * 0.08;
              const rotateDeg = dxNorm * proximity * 14;
              const liftY = -proximity * 14 + waveBounce;

              return (
                <span
                  key={`${word}-${idx}`}
                  ref={(node) => {
                    letterRefs.current[idx] = node;
                  }}
                  className={`font-headline inline-block will-change-transform ${
                    expanded ? 'text-[58px] sm:text-[74px]' : 'text-[46px] sm:text-[58px]'
                  }`}
                  style={{
                    color: proximity > 0.35 ? '#E46B78' : '#4A342E',
                    transform: `translate3d(0, ${liftY.toFixed(1)}px, 0) scale(${scaleX.toFixed(3)}, ${scaleY.toFixed(3)}) rotate(${rotateDeg.toFixed(1)}deg)`,
                    transition: pointer.active
                      ? 'transform 110ms cubic-bezier(0.22, 1, 0.36, 1), color 140ms ease'
                      : 'transform 520ms cubic-bezier(0.2, 1.35, 0.36, 1), color 260ms ease',
                  }}
                >
                  {ch}
                </span>
              );
            })}
          </div>
        ))}
      </div>

      <div className="w-full flex items-center justify-between text-[11px] font-mono tracking-wider text-[#876960]">
        <span>PROXIMITY SPRING · 10 GLYPHS</span>
        <span className="tabular-nums">{waveTick > 0 ? `WAVE #${waveTick}` : 'CLICK TO BOUNCE'}</span>
      </div>
    </div>
  );
};

export const VitrineToyStage: React.FC<{
  toyKind: VitrineToyKind;
  expanded?: boolean;
}> = ({ toyKind, expanded = false }) => {
  switch (toyKind) {
    case 'jelly':
      return <JellyMochiToy expanded={expanded} />;
    case 'silk-loom':
      return <SilkLoomToy expanded={expanded} />;
    case 'macaron-synth':
      return <MacaronSynthToy expanded={expanded} />;
    case 'type-elastic':
      return <CaramelTypeToy expanded={expanded} />;
  }
};

interface OvenTeaserStageProps {
  work: WorkItem;
  preheatState: OvenPreheatState;
  onNudge: () => void;
  expanded?: boolean;
}

export const OvenTeaserStage: React.FC<OvenTeaserStageProps> = ({
  work,
  preheatState,
  onNudge,
  expanded = false,
}) => {
  const [justNudged, setJustNudged] = useState(false);
  const progress = work.bakeProgress ?? 50;
  const baseTemp = work.baseTempC ?? 170;
  const totalNudges = (work.baseNudges ?? 0) + preheatState.nudges;
  const currentTemp = computeOvenTempC(baseTemp, preheatState.nudges);
  const isOpenSlot = work.index === '06' || work.kicker.includes('OPEN');

  const handleNudgeClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    onNudge();
    setJustNudged(true);
    window.setTimeout(() => setJustNudged(false), 380);
  };

  return (
    <div
      data-testid={`vitrine-oven-${work.index}`}
      className="relative w-full h-full flex flex-col justify-between p-5 sm:p-6 overflow-hidden select-none"
      style={{
        background:
          'radial-gradient(circle at 50% 34%, rgba(255, 253, 250, 0.96) 0%, rgba(251, 241, 234, 0.92) 58%, rgba(243, 224, 212, 0.9) 100%)',
      }}
    >
      {/* Frosted glass top reflection band */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-10 -left-10 right-10 h-28 rotate-[-8deg] bg-white/40 blur-xl"
      />

      {/* Top temperature & status strip */}
      <div className="relative z-10 flex items-center justify-between gap-2 text-[11px] font-mono tracking-wider text-[#876960]">
        <span className="font-bold text-[#4A342E]">{work.statusLabel}</span>
        <span className="tabular-nums font-bold text-[#C94F5D]">{currentTemp}°C</span>
      </div>

      {/* Center Frosted Cloche Preview + Subtle Rising Steam */}
      <div className="relative z-10 my-auto flex flex-col items-center justify-center py-2">
        {/* Subtle rising steam wisps */}
        <svg
          aria-hidden="true"
          viewBox="0 0 80 28"
          className="w-16 h-6 mb-1 text-[#C94F5D]/35 motion-safe:animate-pulse"
          fill="none"
        >
          <path d="M22 24 C 19 17, 25 11, 22 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <path d="M40 26 C 37 18, 43 11, 40 2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <path d="M58 24 C 55 17, 61 11, 58 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>

        {isOpenSlot ? (
          <div
            className={`${
              expanded ? 'w-32 h-32' : 'w-26 h-26'
            } rounded-full border-2 border-dashed border-[#C9A89B] bg-[#FFF8F3]/65 backdrop-blur-sm flex flex-col items-center justify-center text-center px-3`}
          >
            <span className="font-headline text-3xl text-[#C94F5D] leading-none">+</span>
            <span className="mt-1 font-mono text-[10px] tracking-widest text-[#876960]">OPEN SLOT</span>
          </div>
        ) : (
          <div
            className={`${
              expanded ? 'w-32 h-32' : 'w-26 h-26'
            } rounded-full border-2 border-dashed border-[#E46B78]/45 flex items-center justify-center p-2.5`}
          >
            <div
              className="w-full h-full rounded-full relative overflow-hidden border border-white/80"
              style={{
                background:
                  'radial-gradient(circle at 32% 28%, #FFFDFB 0%, #FFD6CC 38%, #E46B78 100%)',
                filter: 'blur(0.4px)',
              }}
            >
              <div className="absolute top-3 left-4 w-6 h-3 rounded-full bg-white/70 rotate-[-25deg]" />
            </div>
          </div>
        )}

        <p className="mt-3 font-body text-xs text-[#876960] text-center max-w-[26ch] leading-relaxed">
          {isOpenSlot
            ? '故意留空的玻璃橱窗，等待下一件让我兴奋的创作。'
            : '正在调教糖霜次表面光泽，烤好后会直接开放实时试玩。'}
        </p>
      </div>

      {/* Bottom Oven Bake Progress + Interactive Pre-heat Nudge Button */}
      <div className="relative z-10 flex flex-col gap-2.5">
        <div className="w-full h-1.5 rounded-full bg-[#EED8CC] overflow-hidden">
          <div
            className="h-full rounded-full bg-[#E46B78] transition-all duration-500"
            style={{ width: `${Math.min(100, progress + preheatState.nudges * 2)}%` }}
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[11px] text-[#876960] tabular-nums">
            {totalNudges} 位访客已催更
          </span>
          <button
            type="button"
            onClick={handleNudgeClick}
            aria-label={`为 ${work.title} 升温催更`}
            className={`px-3.5 py-1.5 rounded-full font-mono text-[11px] font-bold tracking-wider border-2 border-[#4A342E]/15 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46B78] ${
              justNudged
                ? 'scale-105 bg-[#E46B78] text-[#FFF8F3]'
                : preheatState.userNudged
                  ? 'bg-[#FFE8A3] text-[#4A342E] hover:bg-[#FFD5B8]'
                  : 'bg-[#FFFCF9] text-[#4A342E] hover:bg-[#FFE8A3]'
            }`}
          >
            {justNudged ? '升温 +3°C!' : preheatState.userNudged ? '继续升温 +1' : '帮我升温 +1'}
          </button>
        </div>
      </div>
    </div>
  );
};
