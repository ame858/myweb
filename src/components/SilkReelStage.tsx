import React, { useEffect, useRef, useState } from 'react';
import {
  drawKineticReelFrame,
  getSharedReelTimeSec,
  releaseSharedReelScrub,
  setSharedReelScrubTime,
} from '../utils/kineticReelCanvas';
import {
  KINETIC_REEL_SCENES,
  REEL_DURATION_SEC,
  formatReelTimecode,
  getKineticReelState,
} from '../utils/kineticReelTimeline';

interface SilkReelStageProps {
  onOpenSilkModal: (originRect?: DOMRect) => void;
}

const CINEMA_MOODS = [
  {
    id: 'raw',
    label: 'RAW',
    index: 0,
    filter: 'none',
    tintClass: 'opacity-0',
  },
  {
    id: 'amber',
    label: 'AMBER',
    index: 1,
    filter: 'sepia(0.28) saturate(1.22) contrast(1.06) brightness(1.03)',
    tintClass: 'opacity-100 bg-gradient-to-tr from-[#5C2C14]/22 via-transparent to-[#FFD9A8]/18',
  },
  {
    id: 'noir',
    label: 'NOIR',
    index: 2,
    filter: 'grayscale(0.84) contrast(1.24) brightness(0.92)',
    tintClass: 'opacity-100 bg-gradient-to-t from-[#160A08]/40 via-transparent to-[#E46B78]/14',
  },
] as const;

