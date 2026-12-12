import React, { useEffect, useState } from 'react';
import { SALON_CONFIG } from '../data/salonData';

interface CreatorModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CreatorModal: React.FC<CreatorModalProps> = ({ isOpen, onClose }) => {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const { brand } = SALON_CONFIG;

  const handleCopyUrl = () => {
    if (typeof window !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(window.location.origin).catch(() => {});
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="creator-colophon-title"
      data-testid="creator-colophon-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#121620]/55 backdrop-blur-xs text-[#18224B]"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg max-h-[90svh] overflow-y-auto bg-[#FBF9F5] border border-[#18224B]/15 shadow-2xl p-6 sm:p-10 space-y-6 sm:space-y-7"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#18224B]/10 pb-5">
          <div className="space-y-1.5">
            <span className="font-basel text-[10px] uppercase tracking-[0.2em] text-[#9E7F4F] block">
              Digital Craft &amp; Architecture
            </span>
            <h2
              id="creator-colophon-title"
              className="font-serif-editorial text-3xl font-light tracking-[-0.02em] text-[#18224B]"
            >
              Site by <span className="italic">{brand.creatorName}</span>
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close site credits"
            className="font-basel text-[11px] uppercase tracking-[0.08em] text-[#18224B]/55 hover:text-[#18224B] cursor-pointer p-1 transition-colors"
          >
            Close
          </button>
        </div>

        <p className="font-basel text-[13px] leading-[1.68] text-[#18224B]/80">
          Designed, choreographed, and engineered independently for{' '}
          <span className="text-[#18224B] font-medium">NOVA Unisex Salon &amp; Makeup Studio</span>.
          Built with bespoke HTML5 3D canvas physics, fluid editorial page transitions, and serverless
          edge infrastructure.
        </p>

        {/* Minimal Ledger matching the Footer A. / C. / S. typography */}
        <dl className="space-y-3 border-t border-b border-[#18224B]/10 py-5 font-basel text-[12px]">
          <div className="grid grid-cols-[90px_1fr] items-baseline gap-2">
            <dt className="text-[#18224B]/45 uppercase text-[10px] tracking-[0.12em]">Architect</dt>
            <dd className="text-[#18224B] font-serif-editorial text-[16px]">
              {brand.creatorName}
            </dd>
          </div>
          <div className="grid grid-cols-[90px_1fr] items-baseline gap-2">
            <dt className="text-[#18224B]/45 uppercase text-[10px] tracking-[0.12em]">Scope</dt>
            <dd className="text-[#18224B]/85">
              UI Direction · Motion Choreography · Full-Stack Engineering
            </dd>
          </div>
          <div className="grid grid-cols-[90px_1fr] items-baseline gap-2">
            <dt className="text-[#18224B]/45 uppercase text-[10px] tracking-[0.12em]">Stack</dt>
            <dd className="font-mono-tabular text-[11px] text-[#18224B]/75">
              React 19 · TypeScript · GSAP · HTML5 Canvas · Cloudflare Edge
            </dd>
          </div>
        </dl>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          <button
            type="button"
            onClick={handleCopyUrl}
            className="font-basel text-[11px] uppercase tracking-[0.1em] text-[#18224B]/70 border-b border-[#18224B]/25 pb-0.5 hover:text-[#18224B] hover:border-[#18224B] cursor-pointer transition-colors"
          >
            {copied ? '✓ Portfolio Link Copied' : 'Copy Portfolio Link'}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="font-basel text-[11px] uppercase tracking-[0.12em] px-5 py-2.5 bg-[#18224B] text-[#FBF9F5] hover:bg-[#233168] cursor-pointer transition-colors"
          >
            Return to Sanctuary
          </button>
        </div>
      </div>
    </div>
  );
};
