(() => {
  window.NOVA_QR = {
    SALON_NAME: 'NOVA Unisex Salon & Makeup Studio',
    ADDRESS: 'Shop UGF 04, 12A · Kingship by Kahlon · Sector 16, Vrindavan Colony, Lucknow',
    PHONE_DISPLAY: '+91 91963 55139',
    INSTAGRAM_URL: 'https://www.instagram.com/nova.unisexsalon8866?jplx=MXBtdTUweHdtMjJrdw==',
    GOOGLE_MAPS_URL:
      'https://www.google.com/maps/place/Nova+Unisex+Salon+%26+Makeup+Studio/@26.7504532,80.9539723,19z/data=!4m6!3m5!1s0x399bfb002f5ba615:0xf862f22ac3bd16b4!8m2!3d26.7504532!4d80.9539723!16s%2Fg%2F11z_gsgz1h',

    async fetchSettings() {
      try {
        const res = await fetch('/api/settings', { headers: { Accept: 'application/json' } });
        if (!res.ok) return { voucherAmount: 500, voucherCode: 'NOVA-VIP500' };
        return await res.json();
      } catch {
        return { voucherAmount: 500, voucherCode: 'NOVA-VIP500' };
      }
    },

    async submitLead(payload, startedAtMs) {
      try {
        const res = await fetch('/api/lead', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            ...payload,
            honeypot: '',
            elapsedMs: Math.max(800, Date.now() - (startedAtMs || Date.now() - 2000)),
          }),
        });
        const data = await res.json().catch(() => ({ ok: false }));
        return { httpOk: res.ok, ...data };
      } catch {
        return { ok: false, error: 'Network connection interrupted. Please try again.' };
      }
    },

    formatIndianPhone(raw) {
      const digits = String(raw || '').replace(/\D/g, '');
      if (digits.length < 10) return { valid: false, formatted: '', digits };
      const last10 = digits.slice(-10);
      return {
        valid: true,
        digits,
        formatted: `+91 ${last10.slice(0, 5)} ${last10.slice(5)}`,
      };
    },
  };
})();