export const SilkReelStage: React.FC<SilkReelStageProps> = ({ onOpenSilkModal }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);

  const [moodIdx, setMoodIdx] = useState<number>(0);
  const [isScrubbing, setIsScrubbing] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [sceneIdx, setSceneIdx] = useState<number>(0);

  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startTimeSec: number;
    didDrag: boolean;
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startTimeSec: 0,
    didDrag: false,
  });

  // Render crisp kinetic typography reel ONLY when Zone 3 frame is visible (zero idle CPU cost!)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    drawKineticReelFrame(ctx, 1280, 720, 0.85);
    if (prefersReducedMotion) return;

    let rafId = 0;
    let lastDrawMs = 0;
    let lastHudMs = 0;

    const tick = (nowMs: number) => {
      const frame = frameRef.current;
      const reelSec = document.getElementById('zone-reel');
      const vh = window.innerHeight || 900;
      const rr = reelSec?.getBoundingClientRect();
      const frameVisible =
        frame && Number.parseFloat(frame.style.opacity || '0') > 0.02;
      const nearViewport = Boolean(rr) && rr!.bottom > -120 && rr!.top < vh + 120;

      if (frameVisible && nearViewport) {
        if (nowMs - lastDrawMs >= 28 || dragStateRef.current.didDrag) {
          lastDrawMs = nowMs;
          const tSec = getSharedReelTimeSec(nowMs);
          drawKineticReelFrame(ctx, 1280, 720, tSec);

          if (nowMs - lastHudMs >= 80 || dragStateRef.current.didDrag) {
            lastHudMs = nowMs;
            const st = getKineticReelState(tSec);
            setCurrentTime(st.loopTimeSec);
            setSceneIdx(st.sceneIndex);
          }
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;

    const el = frameRef.current;
    const width = Math.max(240, el?.clientWidth || 960);
    const dx = e.clientX - drag.startX;

    if (Math.abs(dx) > 6) {
      drag.didDrag = true;
      if (!isScrubbing) setIsScrubbing(true);
      try {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.setPointerCapture(e.pointerId);
        }
      } catch {
        // Ignore synthetic events
      }
    }

    if (drag.didDrag) {
      const deltaSec = (dx / width) * REEL_DURATION_SEC;
      const nextTime =
        (((drag.startTimeSec + deltaSec) % REEL_DURATION_SEC) + REEL_DURATION_SEC) %
        REEL_DURATION_SEC;
      setSharedReelScrubTime(nextTime);
      const st = getKineticReelState(nextTime);
      setCurrentTime(st.loopTimeSec);
      setSceneIdx(st.sceneIndex);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement)?.closest?.('[data-cinema-control="true"]')) {
      return;
    }
    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startTimeSec: getSharedReelTimeSec(),
      didDrag: false,
    };
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;
    const wasDrag = drag.didDrag;
    drag.active = false;
    drag.didDrag = false;
    if (isScrubbing) setIsScrubbing(false);
    releaseSharedReelScrub();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    if (!wasDrag) {
      onOpenSilkModal(frameRef.current?.getBoundingClientRect());
    }
  };

  const handlePointerCancel = () => {
    if (dragStateRef.current.active) {
      dragStateRef.current.active = false;
      dragStateRef.current.didDrag = false;
      if (isScrubbing) setIsScrubbing(false);
      releaseSharedReelScrub();
    }
  };

  const handleScrubRailClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const nextSec = ratio * REEL_DURATION_SEC;
    setSharedReelScrubTime(nextSec);
    releaseSharedReelScrub();
    const st = getKineticReelState(nextSec);
    setCurrentTime(st.loopTimeSec);
    setSceneIdx(st.sceneIndex);
  };

  const activeMood = CINEMA_MOODS[moodIdx] ?? CINEMA_MOODS[0];
  const activeScene = KINETIC_REEL_SCENES[sceneIdx] ?? KINETIC_REEL_SCENES[0];
  const progressPct = Math.max(
    0,
    Math.min(100, (currentTime / Math.max(0.1, REEL_DURATION_SEC)) * 100)
  );

  return (
    <section
      id="zone-reel"
      data-cinema-mood={activeMood.id}
      aria-label="第三屏：丝绸画布文字态度影院"
      className="relative w-full min-h-[132vh] -mt-[20vh]"
    >
      <div
        id="reel-sticky-stage"
        className="sticky top-0 z-30 h-screen w-full overflow-hidden flex items-center justify-center px-[3vw] py-[4vh] pointer-events-none"
      >
        {/* Settled Silk Cinema Frame (takes over seamlessly from 48x48 Lusion WebGL Silk Peel) */}
        <div
          id="reel-target-frame"
          ref={frameRef}
          role="region"
          tabIndex={0}
          data-cursor-label={isScrubbing ? 'SCRUB' : 'PLAY'}
          aria-label="丝绸画布文字影院：左右拖动搓动 12 秒进度条，轻点展开全屏有声版"
          onPointerMove={handlePointerMove}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onOpenSilkModal(frameRef.current?.getBoundingClientRect());
            }
          }}
          className="relative w-[min(94vw,1520px,calc(88vh*16/9))] aspect-video rounded-[14px] overflow-hidden flex flex-col justify-between bg-[#341F1A] cursor-grab active:cursor-grabbing select-none pointer-events-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46B78]"
        >
          {/* Crisp 16:9 Kinetic Typography Canvas (renders ONLY while settled in Zone 3, zero WebGL overhead) */}
          <canvas
            id="reel-live-canvas"
            ref={canvasRef}
            width={1280}
            height={720}
            aria-label="MYUNAME 12 秒文字态度动态展映"
            className="absolute inset-0 w-full h-full object-cover z-0 pointer-events-none transition-[filter] duration-500 opacity-0"
            style={{ filter: activeMood.filter }}
          />

          {/* Cinematic Film Mood Glaze Layer */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 z-10 transition-opacity duration-500 ${activeMood.tintClass}`}
          />

          {/* Quiet Editorial Silk Cinema Console clipped neatly inside the crisp 14px 16:9 frame */}
          <div
            id="reel-stage-overlay"
            className="relative z-30 mt-auto w-full px-6 md:px-9 pb-4 md:pb-6 pt-10 bg-gradient-to-t from-[#1E100C]/82 via-[#1E100C]/32 to-transparent opacity-0 pointer-events-auto will-change-transform"
          >
            <div className="flex items-center justify-between mb-1 pointer-events-none">
              <span className="font-mono text-[10px] tracking-[0.15em] uppercase text-[#FFF8F3]/65">
                03 · SILK CINEMA
              </span>
              <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-[#FFF8F3]/65 hidden sm:inline">
                {isScrubbing ? 'SCRUBBING TIMELINE' : 'DRAG TO SCRUB · CLICK FOR SOUND'}
              </span>
            </div>

            <div
              data-cinema-control="true"
              onClick={handleScrubRailClick}
              role="slider"
              aria-label="拖动或点击跳转 12 秒文字介绍进度"
              aria-valuemin={0}
              aria-valuemax={REEL_DURATION_SEC}
              aria-valuenow={Number(currentTime.toFixed(1))}
              tabIndex={0}
              className="group relative w-full py-2.5 cursor-pointer mb-2.5"
            >
              <div className="w-full h-[2px] bg-[#FFF8F3]/22 overflow-hidden">
                <div
                  className="h-full bg-[#FF9AA6] transition-[width] duration-75"
                  style={{ width: `${progressPct.toFixed(2)}%` }}
                />
              </div>
              <span
                aria-hidden="true"
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[#FFF8F3] shadow-[0_0_12px_rgba(255,154,166,0.9)] transition-transform group-hover:scale-125"
                style={{ left: `${progressPct.toFixed(2)}%` }}
              />
            </div>

            <div className="w-full flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2.5 font-mono text-[11px] text-[#FFF8F3]/80 tabular-nums">
                  <span>{formatReelTimecode(currentTime)}</span>
                  <span aria-hidden="true">/</span>
                  <span>{formatReelTimecode(REEL_DURATION_SEC - 0.01).replace('11.9', '12.0')}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#FFD5B8]">{activeScene.label}</span>
                </div>
                <h2 className="font-headline text-[clamp(1.5rem,2.8vw,2.4rem)] leading-[1.04] tracking-[-0.02em] font-bold text-[#FFF8F3] uppercase">
                  ATTITUDE IN MOTION
                </h2>
              </div>

              <div data-cinema-control="true" className="flex items-center gap-4">
                <div
                  role="group"
                  aria-label="切换影院胶片色彩情绪"
                  className="flex items-center gap-4"
                >
                  {CINEMA_MOODS.map((m) => {
                    const active = moodIdx === m.index;
                    return (
                      <button
                        key={m.id}
                        id={`cinema-mood-${m.id}`}
                        type="button"
                        data-cursor-label={m.label}
                        aria-pressed={active}
                        onClick={(e) => {
                          e.stopPropagation();
                          setMoodIdx(m.index);
                        }}
                        className={`font-mono text-[11px] font-bold tracking-[0.14em] uppercase cursor-pointer transition-colors pb-0.5 border-b ${
                          active
                            ? 'text-[#FFF8F3] border-[#FF9AA6]'
                            : 'text-[#FFF8F3]/50 border-transparent hover:text-[#FFF8F3]/85'
                        }`}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
