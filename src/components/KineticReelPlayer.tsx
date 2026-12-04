import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  KINETIC_REEL_SCENES,
  REEL_DURATION_SEC,
  formatReelTimecode,
  getKineticReelState,
  getSceneStartTime,
} from '../utils/kineticReelTimeline';
import { drawKineticReelFrame } from '../utils/kineticReelCanvas';
import { KineticReelAudioSynth } from '../utils/kineticReelAudio';

export const KineticReelPlayer: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<KineticReelAudioSynth | null>(null);

  const [isPlaying, setIsPlaying] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [activeSceneIndex, setActiveSceneIndex] = useState(0);
  const [timecode, setTimecode] = useState('00:00.0');
  const [progressPct, setProgressPct] = useState(0);

  const isPlayingRef = useRef(isPlaying);
  const reelTimeRef = useRef(0);
  const lastBeatKeyRef = useRef<string>('');
  const lastUiSyncRef = useRef(0);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    const synth = new KineticReelAudioSynth();
    audioRef.current = synth;
    return () => {
      synth.dispose();
      audioRef.current = null;
    };
  }, []);

  const renderAtTime = useCallback((tSec: number, triggerAudio: boolean) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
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
  }, [renderAtTime]);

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

  const handleSelectScene = (sceneIndex: number) => {
    // Jump to peak hold (1.38s into 2s scene) when paused so full headline + subtitle are settled
    const targetSec = getSceneStartTime(sceneIndex) + (isPlayingRef.current ? 0.02 : 1.38);
    reelTimeRef.current = targetSec;
    const st = getKineticReelState(targetSec);
    lastBeatKeyRef.current = '';
    setActiveSceneIndex(st.sceneIndex);
    setTimecode(formatReelTimecode(targetSec));
    setProgressPct(st.loopProgress * 100);
    renderAtTime(targetSec, false);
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
    <div className="w-full flex flex-col bg-[#2A1814]">
      <div className="relative w-full aspect-video max-h-[52vh] bg-[#2A1814] overflow-hidden flex items-center justify-center">
        <canvas
          ref={canvasRef}
          width={1280}
          height={720}
          data-testid="kinetic-reel-modal-canvas"
          data-scene-index={activeSceneIndex}
          aria-label="MYUNAME 个人态度动态排版短片播放器"
          className="w-full h-full object-contain block"
        />
      </div>

      {/* Tactile Editorial Playback & Chapter Scrubber Bar */}
      <div className="px-4 py-3 bg-[#FFF8F3] border-t-2 border-[#EED8CC] flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleTogglePlay}
              aria-label={isPlaying ? '暂停态度快闪片' : '播放态度快闪片'}
              className="px-3.5 py-1.5 rounded-lg bg-[#4A342E] text-[#FFF8F3] font-mono text-xs font-bold tracking-wider hover:bg-[#341F1A] transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46B78]"
            >
              {isPlaying ? 'PAUSE ❚❚' : 'PLAY ▶'}
            </button>

            <button
              type="button"
              onClick={handleToggleSound}
              aria-label={soundEnabled ? '关闭节拍音效' : '开启节拍音效'}
              aria-pressed={soundEnabled}
              className={`px-3 py-1.5 rounded-lg border border-[#EED8CC] font-mono text-xs font-bold tracking-wider transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46B78] ${
                soundEnabled
                  ? 'bg-[#FFE8A3] text-[#4A342E]'
                  : 'bg-[#FFFCF9] text-[#876960] hover:text-[#4A342E]'
              }`}
            >
              {soundEnabled ? 'BEAT ON ♪' : 'BEAT OFF'}
            </button>
          </div>

          <div className="flex items-center gap-2 font-mono text-xs tabular-nums text-[#876960]">
            <span>{KINETIC_REEL_SCENES[activeSceneIndex]?.label}</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#4A342E] font-bold">{timecode} / 00:12.0</span>
          </div>
        </div>

        {/* Interactive Scrubber Track */}
        <button
          type="button"
          onClick={handleScrubClick}
          aria-label="拖动或点击跳转短片进度"
          className="w-full h-2 rounded-full bg-[#EED8CC] overflow-hidden cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46B78]"
        >
          <span
            className="block h-full bg-[#E46B78] transition-[width] duration-75"
            style={{ width: `${progressPct.toFixed(1)}%` }}
          />
        </button>

        {/* 6 Clickable Chapter Beats */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5" role="group" aria-label="选择短片章节">
          {KINETIC_REEL_SCENES.map((scene) => {
            const active = scene.index === activeSceneIndex;
            return (
              <button
                key={scene.id}
                type="button"
                onClick={() => handleSelectScene(scene.index)}
                aria-label={`跳转到第 ${scene.code} 幕 ${scene.label}`}
                aria-pressed={active}
                className={`px-2 py-1.5 rounded-md font-mono text-[11px] font-bold tracking-wide transition-colors cursor-pointer whitespace-nowrap truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46B78] ${
                  active
                    ? 'bg-[#4A342E] text-[#FFF8F3]'
                    : 'bg-[#F6EAE2] text-[#7A5B52] hover:bg-[#EED8CC] hover:text-[#4A342E]'
                }`}
              >
                {scene.code} · {scene.id.toUpperCase()}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
