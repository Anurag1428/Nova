import React, { useEffect, useRef, useState } from 'react';
import {
  saveCapturedLead,
  submitVipPrivilegeClaim,
  generateClientFallbackVoucherCode,
} from '../utils/leadCapture';
import { SALON_CONFIG } from '../data/salonData';
import { useLiveSalonSettings } from '../utils/liveSalonSettings';

interface VipPrivilegeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApplyToBooking: (clientName: string, clientPhone: string, voucherCode: string) => void;
}

const VIP_STORAGE_DISMISSED = 'nova_vip_privilege_dismissed_v1';
const VIP_STORAGE_CLAIMED = 'nova_vip_privilege_claimed_v1';
const VIP_STORAGE_CODE = 'nova_vip_issued_code_v1';

export const VipPrivilegeModal: React.FC<VipPrivilegeModalProps> = ({
  isOpen,
  onClose,
  onApplyToBooking,
}) => {
  const liveSettings = useLiveSalonSettings();
  const voucherAmount = liveSettings.voucherAmount;
  const defaultVoucherCode = liveSettings.voucherCode;

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isClaimed, setIsClaimed] = useState(false);
  const [isAlreadyRedeemed, setIsAlreadyRedeemed] = useState(false);
  const [isAlreadyActiveNotice, setIsAlreadyActiveNotice] = useState(false);
  const [issuedCode, setIssuedCode] = useState<string>(defaultVoucherCode);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [websiteTrap, setWebsiteTrap] = useState('');
  const vipLeadIdRef = useRef<string | null>(null);
  const openedAtRef = useRef<number>(Date.now());

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const claimed = window.localStorage.getItem(VIP_STORAGE_CLAIMED);
      const savedCode = window.localStorage.getItem(VIP_STORAGE_CODE);
      if (claimed && savedCode) {
        setIssuedCode(savedCode);
        setIsClaimed(true);
      }
    }
    if (isOpen) {
      openedAtRef.current = Date.now();
      setWebsiteTrap('');
    }
  }, [isOpen]);

  if (!isOpen || !liveSettings.isPopupActive) return null;

  const handleDismiss = () => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(VIP_STORAGE_DISMISSED, 'true');
    }
    onClose();
  };

  const handleUseAnotherNumber = () => {
    setIsClaimed(false);
    setIsAlreadyRedeemed(false);
    setIsAlreadyActiveNotice(false);
    setError(null);
    setPhone('');
  };

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();

    // Silent drop if automated bot filled the hidden honeypot input
    if (websiteTrap.trim().length > 0) {
      setIsClaimed(true);
      return;
    }

    const cleanPhone = phone.replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      setError('Please enter a valid 10-digit WhatsApp mobile number.');
      return;
    }

    setError(null);
    setIsAlreadyRedeemed(false);
    setIsAlreadyActiveNotice(false);
    setIsSubmitting(true);

    const elapsedMs = Date.now() - openedAtRef.current;
    const clientName = name.trim() || 'Sanctuary Guest';
    const last10 = cleanPhone.slice(-10);
    const formattedPhone =
      last10.length === 10 ? `+91 ${last10.slice(0, 5)} ${last10.slice(5)}` : `+${cleanPhone}`;

    // 1. Keep in-memory session record (zero PII persisted to browser storage)
    const lead = saveCapturedLead({
      id: vipLeadIdRef.current || undefined,
      referenceCode: defaultVoucherCode,
      clientName,
      clientPhone: formattedPhone,
      clientEmail: '',
      ritualName: 'Signature Facial',
      categoryId: 'vip',
      duration: 'Flexible',
      examplePrice: `₹${voucherAmount} Credit`,
      preferredDate: new Date().toISOString().split('T')[0],
      preferredTime: 'Flexible',
      notes: `Claimed ₹${voucherAmount} VIP Welcome Privilege Voucher`,
      status: 'vip_privilege_claimed',
      sentNotification: false,
    });

    vipLeadIdRef.current = lead.id;

    // 2. Verify against Airtable VIP table (blocks already redeemed, reuses active code, or mints new unique code)
    const result = await submitVipPrivilegeClaim(lead, { honeypot: websiteTrap, elapsedMs });

    setIsSubmitting(false);

    if (result.alreadyRedeemed) {
      setIsAlreadyRedeemed(true);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(VIP_STORAGE_DISMISSED, 'true');
      }
      return;
    }

    const finalCode = result.voucherCode || generateClientFallbackVoucherCode(voucherAmount);
    setIssuedCode(finalCode);
    setIsAlreadyActiveNotice(Boolean(result.alreadyActive));

    if (typeof window !== 'undefined') {
      window.localStorage.setItem(VIP_STORAGE_CLAIMED, 'claimed');
      window.localStorage.setItem(VIP_STORAGE_CODE, finalCode);
      window.localStorage.setItem(VIP_STORAGE_DISMISSED, 'true');
    }

    setIsClaimed(true);
  };

  const handleBookWithCredit = () => {
    onApplyToBooking(name.trim(), phone.trim(), issuedCode);
    onClose();
  };

  const cleanAdminPhone = SALON_CONFIG.contact.phoneHref.replace(/\D/g, '') || '919196355139';
  const whatsAppVoucherText = encodeURIComponent(
    `Hello NOVA Sanctuary, I would like to claim my ₹${voucherAmount} Welcome Privilege voucher.\nCode: ${issuedCode}\nName: ${name.trim() || 'Guest'}${phone.trim() ? `\nMobile: ${phone.trim()}` : ''}`
  );
  const whatsAppVoucherUrl = `https://wa.me/${cleanAdminPhone}?text=${whatsAppVoucherText}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="vip-privilege-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs text-[#18224B] animate-fade-in"
    >
      <div className="relative w-full max-w-lg max-h-[92dvh] overflow-y-auto overscroll-y-contain bg-[#FBF9F5] border-2 border-[#C5B393] shadow-2xl p-5 sm:p-8 safe-pb">
        {/* Close Button */}
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Close privilege modal"
          className="absolute top-4 right-4 font-basel text-xs uppercase tracking-[0.1em] text-[#18224B]/50 hover:text-[#18224B] transition-colors p-2 cursor-pointer"
        >
          ✕ Close
        </button>

        {isAlreadyRedeemed ? (
          /* ALREADY REDEEMED GUARD STATE */
          <div className="space-y-6 text-center pt-2">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#C5B393]/20 text-[#9E7F4F] text-lg font-medium">
              ✦
            </div>

            <div className="space-y-2">
              <span className="font-basel text-[10.5px] uppercase tracking-[0.2em] text-[#9E7F4F] font-semibold block">
                1-Time Per Number · Already Used
              </span>
              <h2 className="font-serif-editorial text-3xl text-[#18224B]">
                Welcome Back to NOVA
              </h2>
              <p className="font-basel text-[13px] leading-[1.6] text-[#18224B]/75 max-w-sm mx-auto">
                Our ₹{voucherAmount} first-visit privilege has already been redeemed on this mobile number. We would still love to host you for your next ritual!
              </p>
            </div>

            <div className="space-y-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  onApplyToBooking(name.trim(), phone.trim(), '');
                  onClose();
                }}
                className="w-full font-basel cursor-pointer py-3.5 px-6 text-xs uppercase tracking-[0.12em] bg-[#18224B] text-white hover:bg-[#2A3772] transition-colors font-medium"
              >
                Book Your Next Visit →
              </button>
              <button
                type="button"
                onClick={handleUseAnotherNumber}
                className="font-basel text-[11px] uppercase tracking-[0.1em] text-[#18224B]/60 hover:text-[#18224B] underline underline-offset-4 cursor-pointer py-1"
              >
                Try another mobile number
              </button>
            </div>
          </div>
        ) : !isClaimed ? (
          /* CLAIM FORM */
          <div className="space-y-6">
            <div className="space-y-2">
              <span className="font-basel inline-flex items-center gap-1.5 pr-16 text-[10px] uppercase tracking-[0.2em] text-[#9E7F4F] font-semibold">
                <span>✦</span>
                <span>Exclusive Sanctuary Privilege · Lucknow</span>
              </span>
              <h2
                id="vip-privilege-title"
                className="font-serif-editorial text-3xl sm:text-4xl font-light leading-[1.1] tracking-[-0.025em] text-[#18224B]"
              >
                The ₹{voucherAmount} Welcome Privilege
              </h2>
              <p className="font-basel text-[13px] leading-[1.6] text-[#18224B]/75 pt-1">
                Receive a personal <strong className="font-semibold text-[#18224B]">₹{voucherAmount} welcome credit</strong> towards your first signature ritual (Facials, Nail Artistry, Makeup, or Hair) at Kingship by Kahlon, Lucknow.
              </p>
            </div>

            <form onSubmit={handleClaim} noValidate className="space-y-4">
              {/* Invisible anti-bot honeypot field */}
              <input
                type="text"
                name="company_website"
                aria-hidden="true"
                tabIndex={-1}
                autoComplete="off"
                value={websiteTrap}
                onChange={(e) => setWebsiteTrap(e.target.value)}
                className="fixed -left-[9999px] top-0 h-0 w-0 opacity-0 pointer-events-none"
              />
              {/* Full Name Input with Autofill */}
              <div>
                <label
                  htmlFor="vip-name"
                  className="block font-basel text-[10.5px] uppercase tracking-[0.12em] text-[#18224B]/65 mb-1"
                >
                  Your Name (Optional)
                </label>
                <input
                  id="vip-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  autoCapitalize="words"
                  placeholder="e.g. Priya Sharma"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-white border border-[#18224B]/20 px-3.5 py-2.5 font-basel text-base sm:text-sm text-[#18224B] placeholder:text-[#18224B]/35 focus:border-[#18224B] focus:outline-none transition-colors"
                />
              </div>

              {/* Phone Input with Autofill */}
              <div>
                <label
                  htmlFor="vip-phone"
                  className="block font-basel text-[10.5px] uppercase tracking-[0.12em] text-[#18224B]/65 mb-1"
                >
                  WhatsApp Mobile Number <span className="text-[#9E2A2B]">*</span>
                </label>
                <div className="flex">
                  <span className="inline-flex items-center px-3 bg-[#F0ECE1] border border-r-0 border-[#18224B]/20 font-mono-tabular text-xs text-[#18224B]/70 select-none">
                    +91
                  </span>
                  <input
                    id="vip-phone"
                    name="tel"
                    type="tel"
                    autoComplete="tel"
                    inputMode="tel"
                    placeholder="98765 43210"
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      setError(null);
                    }}
                    className="min-w-0 w-full flex-1 bg-white border border-[#18224B]/20 px-3.5 py-2.5 font-mono-tabular text-base sm:text-sm text-[#18224B] placeholder:text-[#18224B]/35 focus:border-[#18224B] focus:outline-none transition-colors"
                  />
                </div>
                {error && (
                  <p role="alert" className="mt-1 text-xs text-[#9E2A2B]">
                    {error}
                  </p>
                )}
                <span className="text-[10.5px] text-[#18224B]/55 mt-1 block">
                  One-time code per mobile number · Verified &amp; redeemed at reception.
                </span>
              </div>

              {/* Submit CTA */}
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full font-basel cursor-pointer py-4 px-6 text-[12px] uppercase tracking-[0.14em] bg-[#18224B] text-[#FBF9F5] hover:bg-[#2A3772] transition-colors font-medium shadow-sm hover:shadow-md disabled:opacity-50"
              >
                {isSubmitting ? 'Verifying & Minting Code...' : `Unlock ₹${voucherAmount} Sanctuary Credit →`}
              </button>
            </form>

            <div className="pt-2 border-t border-[#18224B]/10 flex items-center justify-between text-[11px] font-basel text-[#18224B]/55">
              <span>Valid once on first visit</span>
              <span>Kingship by Kahlon, Lucknow</span>
            </div>
          </div>
        ) : (
          /* CLAIMED / ACTIVATED STATE */
          <div className="space-y-6 text-center">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#10B981]/15 text-[#065F46] text-xl">
              ✓
            </div>

            <div className="space-y-1">
              <span className="font-basel text-[10.5px] uppercase tracking-[0.2em] text-[#059669] font-medium block">
                {isAlreadyActiveNotice ? 'Existing Active Voucher Retrieved' : 'Personal Privilege Activated'}
              </span>
              <h2 className="font-serif-editorial text-3xl sm:text-4xl text-[#18224B]">
                Your ₹{voucherAmount} Voucher is Ready
              </h2>
              <p className="font-basel text-xs text-[#18224B]/70 max-w-sm mx-auto">
                Show this unique code at the billing desk — reception marks it redeemed against your mobile number so it stays personal to you.
              </p>
            </div>

            {/* Voucher Card */}
            <div className="border border-[#C5B393] bg-[#F6F1E9] p-5 space-y-2 select-all">
              <span className="font-basel text-[10px] uppercase tracking-[0.18em] text-[#18224B]/50 block">
                PERSONAL VOUCHER CODE (ONE-TIME USE)
              </span>
              <span className="font-mono-tabular text-2xl tracking-[0.1em] text-[#18224B] font-bold block">
                {issuedCode}
              </span>
              <span className="text-[11px] font-basel text-[#059669] block font-medium">
                ₹{voucherAmount} OFF · Valid Once at NOVA, Lucknow
              </span>
            </div>

            {/* Next Steps Buttons */}
            <div className="space-y-3 pt-2">
              <a
                href={whatsAppVoucherUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full font-basel inline-flex items-center justify-center gap-2 py-3.5 px-6 text-xs uppercase tracking-[0.12em] border border-[#10B981] bg-[#ECFDF5] text-[#065F46] hover:bg-[#10B981] hover:text-white transition-colors cursor-pointer font-medium"
              >
                <span>💬</span>
                <span>Save &amp; Send Voucher on WhatsApp</span>
              </a>

              <button
                type="button"
                onClick={handleBookWithCredit}
                className="w-full font-basel cursor-pointer py-3.5 px-6 text-xs uppercase tracking-[0.12em] bg-[#18224B] text-white hover:bg-[#2A3772] transition-colors font-medium"
              >
                Book Ritual with ₹{voucherAmount} Credit →
              </button>

              <button
                type="button"
                onClick={handleUseAnotherNumber}
                className="font-basel text-[11px] uppercase tracking-[0.08em] text-[#18224B]/55 hover:text-[#18224B] underline underline-offset-4 cursor-pointer pt-1"
              >
                Check or claim with a different mobile number
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
