import React, { useEffect } from 'react';
import { WorkItem } from '../data/portfolioData';
import { OvenPreheatState } from '../utils/vitrineLab';
import { KineticReelPlayer } from './KineticReelPlayer';
import { OvenTeaserStage, VitrineToyStage } from './VitrineToys';

interface WorkDetailModalProps {
  work: WorkItem | null;
  onClose: () => void;
  onNavigate?: (direction: 'prev' | 'next') => void;
  preheatState?: OvenPreheatState;
  onNudgeOven?: (workIndex: string) => void;
  onOpenContact?: () => void;
}

export const WorkDetailModal: React.FC<WorkDetailModalProps> = ({
  work,
  onClose,
  onNavigate,
  preheatState,
  onNudgeOven,
  onOpenContact,
}) => {
  useEffect(() => {
    if (!work) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && onNavigate) onNavigate('prev');
      if (e.key === 'ArrowRight' && onNavigate) onNavigate('next');
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [work, onClose, onNavigate]);

  if (!work) return null;

  const currentPreheat: OvenPreheatState = preheatState ?? { nudges: 0, userNudged: false };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="work-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-gutter-md md:p-gutter-xl bg-[#4A342E]/40 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="neo-card relative w-full max-w-4xl bg-[#FFFCF9] overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Chrome Bar */}
        <div
          className={`px-gutter-lg py-3 ${work.headerBgClass} border-b-2 border-[#EED8CC] flex items-center justify-between gap-gutter-sm`}
        >
          <span className={`font-mono text-mono-sm font-bold ${work.headerTextClass}`}>
            {work.kicker} · {work.year}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭橱窗详情"
            className="neo-btn px-4 py-1.5 rounded-full bg-[#FFFCF9] text-[#4A342E] font-mono text-mono-sm font-bold cursor-pointer"
          >
            CLOSE ✕
          </button>
        </div>

        {/* Interactive Stage Viewport */}
        <div className="p-4 pb-0">
          <div
            className={`relative w-full rounded-[22px] border-2 ${
              work.status === 'oven' ? 'border-dashed border-[#DFC2B4]' : 'border-[#EED8CC]'
            } overflow-hidden flex items-center justify-center ${
              work.kind === 'kinetic-reel'
                ? 'h-auto'
                : work.kind === 'cinema-film'
                  ? 'aspect-video'
                  : 'h-72 sm:h-80 md:h-[380px]'
            }`}
            style={{ backgroundColor: work.bgHex }}
          >
            {work.kind === 'cinema-film' && work.videoSrc ? (
              <video
                src={work.videoSrc}
                autoPlay
                loop
                playsInline
                controls
                aria-label={work.imageAlt || work.title}
                className="w-full h-full object-cover"
              />
            ) : work.kind === 'kinetic-reel' ? (
              <KineticReelPlayer />
            ) : work.kind === 'vitrine-toy' && work.toyKind ? (
              <VitrineToyStage toyKind={work.toyKind} expanded />
            ) : (
              <OvenTeaserStage
                work={work}
                preheatState={currentPreheat}
                onNudge={() => onNudgeOven?.(work.index)}
                expanded
              />
            )}
          </div>
        </div>

        {/* Details, Recipe Note & Navigation */}
        <div className="p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-sm overflow-y-auto">
          <div className="flex flex-col md:flex-row md:items-baseline justify-between gap-gutter-sm">
            <div>
              <h3
                id="work-modal-title"
                className="font-headline text-headline-lg-mobile md:text-headline-lg text-[#4A342E] whitespace-nowrap"
              >
                {work.title}
              </h3>
              <p className="font-body text-sm text-[#876960] mt-0.5">{work.subtitleCn}</p>
            </div>
            <span className="font-mono text-mono-sm font-bold text-[#C94F5D] whitespace-nowrap shrink-0">
              {work.role}
            </span>
          </div>

          <p className="font-body text-body-md text-[#4A342E] leading-relaxed">{work.summary}</p>

          {work.recipeNote && (
            <div className="rounded-2xl bg-[#FFF6EE] border border-[#EED8CC] px-4 py-3 text-sm font-body text-[#6E534B] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span>{work.recipeNote}</span>
              {onOpenContact && (
                <button
                  type="button"
                  onClick={onOpenContact}
                  className="neo-btn shrink-0 px-4 py-1.5 rounded-full bg-[#E46B78] text-[#FFF8F3] font-mono text-mono-sm font-bold cursor-pointer"
                >
                  WRITE A NOTE →
                </button>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-gutter-md pt-gutter-sm border-t-2 border-[#EED8CC]">
            <div className="font-mono text-mono-sm text-[#876960]">{work.stack.join(' · ')}</div>
            {onNavigate && (
              <div className="flex items-center gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => onNavigate('prev')}
                  className="neo-btn px-4 py-1.5 rounded-full bg-[#FFF8F3] text-[#4A342E] font-mono text-mono-sm font-bold cursor-pointer"
                >
                  ← PREV
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('next')}
                  className="neo-btn px-4 py-1.5 rounded-full bg-[#FFE8A3] text-[#4A342E] font-mono text-mono-sm font-bold cursor-pointer"
                >
                  NEXT →
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
