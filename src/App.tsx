import { useCallback, useRef, useState } from 'react';
import {
  SELECTED_WORKS,
  SILK_REEL_IMAGE,
  WorkItem,
} from './data/portfolioData';
import { useLusionEngine } from './hooks/useLusionEngine';
import { HeaderNav } from './components/HeaderNav';
import { Hero3DStage } from './components/Hero3DStage';
import {
  HERO_LETTERS,
  ShatteredHeroZone,
  USER_NAME,
} from './components/ShatteredHeroZone';
import { IntroAndSilkStage } from './components/IntroAndSilkStage';
import { SilkReelStage } from './components/SilkReelStage';
import { KineticGalleryZone } from './components/KineticGalleryZone';
import { FooterCollectorZone } from './components/FooterCollectorZone';
import { WorkDetailModal } from './components/WorkDetailModal';
import { ContactModal } from './components/ContactModal';

const SILK_REEL_WORK: WorkItem = {
  index: '00',
  kicker: 'FEATURED REEL · SILK',
  title: 'FLUID MOTION REEL',
  motion: 'a',
  cursorLabel: 'SILK',
  headerBgClass: 'bg-[#FFB7B2]',
  headerTextClass: 'text-[#4A342E]',
  dotClass: 'bg-[#FFE8A3] border border-[#4A342E]/20',
  kind: 'cover',
  bgHex: '#F5C4B8',
  imageSrc: SILK_REEL_IMAGE,
  imageAlt: '丝绸抽离展开全出血主视觉',
  year: '2026',
  role: 'WebGL Silk Morph & Vertex Delay',
  stack: ['Three.js 64x64 Mesh', 'Custom GLSL', 'ScrollTrigger', 'Normal Sheen'],
  summary:
    '从 FEATURED REEL // SILK 小屏平滑抽离并展开为 100vw × 100vh 全屏沉浸视界的 3D 丝绸转场实验。通过顶点对角延迟与正弦波浪隆起模拟流动织物张力。',
};

export default function App() {
  const ribbonCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const webglCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cursorRef = useRef<HTMLDivElement | null>(null);
  const binRef = useRef<HTMLDivElement | null>(null);

  const [activeZone, setActiveZone] = useState<string>('zone-hero');
  const [joltTick, setJoltTick] = useState<number>(0);

  // Modals
  const [selectedWork, setSelectedWork] = useState<WorkItem | null>(null);
  const [isContactOpen, setIsContactOpen] = useState(false);

  const handleTriggerFever = useCallback(() => {
    setJoltTick((t) => t + 1);
  }, []);

  const { scrollTo } = useLusionEngine({
    ribbonCanvasRef,
    webglCanvasRef,
    cursorRef,
    onActiveZoneChange: setActiveZone,
  });

  const handleNavigateWork = useCallback(
    (direction: 'prev' | 'next') => {
      if (!selectedWork || selectedWork.index === '00') return;
      const idx = SELECTED_WORKS.findIndex((w) => w.index === selectedWork.index);
      if (idx === -1) return;
      const nextIdx =
        direction === 'next'
          ? (idx + 1) % SELECTED_WORKS.length
          : (idx - 1 + SELECTED_WORKS.length) % SELECTED_WORKS.length;
      setSelectedWork(SELECTED_WORKS[nextIdx]);
    },
    [selectedWork]
  );

  return (
    <>
      {/* 3.5% Opacity SVG Paper Grain Noise Overlay */}
      <svg className="fixed inset-0 w-full h-full pointer-events-none z-0 opacity-[0.035]" aria-hidden="true">
        <filter id="neo-paper-noise">
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="3" stitchTiles="stitch" />
        </filter>
        <rect width="100%" height="100%" filter="url(#neo-paper-noise)" />
      </svg>

      {/* Three.js 3D Twisted Scroll-Driven Ribbon Background Canvas */}
      <canvas
        id="ribbon-webgl-canvas"
        ref={ribbonCanvasRef}
        className="fixed inset-0 w-screen h-screen pointer-events-none z-0"
        aria-hidden="true"
      />

      {/* Three.js + GLSL Curved Soft-Tape & Silk Takeover WebGL Overlay */}
      <canvas
        id="lusion-webgl-canvas"
        ref={webglCanvasRef}
        className="fixed inset-0 w-screen h-screen pointer-events-none z-20"
        aria-hidden="true"
      />

      {/* Unified Hero 3D Macaron Sculpture + Extruded MYUNAME Letters Stage */}
      <Hero3DStage
        userName={USER_NAME}
        joltTick={joltTick}
      />

      {/* Custom Lusion-Style Interactive Cursor */}
      <div id="lusion-cursor" ref={cursorRef} aria-hidden="true" />

      <HeaderNav
        activeZone={activeZone}
        onTriggerFever={handleTriggerFever}
        onScrollTo={scrollTo}
      />

      <main id="top" className="relative overflow-x-clip">
        {/* Subtle Zone 02 Left-Loop Ribbon (SVG Fallback when WebGL unavailable) */}
        <svg
          id="narrative-lines-svg"
          className="absolute inset-0 w-full h-full pointer-events-none z-0"
          viewBox="0 0 1440 3600"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="ribbon-pink-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FF8E9B" />
              <stop offset="55%" stopColor="#FFB7B2" />
              <stop offset="100%" stopColor="#FFD8A8" />
            </linearGradient>
          </defs>

          <path
            className="scroll-draw-path"
            d="M 160 880 C 380 1040, 440 1280, 220 1360 C 40 1430, 80 1200, 320 1240 C 520 1275, 420 1560, 200 1760"
            fill="none"
            stroke="url(#ribbon-pink-grad)"
            strokeWidth="20"
            strokeLinecap="round"
            opacity="0.45"
          />
        </svg>

        <ShatteredHeroZone userName={USER_NAME} />

        <IntroAndSilkStage onOpenSilkModal={() => setSelectedWork(SILK_REEL_WORK)} />

        <SilkReelStage onOpenSilkModal={() => setSelectedWork(SILK_REEL_WORK)} />

        <KineticGalleryZone onSelectWork={setSelectedWork} />

        <FooterCollectorZone
          userName={USER_NAME}
          letters={HERO_LETTERS}
          binRef={binRef}
          onOpenContact={() => setIsContactOpen(true)}
        />
      </main>

      <WorkDetailModal
        work={selectedWork}
        onClose={() => setSelectedWork(null)}
        onNavigate={selectedWork && selectedWork.index !== '00' ? handleNavigateWork : undefined}
      />

      <ContactModal isOpen={isContactOpen} onClose={() => setIsContactOpen(false)} />
    </>
  );
}
