import { useCallback, useRef, useState } from 'react';
import {
  SELECTED_WORKS,
  WorkItem,
} from './data/portfolioData';
import {
  applyOvenPreheatNudge,
  OvenPreheatState,
  parseStoredPreheatMap,
} from './utils/vitrineLab';
import { useLusionEngine } from './hooks/useLusionEngine';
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

const PREHEAT_STORAGE_KEY = 'myuname_vitrine_preheat_v1';

const KINETIC_INTRO_WORK: WorkItem = {
  index: '00',
  kicker: 'PERSONAL MANIFESTO · 01',
  discipline: 'Kinetic Type / WebGL Silk',
  title: 'ATTITUDE IN MOTION',
  subtitleCn: '12 秒个人态度文字动态介绍',
  motion: 'a',
  cursorLabel: 'PLAY',
  headerBgClass: 'bg-[#FFB7B2]',
  headerTextClass: 'text-[#4A342E]',
  dotClass: 'bg-[#FFE8A3] border border-[#4A342E]/20',
  status: 'live',
  statusLabel: 'PERSONAL REEL',
  kind: 'kinetic-reel',
  bgHex: '#341F1A',
  imageAlt: 'MYUNAME 12 秒个人态度文字动态介绍',
  year: '2026',
  role: 'Kinetic Typography · 32×32 Silk',
  stack: ['Canvas2D Motion', 'Fraunces Display', 'Three.js 32×32 Silk', 'Web Audio 120 BPM'],
  summary:
    '一段 12 秒 6 幕节奏感实时渲染的个人态度文字介绍：从第二屏小窗抽离，经 32×32 WebGL 丝绸画布无缝展开到第三屏全幅影院。',
};

export default function App() {
  const ribbonCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const silkCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cursorRef = useRef<HTMLDivElement | null>(null);
  const binRef = useRef<HTMLDivElement | null>(null);

  // Full-bleed theater takeover state (with card-origin FLIP rect & filmstrip direction)
  const [selectedWork, setSelectedWork] = useState<WorkItem | null>(null);
  const [theaterOriginRect, setTheaterOriginRect] = useState<DOMRect | null>(null);
  const [theaterSlideDir, setTheaterSlideDir] = useState<'open' | 'next' | 'prev'>('open');
  const [isContactOpen, setIsContactOpen] = useState(false);

  const handleOpenWork = useCallback((work: WorkItem, originRect?: DOMRect) => {
    setTheaterOriginRect(originRect ?? null);
    setTheaterSlideDir('open');
    setSelectedWork(work);
  }, []);

  const handleCloseWork = useCallback(() => {
    setSelectedWork(null);
    setTheaterOriginRect(null);
  }, []);

  // Shared "In the Oven" pre-heat nudges persisted locally
  const [preheatMap, setPreheatMap] = useState<Record<string, OvenPreheatState>>(() => {
    try {
      return parseStoredPreheatMap(window.localStorage.getItem(PREHEAT_STORAGE_KEY));
    } catch {
      return {};
    }
  });

  const handleNudgeOven = useCallback((workIndex: string) => {
    setPreheatMap((prev) => {
      const current = prev[workIndex] ?? { nudges: 0, userNudged: false };
      const next = {
        ...prev,
        [workIndex]: applyOvenPreheatNudge(current),
      };
      try {
        window.localStorage.setItem(PREHEAT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore private browsing storage restrictions
      }
      return next;
    });
  }, []);

  const handleActiveZoneChange = useCallback(() => {}, []);

  useLusionEngine({
    ribbonCanvasRef,
    silkCanvasRef,
    cursorRef,
    onActiveZoneChange: handleActiveZoneChange,
  });

  const handleNavigateWork = useCallback(
    (direction: 'prev' | 'next') => {
      if (!selectedWork) return;
      const idx = SELECTED_WORKS.findIndex((w) => w.index === selectedWork.index);
      const nextIdx =
        idx === -1
          ? direction === 'next'
            ? 0
            : SELECTED_WORKS.length - 1
          : direction === 'next'
            ? (idx + 1) % SELECTED_WORKS.length
            : (idx - 1 + SELECTED_WORKS.length) % SELECTED_WORKS.length;
      setTheaterSlideDir(direction);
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

      {/* Lightweight 32x32 VideoTexture Silk Cloth Peel Canvas (active ONLY during Zone 2 -> Zone 3 scroll transition, zero water ripple) */}
      <canvas
        id="silk-webgl-canvas"
        ref={silkCanvasRef}
        className="fixed inset-0 w-screen h-screen pointer-events-none z-[28]"
        style={{ visibility: 'hidden' }}
        aria-hidden="true"
      />

      {/* Unified Hero 3D Macaron Sculpture + Extruded MYUNAME Letters Stage */}
      <Hero3DStage userName={USER_NAME} joltTick={0} />

      {/* Precision Hollow-Ring Interactive Cursor + Offset Micro-Label (Zero Occlusion) */}
      <div id="lusion-cursor" ref={cursorRef} aria-hidden="true">
        <span className="cursor-ring" />
        <span className="cursor-dot" />
        <span className="cursor-tag" />
      </div>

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

        <IntroAndSilkStage onOpenSilkModal={(rect) => handleOpenWork(KINETIC_INTRO_WORK, rect)} />

        <SilkReelStage onOpenSilkModal={(rect) => handleOpenWork(KINETIC_INTRO_WORK, rect)} />

        <KineticGalleryZone
          onSelectWork={handleOpenWork}
          preheatMap={preheatMap}
          onNudgeOven={handleNudgeOven}
        />

        <FooterCollectorZone
          userName={USER_NAME}
          letters={HERO_LETTERS}
          binRef={binRef}
          onOpenContact={() => setIsContactOpen(true)}
        />
      </main>

      <WorkDetailModal
        work={selectedWork}
        originRect={theaterOriginRect}
        slideDirection={theaterSlideDir}
        totalCount={SELECTED_WORKS.length}
        onClose={handleCloseWork}
        onNavigate={handleNavigateWork}
        preheatState={selectedWork ? preheatMap[selectedWork.index] : undefined}
        onNudgeOven={handleNudgeOven}
        onOpenContact={() => {
          handleCloseWork();
          setIsContactOpen(true);
        }}
      />

      <ContactModal isOpen={isContactOpen} onClose={() => setIsContactOpen(false)} />
    </>
  );
}
