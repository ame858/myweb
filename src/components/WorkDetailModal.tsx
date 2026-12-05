import React, { useEffect, useMemo, useRef, useState } from 'react';
import { WorkItem } from '../data/portfolioData';
import { OvenPreheatState } from '../utils/vitrineLab';
import { KineticReelPlayer } from './KineticReelPlayer';
import { OvenTeaserStage, VitrineToyStage } from './VitrineToys';

interface WorkDetailModalProps {
  work: WorkItem | null;
  originRect?: DOMRect | null;
  slideDirection?: 'open' | 'next' | 'prev';
  totalCount?: number;
  onClose: () => void;
  onNavigate?: (direction: 'prev' | 'next') => void;
  preheatState?: OvenPreheatState;
  onNudgeOven?: (workIndex: string) => void;
  onOpenContact?: () => void;
}

interface TheaterTheme {
  isDark: boolean;
  backdropBg: string;
  textPrimary: string;
  textMuted: string;
  accent: string;
  border: string;
  drawerBg: string;
  barBg: string;
}

function getTheaterTheme(work: WorkItem): TheaterTheme {
  // Exclusive per-work full-bleed atmosphere: Warm Patisserie Cream for sunlit 00 & 01, Dark Cocoa for moody studio films 02-05
  const isDark = work.index !== '00' && work.index !== '01';

  if (isDark) {
    return {
      isDark: true,
      backdropBg: '#140B09',
      textPrimary: '#FFF6F0',
      textMuted: '#BFA49A',
      accent: '#FF95A2',
      border: 'rgba(255, 232, 214, 0.14)',
      drawerBg: 'rgba(20, 11, 9, 0.96)',
      barBg: '#140B09',
    };
  }

  return {
    isDark: false,
    backdropBg: '#FAF1E8',
    textPrimary: '#4A342E',
    textMuted: '#876960',
    accent: '#E46B78',
    border: 'rgba(74, 52, 46, 0.12)',
    drawerBg: 'rgba(255, 249, 244, 0.97)',
    barBg: '#FAF1E8',
  };
}

