import React, { useEffect, useRef, useState } from 'react';
import {
  drawKineticReelFrame,
  getSharedReelTimeSec,
  releaseSharedReelScrub,
  setSharedReelScrubTime,
} from '../utils/kineticReelCanvas';
import { REEL_DURATION_SEC } from '../utils/kineticReelTimeline';

interface SilkReelStageProps {
  onOpenSilkModal: (originRect?: DOMRect) => void;
}

export const SilkReelStage: React.FC<SilkReelStageProps> = ({ onOpenSilkModal }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [isScrubbing, setIsScrubbing] = useState<boolean>(false);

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

    const tick = (nowMs: number) => {
      const frame = frameRef.current;
      const reelSec = document.getElementById('zone-reel');
      const vh = window.innerHeight || 900;
      const rr = reelSec?.getBoundingClientRect();
      const frameVisible =
        frame && Number.parseFloat(frame.style.opacity || '0') > 0.02;
      const approachingDock = Boolean(rr) && rr!.bottom > -120 && rr!.top < vh * 0.55;
      const nearViewport = Boolean(rr) && rr!.bottom > -120 && rr!.top < vh + 120;

      if ((frameVisible && nearViewport) || approachingDock) {
        if (nowMs - lastDrawMs >= 28 || dragStateRef.current.didDrag) {
          lastDrawMs = nowMs;
          const tSec = getSharedReelTimeSec(nowMs);
          drawKineticReelFrame(ctx, 1280, 720, tSec);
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
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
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

  return (
    <section
      id="zone-reel"
      aria-label="第三屏：纯享丝绸画布文字态度影院"
      className="relative w-full min-h-[135vh] -mt-[34vh]"
    >
      <div
        id="reel-sticky-stage"
        className="sticky top-0 z-30 h-screen w-full overflow-hidden flex items-center justify-center px-[3vw] py-[4vh] pointer-events-none"
      >
        {/* Pure, Unobstructed Settled 16:9 Silk Cinema Frame (Zero Extra Overlay Elements) */}
        <div
          id="reel-target-frame"
          ref={frameRef}
          role="region"
          tabIndex={0}
          data-cursor-label={isScrubbing ? 'SCRUB' : 'PLAY'}
          aria-label="纯享丝绸画布文字影院：左右拖动搓动 12 秒进度，轻点展开全屏有声版"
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
          className="relative w-[min(94vw,1520px,calc(88vh*16/9))] aspect-video rounded-[14px] overflow-hidden bg-[#341F1A] cursor-grab active:cursor-grabbing select-none pointer-events-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46B78]"
        >
          <canvas
            id="reel-live-canvas"
            ref={canvasRef}
            width={1280}
            height={720}
            aria-label="MYUNAME 12 秒文字态度动态展映"
            className="absolute inset-0 w-full h-full object-cover z-0 pointer-events-none opacity-0"
          />
        </div>
      </div>
    </section>
  );
};
