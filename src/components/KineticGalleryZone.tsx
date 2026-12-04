import React, { useState } from 'react';
import { SELECTED_WORKS, WorkItem } from '../data/portfolioData';
import { computeCardTilt, computePreviewShiftY, wrapIndex } from '../utils/editorialIndex';
import { OvenPreheatState } from '../utils/vitrineLab';
import { OvenTeaserStage, VitrineToyStage } from './VitrineToys';

interface KineticGalleryZoneProps {
  onSelectWork: (work: WorkItem) => void;
  preheatMap: Record<string, OvenPreheatState>;
  onNudgeOven: (workIndex: string) => void;
}

export const KineticGalleryZone: React.FC<KineticGalleryZoneProps> = ({
  onSelectWork,
  preheatMap,
  onNudgeOven,
}) => {
  const [activeIdx, setActiveIdx] = useState<number>(0);
  const [tilt, setTilt] = useState<{ rotateX: number; rotateY: number }>({
    rotateX: 0,
    rotateY: 0,
  });

  const activeWork = SELECTED_WORKS[activeIdx] ?? SELECTED_WORKS[0];
  const activePreheat: OvenPreheatState = preheatMap[activeWork.index] ?? {
    nudges: 0,
    userNudged: false,
  };
  const shiftY = computePreviewShiftY(activeIdx, SELECTED_WORKS.length, 30);

  const handlePreviewPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
    setTilt(computeCardTilt(nx, ny, 3.2));
  };

  const handleRowKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = wrapIndex(idx, 1, SELECTED_WORKS.length);
      setActiveIdx(next);
      document.getElementById(`editorial-row-${SELECTED_WORKS[next].index}`)?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = wrapIndex(idx, -1, SELECTED_WORKS.length);
      setActiveIdx(prev);
      document.getElementById(`editorial-row-${SELECTED_WORKS[prev].index}`)?.focus();
    }
  };

  return (
    <section
      id="zone-tape"
      aria-label="第四屏：极简杂志目录与悬停浮现大片预览"
      className="relative z-10 w-full text-[#4A342E] py-24 md:py-36 overflow-x-clip border-t border-[#E6D2C5] bg-[#FFF8F3]"
    >
      <div className="max-w-[1520px] mx-auto px-[5vw]">
        {/* Minimalist Editorial Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-8 pb-12 md:pb-16">
          <div>
            <span
              data-design-text-token="mono-sm"
              className="font-mono text-xs tracking-[0.16em] uppercase text-[#876960] block mb-3"
            >
              04 · SELECTED STUDIES · 视觉研究索引
            </span>
            <h2
              id="gallery-diag-title"
              data-design-text-token="display-lg"
              className="font-headline text-[clamp(2.8rem,6.2vw,5.4rem)] leading-[0.94] tracking-[-0.03em] text-[#4A342E] will-change-transform"
            >
              CRAFT INDEX.
            </h2>
          </div>

          <div className="flex flex-col md:items-end gap-2 max-w-[36ch]">
            <p className="font-body text-sm md:text-[15px] text-[#7A5E56] md:text-right leading-relaxed">
              不急着用凑数的商业案例填满页面——先以目录形式收录 4 组正在打磨的 3D 影像、丝绸着色器与触觉实验。
            </p>
            <span className="font-mono text-[11px] tracking-[0.14em] uppercase text-[#876960]">
              0{SELECTED_WORKS.length} STUDIES · HOVER TO PREVIEW
            </span>
          </div>
        </div>

        {/* Asymmetric 12-Col Editorial Split: Left Hairline Index + Right Floating Cinema Preview */}
        <div
          id="lusion-gallery-stage"
          className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start"
        >
          {/* Left 7 Columns: Minimalist Serif Directory List */}
          <div className="lg:col-span-7 flex flex-col border-t border-[#E5CFC2]">
            {SELECTED_WORKS.map((work, idx) => {
              const isActive = idx === activeIdx;
              const isOven = work.status === 'oven';

              return (
                <div
                  key={work.index}
                  className="relative border-b border-[#E5CFC2]"
                  data-lusion-index={work.index}
                >
                  {/* Sweeping strawberry-rose bottom accent rule on active row */}
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute left-0 bottom-[-1px] h-[1.5px] bg-[#E46B78] transition-all duration-500 ease-out ${
                      isActive ? 'w-full opacity-100' : 'w-0 opacity-0'
                    }`}
                  />

                  <button
                    id={`editorial-row-${work.index}`}
                    type="button"
                    data-cursor-label={work.cursorLabel}
                    aria-label={`预览并打开 ${work.title}（${work.subtitleCn}）`}
                    aria-current={isActive ? 'true' : undefined}
                    onMouseEnter={() => setActiveIdx(idx)}
                    onFocus={() => setActiveIdx(idx)}
                    onKeyDown={(e) => handleRowKeyDown(e, idx)}
                    onClick={() => onSelectWork(work)}
                    className={`group w-full text-left py-7 md:py-9 flex flex-col sm:flex-row sm:items-baseline justify-between gap-3 sm:gap-6 cursor-pointer transition-opacity duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46B78] focus-visible:ring-offset-4 focus-visible:ring-offset-[#FFF8F3] ${
                      isActive ? 'opacity-100' : 'opacity-45 hover:opacity-100'
                    }`}
                  >
                    <div className="flex items-baseline gap-4 md:gap-6 min-w-0">
                      <span
                        className={`font-mono text-xs md:text-sm font-bold tracking-wider shrink-0 transition-colors duration-300 ${
                          isActive ? 'text-[#E46B78]' : 'text-[#876960]'
                        }`}
                      >
                        {work.index}
                      </span>

                      <div
                        className={`min-w-0 transition-transform duration-500 ease-out ${
                          isActive ? 'translate-x-2' : 'translate-x-0'
                        }`}
                      >
                        <h3
                          className={`font-headline text-[clamp(1.6rem,2.55vw,2.55rem)] leading-[1.08] tracking-[-0.025em] text-[#4A342E] ${
                            isOven ? 'italic font-normal' : 'font-bold'
                          }`}
                        >
                          {work.title}
                        </h3>
                        <p className="mt-1.5 font-body text-xs md:text-sm text-[#876960]">
                          {work.subtitleCn}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-5 pl-8 sm:pl-0 shrink-0">
                      <div className="flex flex-col sm:items-end">
                        <span className="font-mono text-[11px] tracking-[0.08em] uppercase text-[#7A5E56]">
                          {work.discipline}
                        </span>
                        <span className="font-mono text-[10px] tracking-[0.12em] uppercase text-[#A0847B] mt-0.5">
                          {work.year}
                        </span>
                      </div>

                      <span
                        aria-hidden="true"
                        className={`font-mono text-base transition-all duration-300 ${
                          isActive
                            ? 'text-[#E46B78] translate-x-1 -translate-y-1'
                            : 'text-[#876960]/60'
                        }`}
                      >
                        ↗
                      </span>
                    </div>
                  </button>
                </div>
              );
            })}
          </div>

          {/* Right 5 Columns: Sticky Frameless Cinema Preview Stage */}
          <div className="lg:col-span-5 lg:sticky lg:top-[14vh] lg:pt-4">
            <div
              className="will-change-transform transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                transform: `translate3d(0, ${shiftY.toFixed(1)}px, 0)`,
              }}
            >
              <div
                onPointerMove={handlePreviewPointerMove}
                onPointerLeave={() => setTilt({ rotateX: 0, rotateY: 0 })}
                style={{ perspective: '1200px' }}
              >
                <div
                  data-testid="editorial-preview-stage"
                  data-active-study={activeWork.index}
                  className={`relative w-full aspect-[16/10] rounded-[24px] overflow-hidden shadow-[0_30px_70px_-22px_rgba(74,52,46,0.24)] border transition-transform duration-300 ease-out will-change-transform ${
                    activeWork.status === 'oven'
                      ? 'border-dashed border-[#DFC2B4]'
                      : 'border-[#EED8CC]/90'
                  }`}
                  style={{
                    backgroundColor: activeWork.bgHex,
                    transform: `rotateX(${tilt.rotateX}deg) rotateY(${tilt.rotateY}deg)`,
                  }}
                >
                  {activeWork.kind === 'cinema-film' && activeWork.videoSrc ? (
                    <div
                      role="button"
                      tabIndex={0}
                      data-cursor-label="WATCH"
                      aria-label={`打开 ${activeWork.title} 完整有声播放器`}
                      onClick={() => onSelectWork(activeWork)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectWork(activeWork);
                        }
                      }}
                      className="relative w-full h-full cursor-pointer group"
                    >
                      <video
                        key={activeWork.videoSrc}
                        src={activeWork.videoSrc}
                        autoPlay
                        loop
                        muted
                        playsInline
                        preload="auto"
                        aria-label={activeWork.imageAlt || activeWork.title}
                        className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                      />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 px-5 py-4 bg-gradient-to-t from-[#2A1814]/65 via-[#2A1814]/20 to-transparent flex items-center justify-between text-[11px] font-mono tracking-wider text-[#FFF8F3]/92">
                        <span>{activeWork.statusLabel}</span>
                        <span>CLICK FOR SOUND ↗</span>
                      </div>
                    </div>
                  ) : activeWork.kind === 'vitrine-toy' && activeWork.toyKind ? (
                    <VitrineToyStage key={activeWork.toyKind} toyKind={activeWork.toyKind} />
                  ) : (
                    <OvenTeaserStage
                      key={activeWork.index}
                      work={activeWork}
                      preheatState={activePreheat}
                      onNudge={() => onNudgeOven(activeWork.index)}
                    />
                  )}
                </div>
              </div>

              {/* Minimalist Editorial Caption Strip Under Floating Preview */}
              <div className="mt-4 px-1 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="font-mono text-[11px] tracking-[0.12em] uppercase text-[#876960]">
                    {activeWork.index} / 0{SELECTED_WORKS.length} · {activeWork.statusLabel}
                  </div>
                  <div className="font-body text-sm text-[#4A342E] truncate mt-0.5">
                    {activeWork.role}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectWork(activeWork)}
                  aria-label={`展开查看 ${activeWork.title}`}
                  className="shrink-0 font-mono text-xs font-bold tracking-[0.1em] uppercase text-[#4A342E] hover:text-[#E46B78] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46B78] rounded px-2 py-1"
                >
                  {activeWork.kind === 'cinema-film'
                    ? 'FULL FILM ↗'
                    : activeWork.status === 'oven'
                      ? 'RECIPE NOTE ↗'
                      : 'EXPAND ↗'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
