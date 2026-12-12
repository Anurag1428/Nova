import React, { useEffect } from 'react';
import { SALON_CONFIG } from '../data/salonData';

export type LegalTab = 'privacy' | 'terms';

interface LegalModalProps {
  activeTab: LegalTab | null;
  onChangeTab: (tab: LegalTab) => void;
  onClose: () => void;
}

export const LegalModal: React.FC<LegalModalProps> = ({
  activeTab,
  onChangeTab,
  onClose,
}) => {
  useEffect(() => {
    if (!activeTab) return;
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
  }, [activeTab, onClose]);

  if (!activeTab) return null;

  const { contact } = SALON_CONFIG;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      data-testid="legal-policy-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs text-[#18224B]"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl max-h-[86vh] overflow-y-auto bg-[#FBF9F5] border border-[#18224B]/15 shadow-2xl p-6 sm:p-9 space-y-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#18224B]/12 pb-4">
          <div className="space-y-1">
            <span className="font-basel text-[10px] uppercase tracking-[0.18em] text-[#9E7F4F] font-semibold block">
              NOVA Unisex Salon &amp; Makeup Studio · Lucknow
            </span>
            <h2
              id="legal-modal-title"
              className="font-serif-editorial text-2xl sm:text-3xl font-light text-[#18224B]"
            >
              {activeTab === 'privacy' ? 'Privacy & Data Protection Policy' : 'Sanctuary Terms of Use'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close legal policy modal"
            className="font-basel text-xs uppercase tracking-[0.1em] text-[#18224B]/60 hover:text-[#18224B] cursor-pointer p-1 shrink-0"
          >
            ✕ Close
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="flex gap-2 border-b border-[#18224B]/10 pb-3">
          <button
            type="button"
            onClick={() => onChangeTab('privacy')}
            className={`px-3.5 py-1.5 text-[11px] font-basel uppercase tracking-[0.1em] cursor-pointer border transition-colors ${
              activeTab === 'privacy'
                ? 'bg-[#18224B] text-[#FBF9F5] border-[#18224B]'
                : 'bg-white text-[#18224B]/70 border-[#18224B]/20 hover:text-[#18224B]'
            }`}
          >
            Privacy Policy
          </button>
          <button
            type="button"
            onClick={() => onChangeTab('terms')}
            className={`px-3.5 py-1.5 text-[11px] font-basel uppercase tracking-[0.1em] cursor-pointer border transition-colors ${
              activeTab === 'terms'
                ? 'bg-[#18224B] text-[#FBF9F5] border-[#18224B]'
                : 'bg-white text-[#18224B]/70 border-[#18224B]/20 hover:text-[#18224B]'
            }`}
          >
            Terms of Use
          </button>
        </div>

        {activeTab === 'privacy' ? (
          <div className="space-y-4 font-basel text-[13px] leading-[1.65] text-[#18224B]/85">
            <p>
              At <strong>NOVA Unisex Salon &amp; Makeup Studio</strong> (Sector 16, Vrindavan Colony, Lucknow),
              we respect your privacy in alignment with India’s Digital Personal Data Protection (DPDP) principles.
            </p>
            <div className="space-y-1.5">
              <h3 className="font-serif-editorial text-lg text-[#18224B]">1. Consultation Details We Collect</h3>
              <p>
                When you reserve an appointment or claim a welcome privilege voucher, we collect your name,
                WhatsApp/mobile number, selected service, and preferred timing strictly to schedule and confirm your visit.
              </p>
            </div>
            <div className="space-y-1.5">
              <h3 className="font-serif-editorial text-lg text-[#18224B]">2. How Your Data Is Handled</h3>
              <p>
                Your reservation inquiry is transmitted securely over HTTPS through our server proxy to our private
                reception ledger and optionally forwarded via your own WhatsApp message to{' '}
                <span className="font-mono-tabular">{contact.phoneDisplay}</span>. We never store your phone number or
                personal inquiry history inside persistent browser <code>localStorage</code>, nor do we sell or share guest data with advertisers.
              </p>
            </div>
            <div className="space-y-1.5">
              <h3 className="font-serif-editorial text-lg text-[#18224B]">3. Cookies &amp; Access Requests</h3>
              <p>
                This website uses zero third-party advertising trackers. To update or delete your inquiry details from reception records,
                email <a href={`mailto:${contact.email}`} className="underline">{contact.email}</a> or call{' '}
                <a href={contact.phoneHref} className="underline">{contact.phoneDisplay}</a>.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-4 font-basel text-[13px] leading-[1.65] text-[#18224B]/85">
            <div className="space-y-1.5">
              <h3 className="font-serif-editorial text-lg text-[#18224B]">1. Appointments &amp; Confirmation</h3>
              <p>
                Online booking submissions serve as priority reservation requests. Appointments are finalized once our
                front desk confirms suite availability via WhatsApp or phone call ({contact.phoneDisplay}).
              </p>
            </div>
            <div className="space-y-1.5">
              <h3 className="font-serif-editorial text-lg text-[#18224B]">2. Personalized Consultations</h3>
              <p>
                Hair, clinical skin (O3+, Kanpeki, Casmara, HydraBoost), and bridal services are tailored individually based on
                hair length, density, and skin condition evaluated during your in-salon consultation.
              </p>
            </div>
            <div className="space-y-1.5">
              <h3 className="font-serif-editorial text-lg text-[#18224B]">3. Welcome Privilege Vouchers</h3>
              <p>
                Promotional credits (where active) are limited to one redemption per first-time guest on qualifying
                in-salon rituals at our Kingship by Kahlon sanctuary and cannot be exchanged for cash.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