export const WorkDetailModal: React.FC<WorkDetailModalProps> = ({
  work,
  originRect = null,
  slideDirection = 'open',
  totalCount = 5,
  onClose,
  onNavigate,
  preheatState,
  onNudgeOven,
  onOpenContact,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [closing, setClosing] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [videoMuted, setVideoMuted] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  // Strictly lock Lenis & native background scroll while full-bleed theater is active
  useEffect(() => {
    if (!work) return;
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevHtmlOverscroll = html.style.overscrollBehavior;
    const prevBodyOverscroll = body.style.overscrollBehavior;

    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    html.style.overscrollBehavior = 'none';
    body.style.overscrollBehavior = 'none';
    window.dispatchEvent(new CustomEvent('myuname:scroll-lock', { detail: { locked: true } }));

    const shouldAllowInternalScroll = (target: EventTarget | null) => {
      const el = target as HTMLElement | null;
      return Boolean(el?.closest?.('#theater-archive-drawer'));
    };

    const blockWheelOrTouch = (e: WheelEvent | TouchEvent) => {
      if (shouldAllowInternalScroll(e.target)) {
        e.stopPropagation();
        return;
      }
      e.preventDefault();
      e.stopPropagation();
    };

    const blockScrollKeys = (e: KeyboardEvent) => {
      if (
        e.key === 'PageUp' ||
        e.key === 'PageDown' ||
        e.key === 'Home' ||
        e.key === 'End' ||
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === ' '
      ) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'BUTTON') {
          e.preventDefault();
        }
      }
    };

    window.addEventListener('wheel', blockWheelOrTouch, { passive: false, capture: true });
    window.addEventListener('touchmove', blockWheelOrTouch, { passive: false, capture: true });
    window.addEventListener('keydown', blockScrollKeys, { capture: true });

    return () => {
      window.removeEventListener('wheel', blockWheelOrTouch, { capture: true });
      window.removeEventListener('touchmove', blockWheelOrTouch, { capture: true });
      window.removeEventListener('keydown', blockScrollKeys, { capture: true });
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      html.style.overscrollBehavior = prevHtmlOverscroll;
      body.style.overscrollBehavior = prevBodyOverscroll;
      window.dispatchEvent(new CustomEvent('myuname:scroll-lock', { detail: { locked: false } }));
    };
  }, [work]);

  // Trigger FLIP card-origin expansion on initial mount
  useEffect(() => {
    if (!work) {
      setExpanded(false);
      setClosing(false);
      setArchiveOpen(false);
      return;
    }
    setClosing(false);
    let fired = false;
    const triggerExpand = () => {
      if (fired) return;
      fired = true;
      setExpanded(true);
    };
    const raf1 = window.requestAnimationFrame(triggerExpand);
    const fallbackTimer = window.setTimeout(triggerExpand, 60);
    return () => {
      window.cancelAnimationFrame(raf1);
      window.clearTimeout(fallbackTimer);
    };
  }, [Boolean(work)]);

  // Keyboard shortcuts: ESC closes archive first then theater, ArrowLeft/Right swipes filmstrip
  useEffect(() => {
    if (!work || work.kind !== 'cinema-film') return;
    const video = videoRef.current;
    if (!video) return;
    video.setAttribute('webkit-playsinline', 'true');
    video.setAttribute('playsinline', 'true');
    const tryPlay = () => {
      const p = video.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          video.defaultMuted = true;
          video.muted = true;
          setVideoMuted(true);
          video.play().catch(() => {});
        });
      }
    };
    tryPlay();
    video.addEventListener('canplay', tryPlay, { once: true });
    return () => video.removeEventListener('canplay', tryPlay);
  }, [work]);

  // Keyboard shortcuts: ESC closes archive first then theater, ArrowLeft/Right swipes filmstrip
  useEffect(() => {
    if (!work) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (archiveOpen) {
          setArchiveOpen(false);
        } else {
          handleRequestClose();
        }
      }
      if (e.key === 'ArrowLeft' && onNavigate) onNavigate('prev');
      if (e.key === 'ArrowRight' && onNavigate) onNavigate('next');
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [work, archiveOpen, onNavigate]);

  // Compute initial FLIP transform from clicked card's screen rect to full-bleed upper stage
  const initialFlipStyle = useMemo<React.CSSProperties>(() => {
    if (!originRect || typeof window === 'undefined') {
      return {
        transform: 'translate3d(0, 24px, 0) scale(0.94)',
        borderRadius: '24px',
        opacity: 0,
      };
    }
    const vw = window.innerWidth || 1440;
    const vh = window.innerHeight || 900;
    const stageH = vh * 0.76;
    const sx = Math.max(0.18, Math.min(1, originRect.width / vw));
    const sy = Math.max(0.18, Math.min(1, originRect.height / stageH));
    const originCenterX = originRect.left + originRect.width * 0.5;
    const originCenterY = originRect.top + originRect.height * 0.5;
    const targetCenterX = vw * 0.5;
    const targetCenterY = stageH * 0.5;
    const dx = originCenterX - targetCenterX;
    const dy = originCenterY - targetCenterY;

    return {
      transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${sx.toFixed(
        4
      )}, ${sy.toFixed(4)})`,
      borderRadius: '28px',
      opacity: 1,
    };
  }, [originRect]);

  const handleRequestClose = () => {
    if (closing) return;
    setArchiveOpen(false);
    setClosing(true);
    setExpanded(false);
    window.setTimeout(() => {
      setClosing(false);
      onClose();
    }, 340);
  };

  const handleToggleSound = () => {
    const nextMuted = !videoMuted;
    setVideoMuted(nextMuted);
    if (videoRef.current) {
      videoRef.current.muted = nextMuted;
    }
  };

  if (!work) return null;

  const theme = getTheaterTheme(work);
  const currentPreheat: OvenPreheatState = preheatState ?? { nudges: 0, userNudged: false };
  const slideClass =
    slideDirection === 'next'
      ? 'animate-film-next'
      : slideDirection === 'prev'
        ? 'animate-film-prev'
        : '';

  const stageTransformStyle: React.CSSProperties = expanded
    ? {
        transform: 'translate3d(0, 0, 0) scale(1, 1)',
        borderRadius: '0px',
        opacity: 1,
      }
    : initialFlipStyle;

  return (
    <div
      id="work-theater-takeover"
      role="dialog"
      aria-modal="true"
      aria-labelledby="work-theater-title"
      data-theater-work={work.index}
      data-theater-mode={theme.isDark ? 'dark' : 'cream'}
      className="fixed inset-0 z-50 w-screen h-screen overflow-hidden flex flex-col transition-colors duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
      style={{
        backgroundColor: expanded ? theme.backdropBg : 'rgba(20, 11, 9, 0)',
        color: theme.textPrimary,
      }}
    >
      {/* Top Minimal Floating Telemetry & Close Rail (Overlaid cleanly over full-bleed stage) */}
      <div
        className={`pointer-events-none fixed top-0 inset-x-0 z-30 flex items-center justify-between px-[4vw] py-5 transition-opacity duration-400 ${
          expanded ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div
          className="pointer-events-auto flex items-center gap-3 font-mono text-[11px] tracking-[0.16em] uppercase px-3 py-1.5 backdrop-blur-md"
          style={{
            backgroundColor: theme.isDark ? 'rgba(20,11,9,0.52)' : 'rgba(255,248,243,0.72)',
            color: theme.textPrimary,
          }}
        >
          <span style={{ color: theme.accent }}>{work.index}</span>
          <span aria-hidden="true">/</span>
          <span>{String(totalCount).padStart(2, '0')}</span>
          <span aria-hidden="true">·</span>
          <span>{work.year}</span>
        </div>

        <button
          id="theater-close-btn"
          type="button"
          data-cursor-label="CLOSE"
          onClick={handleRequestClose}
          aria-label="退出全屏展映"
          className="pointer-events-auto font-mono text-[11px] font-bold tracking-[0.16em] uppercase px-3.5 py-1.5 backdrop-blur-md transition-opacity hover:opacity-75 cursor-pointer"
          style={{
            backgroundColor: theme.isDark ? 'rgba(20,11,9,0.52)' : 'rgba(255,248,243,0.72)',
            color: theme.textPrimary,
          }}
        >
          ESC / CLOSE ✕
        </button>
      </div>

      {/* UPPER 76% FULL-BLEED INTERACTIVE CINEMA STAGE (FLIP-expanded from clicked card) */}
      <div
        className="relative w-full h-[76vh] shrink-0 overflow-hidden will-change-transform"
        style={{
          ...stageTransformStyle,
          backgroundColor: work.bgHex,
          transition:
            'transform 520ms cubic-bezier(0.22, 1, 0.36, 1), border-radius 520ms cubic-bezier(0.22, 1, 0.36, 1), opacity 340ms ease',
        }}
      >
        <div
          key={`film-frame-${work.index}`}
          className={`relative w-full h-full ${slideClass}`}
        >
          {work.kind === 'cinema-film' && work.videoSrc ? (
            <div className="relative w-full h-full">
              <video
                ref={videoRef}
                src={work.videoSrc}
                autoPlay
                loop
                muted={videoMuted}
                playsInline
                aria-label={work.imageAlt || work.title}
                className="w-full h-full object-cover"
              />
              {/* Subtle floating audio toggle in bottom-right of full-bleed film */}
              <button
                type="button"
                data-cursor-label="AUDIO"
                onClick={handleToggleSound}
                className="absolute bottom-5 right-[4vw] z-20 font-mono text-[11px] font-bold tracking-[0.14em] uppercase px-3.5 py-1.5 bg-[#140B09]/58 text-[#FFF8F3] backdrop-blur-md hover:bg-[#140B09]/80 transition-colors cursor-pointer"
              >
                {videoMuted ? 'SOUND: OFF' : 'SOUND: ON'}
              </button>
            </div>
          ) : work.kind === 'kinetic-reel' ? (
            <div className="w-full h-full flex items-center justify-center bg-[#180E0C] px-[4vw] pt-14 pb-4">
              <div className="w-full max-w-[1160px]">
                <KineticReelPlayer />
              </div>
            </div>
          ) : work.kind === 'vitrine-toy' && work.toyKind ? (
            <div className="w-full h-full">
              <VitrineToyStage toyKind={work.toyKind} expanded />
            </div>
          ) : (
            <div className="w-full h-full">
              <OvenTeaserStage
                work={work}
                preheatState={currentPreheat}
                onNudge={() => onNudgeOven?.(work.index)}
                expanded
              />
            </div>
          )}
        </div>
      </div>

      {/* LOWER 24% MINIMAL FLOATING EDITORIAL DOCK */}
      <div
        className={`relative z-20 flex-1 w-full px-[4vw] flex items-center justify-between gap-6 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          expanded ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'
        }`}
        style={{
          backgroundColor: theme.barBg,
          borderTop: `1px solid ${theme.border}`,
        }}
      >
        {/* Left: Oversized Index + Monumental Display Title */}
        <div
          key={`meta-${work.index}`}
          className={`flex items-baseline gap-5 md:gap-7 min-w-0 ${slideClass}`}
        >
          <span
            className="font-mono text-sm md:text-base font-bold tracking-[0.14em] tabular-nums shrink-0"
            style={{ color: theme.accent }}
          >
            {work.index}
          </span>
          <div className="min-w-0">
            <h2
              id="work-theater-title"
              className="font-headline text-[clamp(1.75rem,3.4vw,3.15rem)] font-bold leading-[1.02] tracking-[-0.025em] uppercase truncate"
              style={{ color: theme.textPrimary }}
            >
              {work.title}
            </h2>
            <p
              className="mt-1.5 font-mono text-[11px] uppercase tracking-[0.14em] truncate"
              style={{ color: theme.textMuted }}
            >
              {work.discipline} · {work.role}
            </p>
          </div>
        </div>

        {/* Right: Pure Typographic Filmstrip Controls + Archive Drawer Toggle */}
        <div className="flex items-center gap-5 md:gap-7 shrink-0">
          {onNavigate && (
            <div className="flex items-center gap-4">
              <button
                id="theater-prev-btn"
                type="button"
                data-cursor-label="PREV"
                onClick={() => onNavigate('prev')}
                className="font-mono text-xs font-bold tracking-[0.14em] uppercase transition-opacity hover:opacity-65 cursor-pointer whitespace-nowrap"
                style={{ color: theme.textPrimary }}
              >
                ← PREV
              </button>
              <span
                aria-hidden="true"
                className="h-3.5 w-[1px]"
                style={{ backgroundColor: theme.border }}
              />
              <button
                id="theater-next-btn"
                type="button"
                data-cursor-label="NEXT"
                onClick={() => onNavigate('next')}
                className="font-mono text-xs font-bold tracking-[0.14em] uppercase transition-opacity hover:opacity-65 cursor-pointer whitespace-nowrap"
                style={{ color: theme.textPrimary }}
              >
                NEXT →
              </button>
            </div>
          )}

          <button
            id="theater-archive-toggle"
            type="button"
            data-cursor-label="INFO"
            aria-expanded={archiveOpen}
            onClick={() => setArchiveOpen((prev) => !prev)}
            className="font-mono text-xs font-bold tracking-[0.14em] uppercase pb-0.5 border-b transition-opacity hover:opacity-75 cursor-pointer whitespace-nowrap"
            style={{
              color: archiveOpen ? theme.accent : theme.textPrimary,
              borderColor: archiveOpen ? theme.accent : theme.border,
            }}
          >
            {archiveOpen ? 'ARCHIVE −' : 'ARCHIVE +'}
          </button>
        </div>
      </div>

      {/* SLIDE-OVER SIDE ARCHIVE DRAWER (Keeps 76% full-bleed stage completely clean until summoned) */}
      <aside
        id="theater-archive-drawer"
        aria-hidden={!archiveOpen}
        className={`fixed top-0 right-0 z-40 h-screen w-full max-w-[440px] px-8 md:px-10 py-10 flex flex-col justify-between backdrop-blur-xl transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          archiveOpen ? 'pointer-events-auto shadow-[-24px_0_64px_rgba(0,0,0,0.28)]' : 'pointer-events-none'
        }`}
        style={{
          transform: archiveOpen ? 'translate3d(0, 0, 0)' : 'translate3d(100%, 0, 0)',
          backgroundColor: theme.drawerBg,
          borderLeft: `1px solid ${theme.border}`,
          color: theme.textPrimary,
        }}
      >
        <div className="flex flex-col gap-8 overflow-y-auto pr-1">
          <div className="flex items-center justify-between pb-5" style={{ borderBottom: `1px solid ${theme.border}` }}>
            <span
              className="font-mono text-[11px] font-bold tracking-[0.16em] uppercase"
              style={{ color: theme.accent }}
            >
              ARCHIVE · {work.index}
            </span>
            <button
              type="button"
              data-cursor-label="CLOSE"
              onClick={() => setArchiveOpen(false)}
              className="font-mono text-[11px] font-bold tracking-[0.14em] uppercase cursor-pointer hover:opacity-70"
              style={{ color: theme.textPrimary }}
            >
              HIDE ✕
            </button>
          </div>

          <div>
            <h3 className="font-headline text-3xl font-bold tracking-[-0.02em] uppercase">
              {work.title}
            </h3>
            <p
              className="mt-2 font-mono text-[11px] uppercase tracking-[0.12em]"
              style={{ color: theme.textMuted }}
            >
              {work.year} · {work.role}
            </p>
          </div>

          <p
            className="font-body text-[15px] leading-[1.8]"
            style={{ color: theme.isDark ? 'rgba(255,246,240,0.84)' : 'rgba(74,52,46,0.86)' }}
          >
            {work.summary}
          </p>

          <div className="flex flex-col gap-3 pt-5" style={{ borderTop: `1px solid ${theme.border}` }}>
            <span
              className="font-mono text-[10px] tracking-[0.16em] uppercase"
              style={{ color: theme.textMuted }}
            >
              SPECIFICATIONS
            </span>
            <div className="flex flex-wrap gap-x-4 gap-y-2 font-mono text-xs">
              {work.stack.map((tech) => (
                <span key={tech} style={{ color: theme.textPrimary }}>
                  {tech}
                </span>
              ))}
            </div>
          </div>

          {work.recipeNote && (
            <div
              className="pt-5 font-body text-sm leading-relaxed"
              style={{
                borderTop: `1px solid ${theme.border}`,
                color: theme.textMuted,
              }}
            >
              {work.recipeNote}
            </div>
          )}
        </div>

        <div
          className="pt-6 flex items-center justify-between"
          style={{ borderTop: `1px solid ${theme.border}` }}
        >
          <span
            className="font-mono text-[11px] tracking-[0.12em] uppercase"
            style={{ color: theme.textMuted }}
          >
            MYUNAME · 2026
          </span>
          {onOpenContact && (
            <button
              type="button"
              data-cursor-label="PING"
              onClick={onOpenContact}
              className="font-mono text-xs font-bold tracking-[0.14em] uppercase cursor-pointer hover:opacity-75"
              style={{ color: theme.accent }}
            >
              WRITE A NOTE →
            </button>
          )}
        </div>
      </aside>
    </div>
  );
};
