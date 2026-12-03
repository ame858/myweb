import React, { useState } from 'react';

interface FooterCollectorZoneProps {
  userName: string;
  letters: string[];
  binRef: React.RefObject<HTMLDivElement | null>;
  onOpenContact: () => void;
}

const CONTACT_EMAIL = 'hello@myuname.dev';

export const FooterCollectorZone: React.FC<FooterCollectorZoneProps> = ({
  userName,
  letters,
  binRef,
  onOpenContact,
}) => {
  const [copiedEmail, setCopiedEmail] = useState(false);

  const handleCopyEmail = () => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(CONTACT_EMAIL).catch(() => {});
    }
    setCopiedEmail(true);
    window.setTimeout(() => setCopiedEmail(false), 1800);
  };

  const upperChars = letters.length >= 7 ? letters : Array.from(userName.toUpperCase());

  return (
    <footer
      id="zone-footer"
      aria-label="尾屏：左侧 3D 名字饼干台座与右侧极简动态联系区"
      className="relative z-10 max-w-7xl mx-auto px-gutter-md md:px-gutter-xl pt-16 pb-20 md:py-28 min-h-[78vh] flex items-center"
    >
      <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-end">
        {/* LEFT HALF: Pure Open-Air Stage & Sculptural Biscuit Pedestal (No Boxy Frame) */}
        <div className="lg:col-span-6 flex flex-col items-center justify-end">
          <div
            id="collector-bin"
            ref={binRef}
            className="relative w-full min-h-[340px] sm:min-h-[400px] flex flex-col items-center justify-end pb-3 overflow-visible"
          >
            {/* Reduced-motion accessible pyramid stack fallback */}
            <div className="hidden motion-reduce:flex relative z-10 flex-col items-center gap-1 mb-3">
              <span className="font-headline font-extrabold text-3xl text-[#59362E] -rotate-3">
                {upperChars[6] ?? 'E'}
              </span>
              <div className="flex items-center gap-3">
                <span className="font-headline font-extrabold text-3xl text-[#4A342E] rotate-6">
                  {upperChars[4] ?? 'A'}
                </span>
                <span className="font-headline font-extrabold text-3xl text-[#88C986] -rotate-6">
                  {upperChars[5] ?? 'M'}
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                {upperChars.slice(0, 4).map((ch, idx) => (
                  <span
                    key={`reduced-stack-${idx}`}
                    className={`font-headline font-extrabold text-3xl ${
                      idx % 2 === 0 ? 'text-[#59362E]' : 'text-[#96D392]'
                    }`}
                  >
                    {ch}
                  </span>
                ))}
              </div>
            </div>

            {/* Warm Sculptural Biscuit Plinth + Ambient Floor Shadow */}
            <div
              id="footer-pedestal-wrap"
              className="relative z-10 w-[88%] max-w-[440px] flex flex-col items-center will-change-transform motion-reduce:opacity-100 motion-reduce:transform-none"
            >
              <div
                id="stack-pedestal-platform"
                aria-hidden="true"
                className="relative w-full h-9 rounded-full bg-gradient-to-b from-[#FFE0C8] via-[#F9BC95] to-[#EB9D73] border-2 border-[#4A342E]/15 shadow-[0_7px_0_#D18762,0_22px_36px_-10px_rgba(164,96,78,0.34)] flex items-center justify-center"
              >
                <div className="w-[84%] h-1.5 rounded-full bg-[#FFFDF9]/65 -translate-y-1.5" />
              </div>
              <div
                aria-hidden="true"
                className="w-[74%] h-3 mt-4 rounded-full bg-[#4A342E]/10 blur-[6px]"
              />
            </div>
          </div>
        </div>

        {/* RIGHT HALF: Frameless Editorial Contact Composition (Scroll-Driven Fade In/Out) */}
        <div
          id="footer-contact-panel"
          className="lg:col-span-6 flex flex-col justify-end gap-gutter-lg text-left pb-4 lg:pl-8"
        >
          <span
            data-footer-fade="0"
            data-design-text-token="mono-sm"
            className="footer-fade-item font-mono text-mono-sm tracking-widest text-[#876960] uppercase will-change-transform motion-reduce:opacity-100 motion-reduce:transform-none"
          >
            05 · CONTACT
          </span>

          <div
            data-footer-fade="1"
            className="footer-fade-item flex flex-col will-change-transform motion-reduce:opacity-100 motion-reduce:transform-none"
          >
            <h2
              data-design-text-token="display-lg"
              className="font-headline font-extrabold text-display-lg-mobile md:text-display-lg text-[#4A342E] uppercase tracking-tight leading-[0.95]"
            >
              LET&apos;S MAKE
            </h2>
            <p
              data-design-text-token="display-lg"
              className="font-headline font-extrabold text-display-lg-mobile md:text-display-lg text-[#E46B78] uppercase tracking-tight leading-[0.95]"
            >
              SOMETHING SWEET.
            </p>
          </div>

          <div
            data-footer-fade="2"
            className="footer-fade-item flex flex-wrap items-baseline gap-4 pt-gutter-sm will-change-transform motion-reduce:opacity-100 motion-reduce:transform-none"
          >
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              data-cursor-label="MAIL"
              className="group relative font-headline text-2xl sm:text-3xl font-bold text-[#4A342E] hover:text-[#C94F5D] transition-colors pb-1"
            >
              <span>{CONTACT_EMAIL}</span>
              <span className="absolute left-0 right-0 bottom-0 h-[2px] bg-[#EED8CC] group-hover:bg-[#E46B78] transition-colors" />
            </a>

            <button
              type="button"
              data-cursor-label="COPY"
              onClick={handleCopyEmail}
              className="font-mono text-xs font-bold tracking-wider text-[#876960] hover:text-[#4A342E] transition-colors cursor-pointer whitespace-nowrap"
            >
              {copiedEmail ? 'COPIED ✓' : 'COPY ↗'}
            </button>
          </div>

          <div
            data-footer-fade="3"
            className="footer-fade-item flex flex-wrap items-center gap-x-8 gap-y-3 pt-gutter-md border-t border-[#EED8CC] will-change-transform motion-reduce:opacity-100 motion-reduce:transform-none"
          >
            <a
              href="https://github.com/myuname"
              target="_blank"
              rel="noopener noreferrer"
              data-cursor-label="OPEN"
              className="kinetic-roll font-mono text-xs font-bold tracking-wider text-[#4A342E] hover:text-[#C94F5D] transition-colors whitespace-nowrap shrink-0"
            >
              <span className="kinetic-roll-inner" data-hover="GITHUB ↗">
                GITHUB ↗
              </span>
            </a>

            <a
              href="https://x.com/myuname"
              target="_blank"
              rel="noopener noreferrer"
              data-cursor-label="OPEN"
              className="kinetic-roll font-mono text-xs font-bold tracking-wider text-[#4A342E] hover:text-[#C94F5D] transition-colors whitespace-nowrap shrink-0"
            >
              <span className="kinetic-roll-inner" data-hover="X / TWITTER ↗">
                X / TWITTER ↗
              </span>
            </a>

            <button
              type="button"
              data-cursor-label="PING"
              onClick={onOpenContact}
              className="kinetic-roll font-mono text-xs font-bold tracking-wider text-[#C94F5D] hover:text-[#4A342E] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span className="kinetic-roll-inner" data-hover="WRITE A NOTE →">
                WRITE A NOTE →
              </span>
            </button>

            <span className="ml-auto font-mono text-xs text-[#876960] whitespace-nowrap">
              {userName} · 2026
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
};
