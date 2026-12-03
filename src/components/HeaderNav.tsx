import React from 'react';

interface HeaderNavProps {
  activeZone: string;
  onTriggerFever: () => void;
  onScrollTo: (targetId: string) => void;
}

const NAV_ITEMS = [
  { id: 'zone-hero', label: '01 · STAGE' },
  { id: 'zone-intro', label: '02 · ABOUT' },
  { id: 'zone-reel', label: '03 · REEL' },
  { id: 'zone-tape', label: '04 · GALLERY' },
];

export const HeaderNav: React.FC<HeaderNavProps> = ({
  activeZone,
  onTriggerFever,
  onScrollTo,
}) => {
  return (
    <header
      id="site-header"
      className="sticky top-0 z-40 bg-[#FFF8F3]/95 border-b-2 border-[#EED8CC] transition-colors duration-300"
    >
      <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-3.5 flex items-center justify-between gap-gutter-md">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onScrollTo('top');
          }}
          className="inline-flex items-center gap-2.5 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46B78] rounded-full shrink-0"
        >
          <span
            data-design-text-token="mono-md"
            className="font-headline font-extrabold text-base md:text-lg text-[#4A342E] tracking-tight whitespace-nowrap"
          >
            SIGNAL 2026
          </span>
        </a>

        <nav aria-label="页面分区导航" className="hidden md:flex items-center gap-gutter-lg">
          {NAV_ITEMS.map((item) => {
            const isActive = activeZone === item.id;
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                data-act-link={item.id}
                onClick={(e) => {
                  e.preventDefault();
                  onScrollTo(item.id);
                }}
                className={`kinetic-roll font-mono text-mono-sm text-[#4A342E] whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? 'underline decoration-[#E46B78] decoration-2 underline-offset-4 text-[#C94F5D]'
                    : 'hover:text-[#C94F5D]'
                }`}
                data-design-text-token="mono-sm"
              >
                <span className="kinetic-roll-inner" data-hover={item.label}>
                  {item.label}
                </span>
              </a>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            id="shock-mode-btn"
            data-component-id="chip-with-icon"
            data-component-type="chip"
            data-component-variant="with-icon"
            data-cursor-label="BOUNCE"
            type="button"
            onClick={onTriggerFever}
            className="neo-btn group inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#FFE8A3] text-[#4A342E] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46B78]"
          >
            <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
              bolt
            </span>
            <span className="kinetic-roll font-label text-label-sm whitespace-nowrap" data-design-text-token="label-sm">
              <span className="kinetic-roll-inner" data-hover="FEVER">
                FEVER
              </span>
            </span>
          </button>

          <a
            href="#zone-footer"
            onClick={(e) => {
              e.preventDefault();
              onScrollTo('zone-footer');
            }}
            data-component-id="button-primary"
            data-component-type="button"
            data-component-variant="primary"
            data-cursor-label="HELLO"
            className="neo-btn group inline-flex items-center justify-center px-5 py-2 rounded-full bg-[#FFB7B2] text-[#4A342E] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46B78]"
          >
            <span className="kinetic-roll font-label text-label-sm whitespace-nowrap" data-design-text-token="label-sm">
              <span className="kinetic-roll-inner" data-hover="CONTACT">
                CONTACT
              </span>
            </span>
          </a>
        </div>
      </div>
    </header>
  );
};
