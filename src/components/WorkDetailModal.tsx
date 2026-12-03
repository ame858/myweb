import React, { useEffect } from 'react';
import { WorkItem } from '../data/portfolioData';
import { ResilientImage } from './ResilientImage';

interface WorkDetailModalProps {
  work: WorkItem | null;
  onClose: () => void;
  onNavigate?: (direction: 'prev' | 'next') => void;
}

export const WorkDetailModal: React.FC<WorkDetailModalProps> = ({ work, onClose, onNavigate }) => {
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
            aria-label="关闭作品详情"
            className="neo-btn px-4 py-1.5 rounded-full bg-[#FFFCF9] text-[#4A342E] font-mono text-mono-sm font-bold cursor-pointer"
          >
            CLOSE ✕
          </button>
        </div>

        {/* Media Viewport */}
        <div className="p-4 pb-0">
          <div
            className="relative w-full h-64 sm:h-80 md:h-[380px] rounded-[22px] border-2 border-[#EED8CC] overflow-hidden flex items-center justify-center"
            style={{ backgroundColor: work.bgHex }}
          >
            {work.kind === 'cover' && work.imageSrc ? (
              <ResilientImage
                src={work.imageSrc}
                alt={work.imageAlt || work.title}
                fallbackLabel={work.title}
                className="w-full h-full object-cover"
              />
            ) : (
              <span
                className={`font-headline text-[120px] leading-none select-none ${
                  work.posterTextClass || 'text-[#4A342E]'
                }`}
              >
                {work.posterNum}
              </span>
            )}
          </div>
        </div>

        {/* Details & Navigation */}
        <div className="p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-md overflow-y-auto">
          <div className="flex flex-col md:flex-row md:items-baseline justify-between gap-gutter-sm">
            <h3 id="work-modal-title" className="font-headline text-headline-lg-mobile md:text-headline-lg text-[#4A342E]">
              {work.title}
            </h3>
            <span className="font-mono text-mono-sm font-bold text-[#C94F5D]">{work.role}</span>
          </div>

          <p className="font-body text-body-md text-[#4A342E]">{work.summary}</p>

          <div className="flex flex-wrap items-center justify-between gap-gutter-md pt-gutter-sm border-t-2 border-[#EED8CC]">
            <div className="font-mono text-mono-sm text-[#876960]">
              {work.stack.join(' · ')}
            </div>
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
