import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  KINETIC_REEL_SCENES,
  REEL_DURATION_SEC,
} from '../utils/kineticReelTimeline';
import {
  drawKineticReelFrame,
  getReelCanvasDimensions,
} from '../utils/kineticReelCanvas';
import { KineticReelAudioSynth } from '../utils/kineticReelAudio';

export const KineticReelPlayer: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<KineticReelAudioSynth | null>(null);

  const [isPlaying, setIsPlaying] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [activeSceneIndex, setActiveSceneIndex] = useState(0);
  const [timecode, setTimecode] = useState('00:00.0');
  const [progressPct, setProgressPct] = useState(0);
  const [isPortrait, setIsPortrait] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  const isPlayingRef = useRef(isPlaying);
  const reelTimeRef = useRef(0);
  const lastBeatKeyRef = useRef<string>('');
  const lastUiSyncRef = useRef(0);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const syncOrientation = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 10 && rect.height > 10) {
        setIsPortrait(rect.height > rect.width * 1.05);
      }
    };
    syncOrientation();
    const ro = new ResizeObserver(syncOrientation);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const synth = new KineticReelAudioSynth();
    audioRef.current = synth;
    return () => {
      synth.dispose();
      audioRef.current = null;
    };
  }, []);

  const canvasDims = getReelCanvasDimensions(isPortrait);

  const renderAtTime = useCallback((tSec: number, triggerAudio: boolean) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const st = drawKineticReelFrame(ctx, canvas.width, canvas.height, tSec);
    canvas.setAttribute('data-scene-index', String(st.sceneIndex));

    if (triggerAudio && audioRef.current) {
      const beatKey = `${st.sceneIndex}-${st.beatInScene}`;
      if (beatKey !== lastBeatKeyRef.current) {
        lastBeatKeyRef.current = beatKey;
        audioRef.current.triggerBeat(st.sceneIndex, st.beatInScene);
      }
    }

    const now = performance.now();
    if (!triggerAudio || now - lastUiSyncRef.current > 65) {
      lastUiSyncRef.current = now;
      setActiveSceneIndex((prev) => (prev === st.sceneIndex ? prev : st.sceneIndex));
      setTimecode(st.timecode);
      setProgressPct(st.loopProgress * 100);
    }
  }, []);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      setIsPlaying(false);
      isPlayingRef.current = false;
      reelTimeRef.current = 0.85;
      renderAtTime(0.85, false);
    }

    let rafId = 0;
    let lastNow = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastNow) / 1000));
      lastNow = now;

      if (isPlayingRef.current) {
        reelTimeRef.current = (reelTimeRef.current + dt) % REEL_DURATION_SEC;
        renderAtTime(reelTimeRef.current, true);
      }
      rafId = requestAnimationFrame(tick);
    };

    renderAtTime(reelTimeRef.current, false);
    rafId = requestAnimationFrame(tick);

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        renderAtTime(reelTimeRef.current, false);
      });
    }

    return () => cancelAnimationFrame(rafId);
  }, [renderAtTime, isPortrait]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && e.target === document.body) {
        e.preventDefault();
        setIsPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleTogglePlay = () => {
    setIsPlaying((prev) => !prev);
  };

  const handleToggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      audioRef.current?.setEnabled(next);
      return next;
    });
  };

  const handleScrubClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const targetSec = ratio * REEL_DURATION_SEC;
    reelTimeRef.current = targetSec;
    lastBeatKeyRef.current = '';
    renderAtTime(targetSec, false);
  };

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full bg-[#2A1814] overflow-hidden select-none"
    >
      <canvas
        ref={canvasRef}
        width={canvasDims.width}
        height={canvasDims.height}
        onClick={handleTogglePlay}
        data-testid="kinetic-reel-modal-canvas"
        data-scene-index={activeSceneIndex}
        aria-label="MYUNAME 个人态度动态排版短片播放器，轻点暂停或继续"
        className="w-full h-full object-cover block cursor-pointer"
      />

      {/* Minimal Floating Glass HUD (Matches Full-Bleed Cinema Films, Zero Nested Box) */}
      <div className="pointer-events-none absolute inset-x-0 bottom-5 z-20 px-[4vw] flex items-center justify-between gap-3">
        <div className="hidden sm:flex items-center gap-2.5 px-3.5 py-1.5 bg-[#140B09]/58 text-[#FFF8F3]/90 backdrop-blur-md font-mono text-[11px] tracking-[0.14em] uppercase tabular-nums">
          <span className="text-[#FF95A2] font-bold">
            {KINETIC_REEL_SCENES[activeSceneIndex]?.code}
          </span>
          <span>{KINETIC_REEL_SCENES[activeSceneIndex]?.label}</span>
          <span aria-hidden="true" className="opacity-45">
            ·
          </span>
          <span>{timecode} / 00:12.0</span>
        </div>

        <div className="pointer-events-auto ml-auto flex items-center gap-2">
          <button
            type="button"
            data-cursor-label={isPlaying ? 'PAUSE' : 'PLAY'}
            onClick={handleTogglePlay}
            aria-label={isPlaying ? '暂停态度快闪片' : '播放态度快闪片'}
            className="font-mono text-[11px] font-bold tracking-[0.14em] uppercase px-3.5 py-1.5 bg-[#140B09]/58 text-[#FFF8F3] backdrop-blur-md hover:bg-[#140B09]/80 transition-colors cursor-pointer whitespace-nowrap"
          >
            {isPlaying ? 'PAUSE ❚❚' : 'PLAY ▶'}
          </button>

          <button
            type="button"
            data-cursor-label="AUDIO"
            onClick={handleToggleSound}
            aria-label={soundEnabled ? '关闭节拍音效' : '开启节拍音效'}
            aria-pressed={soundEnabled}
            className={`font-mono text-[11px] font-bold tracking-[0.14em] uppercase px-3.5 py-1.5 backdrop-blur-md transition-colors cursor-pointer whitespace-nowrap ${
              soundEnabled
                ? 'bg-[#FFE8A3]/90 text-[#2A1814] hover:bg-[#FFE8A3]'
                : 'bg-[#140B09]/58 text-[#FFF8F3] hover:bg-[#140B09]/80'
            }`}
          >
            {soundEnabled ? 'SOUND: ON ♪' : 'SOUND: OFF'}
          </button>
        </div>
      </div>

      {/* Edge-to-Edge Interactive Hairline Scrubber Thread along Bottom Edge */}
      <button
        type="button"
        onClick={handleScrubClick}
        aria-label="拖动或点击跳转 12 秒短片进度"
        className="group absolute inset-x-0 bottom-0 z-30 h-3.5 flex items-end bg-transparent cursor-pointer focus-visible:outline-none"
      >
        <span className="relative block w-full h-[3px] group-hover:h-[5px] bg-[#FFF8F3]/20 transition-[height] duration-150 overflow-hidden">
          <span
            className="block h-full bg-[#FF95A2] transition-[width] duration-75"
            style={{ width: `${progressPct.toFixed(1)}%` }}
          />
        </span>
      </button>
    </div>
  );
};
