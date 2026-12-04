import React, { useEffect, useState } from 'react';

interface ContactModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ContactModal: React.FC<ContactModalProps> = ({ isOpen, onClose }) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [brief, setBrief] = useState('');
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const prevHtml = document.documentElement.style.overflow;
    const prevBody = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    window.dispatchEvent(new CustomEvent('myuname:scroll-lock', { detail: { locked: true } }));

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.documentElement.style.overflow = prevHtml;
      document.body.style.overflow = prevBody;
      window.dispatchEvent(new CustomEvent('myuname:scroll-lock', { detail: { locked: false } }));
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !brief.trim()) return;
    setSubmitted(true);
  };

  const handleResetAndClose = () => {
    setSubmitted(false);
    setName('');
    setEmail('');
    setBrief('');
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="contact-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-gutter-md md:p-gutter-xl bg-[#4A342E]/40 backdrop-blur-sm"
      onClick={handleResetAndClose}
    >
      <div
        className="neo-card relative w-full max-w-lg bg-[#FFFCF9] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-gutter-lg py-3 bg-[#FFE8A3] border-b-2 border-[#EED8CC] flex items-center justify-between">
          <span className="font-mono text-mono-sm font-bold text-[#4A342E]">SIGNAL · DIRECT TRANSMISSION</span>
          <button
            type="button"
            onClick={handleResetAndClose}
            aria-label="关闭联系窗口"
            className="neo-btn px-4 py-1.5 rounded-full bg-[#FFFCF9] text-[#4A342E] font-mono text-mono-sm font-bold cursor-pointer"
          >
            CLOSE ✕
          </button>
        </div>

        <div className="p-gutter-lg md:p-gutter-xl">
          {submitted ? (
            <div className="flex flex-col gap-gutter-md py-gutter-md text-left">
              <span className="font-mono text-mono-sm font-bold text-[#C94F5D]">TRANSMISSION RECEIVED · 2026</span>
              <h3 id="contact-modal-title" className="font-headline text-headline-lg text-[#4A342E]">
                SIGNAL LOCKED.
              </h3>
              <p className="font-body text-body-md text-[#4A342E]">
                感谢 {name} 的联络信号，已记录你的项目简报并将尽快通过 {email} 回复。
              </p>
              <button
                type="button"
                onClick={handleResetAndClose}
                className="neo-btn self-start px-6 py-2.5 rounded-full bg-[#FFB7B2] text-[#4A342E] font-mono text-mono-sm font-bold cursor-pointer"
              >
                DONE ✓
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md text-left">
              <div>
                <h3 id="contact-modal-title" className="font-headline text-headline-lg text-[#4A342E]">
                  LET&apos;S COLLIDE.
                </h3>
                <p className="font-body text-body-md text-[#876960] mt-1">
                  WebGL 交互网站、视觉实验或品牌动效合作。
                </p>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="font-mono text-mono-sm font-bold text-[#4A342E]">01 · NAME</span>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name or studio"
                  className="w-full px-4 py-2.5 rounded-2xl border-2 border-[#EED8CC] bg-[#FFF8F3] font-body text-body-md text-[#4A342E] focus:outline-none focus:border-[#E46B78]"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-mono text-mono-sm font-bold text-[#4A342E]">02 · EMAIL</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="hello@studio.design"
                  className="w-full px-4 py-2.5 rounded-2xl border-2 border-[#EED8CC] bg-[#FFF8F3] font-body text-body-md text-[#4A342E] focus:outline-none focus:border-[#E46B78]"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-mono text-mono-sm font-bold text-[#4A342E]">03 · BRIEF</span>
                <textarea
                  rows={3}
                  required
                  value={brief}
                  onChange={(e) => setBrief(e.target.value)}
                  placeholder="Tell me about the kinetic idea..."
                  className="w-full px-4 py-2.5 rounded-2xl border-2 border-[#EED8CC] bg-[#FFF8F3] font-body text-body-md text-[#4A342E] focus:outline-none focus:border-[#E46B78]"
                />
              </label>

              <button
                type="submit"
                className="neo-btn mt-2 px-6 py-2.5 rounded-full bg-[#FFB7B2] text-[#4A342E] font-mono text-mono-sm font-bold cursor-pointer self-start"
              >
                TRANSMIT SIGNAL →
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
