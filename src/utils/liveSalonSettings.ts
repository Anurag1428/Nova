import { useState, useEffect } from 'react';

export interface LiveVipPromotionSettings {
  voucherAmount: number;
  voucherCode: string;
  isPopupActive: boolean;
  loadedFromAirtable: boolean;
}

export const DEFAULT_VIP_SETTINGS: LiveVipPromotionSettings = {
  voucherAmount: 500,
  voucherCode: 'NOVA-VIP500',
  isPopupActive: true,
  loadedFromAirtable: false,
};

let cachedSettings: LiveVipPromotionSettings = { ...DEFAULT_VIP_SETTINGS };

/**
 * Fetches public live promotional settings from the server proxy (`/api/settings`),
 * keeping Airtable credentials strictly server-side.
 * Falls back safely to default values (₹500 / NOVA-VIP500) in non-browser or offline environments.
 */
export async function fetchLiveSalonSettings(): Promise<LiveVipPromotionSettings> {
  if (typeof window === 'undefined') {
    return DEFAULT_VIP_SETTINGS;
  }

  try {
    const res = await fetch('/api/settings', {
      headers: { Accept: 'application/json' },
    });

    if (!res.ok) {
      return DEFAULT_VIP_SETTINGS;
    }

    const data = (await res.json()) as Partial<LiveVipPromotionSettings>;
    const amount =
      typeof data.voucherAmount === 'number' && data.voucherAmount > 0
        ? data.voucherAmount
        : 500;
    const code =
      typeof data.voucherCode === 'string' && data.voucherCode.trim()
        ? data.voucherCode.trim()
        : `NOVA-VIP${amount}`;
    const isActive = data.isPopupActive !== false;

    const result: LiveVipPromotionSettings = {
      voucherAmount: amount,
      voucherCode: code,
      isPopupActive: isActive,
      loadedFromAirtable: Boolean(data.loadedFromAirtable),
    };

    cachedSettings = result;
    return result;
  } catch {
    return DEFAULT_VIP_SETTINGS;
  }
}

/**
 * React hook to subscribe to live promotional settings with zero layout shift.
 */
export function useLiveSalonSettings(): LiveVipPromotionSettings {
  const [settings, setSettings] = useState<LiveVipPromotionSettings>(cachedSettings);

  useEffect(() => {
    let isMounted = true;

    fetchLiveSalonSettings().then((live) => {
      if (isMounted) {
        setSettings(live);
      }
    });

    return () => {
      isMounted = false;
    };
  }, []);

  return settings;
}
