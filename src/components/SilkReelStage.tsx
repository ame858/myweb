import React, { useEffect, useRef, useState } from 'react';
import {
  drawKineticReelFrame,
  getReelCanvasDimensions,
  getSharedReelTimeSec,
  releaseSharedReelScrub,
  setSharedReelScrubTime,
} from '../utils/kineticReelCanvas';
import { REEL_DURATION_SEC } from '../utils/kineticReelTimeline';

interface SilkReelStageProps {
  onOpenSilkModal: (originRect?: DOMRect) => void;
}

const getIsPortraitViewport = (): boolean =>
  typeof window !== 'undefined' && window.innerWidth < 768;

export const SilkReelStage: React.FC<SilkReelStageProps> = ({ onOpenSilkModal }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [isScrubbing, setIsScrubbing] = useState<boolean>(false);
  const [isPortrait, setIsPortrait] = useState<boolean>(getIsPortraitViewport);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsPortrait(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const canvasDims = getReelCanvasDimensions(isPortrait);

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

  // Render crisp kinetic typography reel ONLY when Zone 3 frame is visible (or feeding mobile portrait silk morph)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const { width, height } = getReelCanvasDimensions(isPortrait);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let frameRev = 1;
    drawKineticReelFrame(ctx, width, height, getSharedReelTimeSec());
    canvas.dataset.frameRev = String(frameRev);
    if (prefersReducedMotion) return;

    let rafId = 0;
    let lastDrawMs = 0;

    const tick = (nowMs: number) => {
      const frame = frameRef.current;
      const reelSec = document.getElementById('zone-reel');
      const silkCanvas = document.getElementById('silk-webgl-canvas');
      const vh = window.innerHeight || 900;
      const rr = reelSec?.getBoundingClientRect();
      const frameVisible =
        frame && Number.parseFloat(frame.style.opacity || '0') > 0.02;
      const silkPortraitMorphActive =
        isPortrait && Boolean(silkCanvas && silkCanvas.style.visibility === 'visible');
      const nearViewport = Boolean(rr) && rr!.bottom > -120 && rr!.top < vh + 120;

      if ((frameVisible && nearViewport) || silkPortraitMorphActive) {
        if (nowMs - lastDrawMs >= 28 || dragStateRef.current.didDrag) {
          lastDrawMs = nowMs;
          const tSec = getSharedReelTimeSec(nowMs);
          drawKineticReelFrame(ctx, width, height, tSec);
          frameRev += 1;
          canvas.dataset.frameRev = String(frameRev);
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPortrait]);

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
      className="relative w-full min-h-[108vh] -mt-[20vh] md:min-h-[135vh] md:-mt-[34vh]"
    >
      <div
        id="reel-sticky-stage"
        className="sticky top-0 z-30 h-screen w-full overflow-hidden flex items-center justify-center px-[5vw] py-[6vh] md:px-[3vw] md:py-[4vh] pointer-events-none"
      >
        {/* Responsive Silk Cinema Frame: Generous Breathing Poster Card on Mobile, 16:9 Cinema on Desktop */}
        <div
          id="reel-target-frame"
          ref={frameRef}
          role="region"
          tabIndex={0}
          data-cursor-label={isScrubbing ? 'SCRUB' : 'PLAY'}
          data-reel-orientation={isPortrait ? 'portrait' : 'landscape'}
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
          className="relative w-[min(86vw,calc(58vh*9/13))] aspect-[9/13] md:w-[min(94vw,1520px,calc(88vh*16/9))] md:aspect-video rounded-[18px] md:rounded-[14px] overflow-hidden bg-[#341F1A] cursor-grab active:cursor-grabbing select-none pointer-events-auto will-change-[opacity] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46B78]"
        >
          <canvas
            id="reel-live-canvas"
            ref={canvasRef}
            width={canvasDims.width}
            height={canvasDims.height}
            aria-label="MYUNAME 12 秒文字态度动态展映"
            className="absolute inset-0 w-full h-full object-cover z-0 pointer-events-none opacity-100"
          />
        </div>
      </div>
    </section>
  );
};
