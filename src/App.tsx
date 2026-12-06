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
import { AstronautTabletPortalZone } from './components/AstronautTabletPortalZone';
import { FooterCollectorZone } from './components/FooterCollectorZone';
import { WorkDetailModal } from './components/WorkDetailModal';
import { ContactModal } from './components/ContactModal';
import { AtelierPreloader } from './components/AtelierPreloader';

import { ASTRONAUT_VIDEO_SRC, getCachedKittenVideoSrc } from './utils/astronautOdyssey';
import { isPortfolioMediaPreloaded, resolveMediaSrc } from './utils/mediaPreloader';

const PREHEAT_STORAGE_KEY = 'myuname_vitrine_preheat_v1';

const KINETIC_REEL_WORK: WorkItem = {
  index: '00',
  kicker: 'ATTITUDE MANIFESTO · 00',
  discipline: 'Kinetic Typography / Interactive Reel',
  title: 'SWEET ATTITUDE REEL',
  subtitleCn: '12 秒 MYUNAME 文字态度动态有声展映',
  motion: 'a',
  cursorLabel: 'PLAY',
  headerBgClass: 'bg-[#F5E0D0]',
  headerTextClass: 'text-[#4A342E]',
  dotClass: 'bg-[#E46B78] border border-[#4A342E]/20',
  status: 'live',
  statusLabel: '12S KINETIC REEL',
  kind: 'kinetic-reel',
  bgHex: '#180E0C',
  imageAlt: 'MYUNAME 12 秒交互式文字态度动态展映播放器',
  year: '2026',
  role: 'Kinetic Direction · Canvas Motion · Web Audio Synth',
  stack: ['12s 6-Act Timeline', 'Live Canvas2D', 'Scrubbable Playback', 'Web Audio Score'],
  summary:
    '围绕「Sweet Outside, Sharp Inside」打造的 12 秒六幕文字态度短片：支持进度条自由拖动、分幕跳转与实时合成原声伴奏，完整呈现 MYUNAME 的视觉节奏与工艺宣言。',
};

const PUDDING_KITTEN_WORK: WorkItem = {
  index: '06',
  kicker: 'FEATURED ODYSSEY · 06',
  discipline: 'Lusion 3D Multiverse / Film',
  title: 'PUDDING KITTEN ODYSSEY',
  subtitleCn: '15 秒焦糖布丁小猫一镜到底甜点多世界穿越',
  motion: 'a',
  cursorLabel: 'PLAY',
  headerBgClass: 'bg-[#F5E0D0]',
  headerTextClass: 'text-[#4A342E]',
  dotClass: 'bg-[#FFE8A3] border border-[#4A342E]/20',
  status: 'live',
  statusLabel: '15S ONE-TAKE FILM',
  kind: 'cinema-film',
  videoSrc: ASTRONAUT_VIDEO_SRC,
  bgHex: '#F3DFD0',
  imageAlt: '焦糖布丁小猫从草莓马卡龙起跳翻滚穿越奶油云环、法式洞石焦糖长廊、北海道牛乳浪涌并定格暗黑金箔聚光灯的 15 秒一镜到底短片',
  year: '2026',
  role: '15s One-Take · Full 3rd-Person Tumbling Multiverse',
  stack: ['15s One-Take CGI', 'Scroll-Driven Portal Zoom', 'Nocturnal Spotlight Handoff', 'Stereo Soundtrack'],
  summary:
    '一段 15 秒全程第三人称一镜到底的甜点多世界翻滚穿越：焦糖布丁小猫从草莓马卡龙起跳冲破奶油云环，连续侧翻穿梭法式洞石与焦糖碎晶，踏浪北海道牛乳布丁与抹茶草莓丝绸，最后后空翻冲破金箔光幕，在暗黑暖金聚光灯下挥爪致意。',
};

const THEATER_WORKS: readonly WorkItem[] = [
  KINETIC_REEL_WORK,
  ...SELECTED_WORKS,
  PUDDING_KITTEN_WORK,
];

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
  const [mediaReady, setMediaReady] = useState<boolean>(() => isPortfolioMediaPreloaded());

  const handleMediaReady = useCallback(() => {
    setMediaReady(true);
  }, []);

  const handleOpenWork = useCallback((work: WorkItem, originRect?: DOMRect) => {
    setTheaterOriginRect(originRect ?? null);
    setTheaterSlideDir('open');
    setSelectedWork(
      work.videoSrc ? { ...work, videoSrc: resolveMediaSrc(work.videoSrc) } : work
    );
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
      const idx = THEATER_WORKS.findIndex((w) => w.index === selectedWork.index);
      const nextIdx =
        idx === -1
          ? direction === 'next'
            ? 0
            : THEATER_WORKS.length - 1
          : direction === 'next'
            ? (idx + 1) % THEATER_WORKS.length
            : (idx - 1 + THEATER_WORKS.length) % THEATER_WORKS.length;
      setTheaterSlideDir(direction);
      const targetWork = THEATER_WORKS[nextIdx];
      setSelectedWork(
        targetWork.videoSrc
          ? { ...targetWork, videoSrc: resolveMediaSrc(targetWork.videoSrc) }
          : targetWork
      );
    },
    [selectedWork]
  );

  return (
    <>
      <AtelierPreloader onReady={handleMediaReady} />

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
        className="fixed inset-0 w-full h-full pointer-events-none z-[28]"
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

        <IntroAndSilkStage onOpenSilkModal={(rect) => handleOpenWork(KINETIC_REEL_WORK, rect)} />

        <SilkReelStage onOpenSilkModal={(rect) => handleOpenWork(KINETIC_REEL_WORK, rect)} />

        <KineticGalleryZone
          onSelectWork={handleOpenWork}
          preheatMap={preheatMap}
          onNudgeOven={handleNudgeOven}
          mediaReady={mediaReady}
        />

        <AstronautTabletPortalZone
          mediaReady={mediaReady}
          onOpenOdysseyModal={(rect) =>
            handleOpenWork(
              { ...PUDDING_KITTEN_WORK, videoSrc: getCachedKittenVideoSrc() },
              rect
            )
          }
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
        totalCount={THEATER_WORKS.length - 1}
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
