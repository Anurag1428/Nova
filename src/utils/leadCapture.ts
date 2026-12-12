import { ConfirmedDemoBooking } from './bookingLogic';

export type LeadStatus =
  | 'draft_entered'          // visitor filled name and phone in step 3
  | 'confirmed_on_site'      // reached confirmation screen, before clicking WhatsApp
  | 'dispatched_whatsapp'    // clicked "Send via WhatsApp"
  | 'dispatched_email'       // clicked "Email to Reception"
  | 'vip_privilege_claimed'  // claimed welcome voucher lead magnet
  | 'contacted';             // staff resolved in Airtable

export interface CapturedLeadRecord {
  id: string;
  referenceCode: string;
  clientName: string;
  clientPhone: string;
  clientEmail: string;
  ritualName: string;
  categoryId: string;
  duration: string;
  examplePrice: string;
  preferredDate: string;
  preferredTime: string;
  notes: string;
  capturedAtIso: string;
  updatedAtIso: string;
  status: LeadStatus;
  sentNotification: boolean;
  airtableRecordId?: string;
  airtableRecordSig?: string;
}

export interface LeadDispatchOptions {
  honeypot?: string;
  elapsedMs?: number;
}

const LEGACY_LEADS_STORAGE_KEY = 'nova_captured_leads_v1';
const LEGACY_SETTINGS_STORAGE_KEY = 'nova_concierge_settings_v1';
export const VIP_CLAIMED_STORAGE_KEY = 'nova_vip_privilege_claimed_v1';

// Privacy-first: keep active consultation leads strictly in ephemeral RAM (max 20)
// rather than persisting customer PII in browser localStorage.
const MAX_IN_MEMORY_LEADS = 20;
let inMemoryLeads: CapturedLeadRecord[] = [];
let hasPurgedLegacyStorage = false;

function hasLocalStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

/**
 * Scrubs any legacy customer PII or concierge settings from browser localStorage
 * so shared devices never retain guest names, phones, or appointment notes on disk.
 */
export function purgeLegacyBrowserPii(): void {
  if (!hasLocalStorage()) return;
  try {
    window.localStorage.removeItem(LEGACY_LEADS_STORAGE_KEY);
    window.localStorage.removeItem(LEGACY_SETTINGS_STORAGE_KEY);

    // Older versions wrote the visitor's phone number under VIP_CLAIMED_STORAGE_KEY
    const claimedVal = window.localStorage.getItem(VIP_CLAIMED_STORAGE_KEY);
    if (claimedVal && claimedVal !== 'claimed') {
      window.localStorage.setItem(VIP_CLAIMED_STORAGE_KEY, 'claimed');
    }
  } catch {
    // Ignore storage access restrictions (e.g. private browsing modes)
  }
}

function ensureCleanStorageOnce(): void {
  if (hasPurgedLegacyStorage) return;
  hasPurgedLegacyStorage = true;
  purgeLegacyBrowserPii();
}

/**
 * Retrieves current session leads kept strictly in ephemeral RAM.
 */
export function getCapturedLeads(): CapturedLeadRecord[] {
  ensureCleanStorageOnce();
  return [...inMemoryLeads].sort(
    (a, b) => new Date(b.capturedAtIso).getTime() - new Date(a.capturedAtIso).getTime()
  );
}

/**
 * Generates a unique ephemeral lead ID.
 */
export function generateLeadId(): string {
  return `lead_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Saves or updates a consultation lead in ephemeral RAM only (zero persistent PII).
 */
export function saveCapturedLead(
  leadInput: Omit<CapturedLeadRecord, 'id' | 'capturedAtIso' | 'updatedAtIso'> & {
    id?: string;
    capturedAtIso?: string;
  }
): CapturedLeadRecord {
  ensureCleanStorageOnce();
  const now = new Date().toISOString();

  const existingIndex = inMemoryLeads.findIndex(
    (item) =>
      (leadInput.id && item.id === leadInput.id) ||
      (leadInput.referenceCode &&
        !leadInput.referenceCode.startsWith('NOVA-VIP') &&
        item.referenceCode === leadInput.referenceCode)
  );

  let leadRecord: CapturedLeadRecord;

  if (existingIndex >= 0) {
    const existing = inMemoryLeads[existingIndex];
    leadRecord = {
      ...existing,
      ...leadInput,
      id: existing.id,
      capturedAtIso: existing.capturedAtIso,
      airtableRecordId: leadInput.airtableRecordId || existing.airtableRecordId,
      airtableRecordSig: leadInput.airtableRecordSig || existing.airtableRecordSig,
      updatedAtIso: now,
    };
    inMemoryLeads[existingIndex] = leadRecord;
  } else {
    leadRecord = {
      ...leadInput,
      id: leadInput.id || generateLeadId(),
      capturedAtIso: leadInput.capturedAtIso || now,
      updatedAtIso: now,
    };
    inMemoryLeads.unshift(leadRecord);
    if (inMemoryLeads.length > MAX_IN_MEMORY_LEADS) {
      inMemoryLeads = inMemoryLeads.slice(0, MAX_IN_MEMORY_LEADS);
    }
  }

  return leadRecord;
}

/**
 * Updates the workflow status of an active session lead in memory.
 */
export function updateLeadStatus(id: string, status: LeadStatus): CapturedLeadRecord | null {
  ensureCleanStorageOnce();
  const index = inMemoryLeads.findIndex((l) => l.id === id);
  if (index >= 0) {
    inMemoryLeads[index] = {
      ...inMemoryLeads[index],
      status,
      updatedAtIso: new Date().toISOString(),
    };
    return inMemoryLeads[index];
  }
  return null;
}

/**
 * Clears in-memory session leads and scrubs legacy localStorage keys.
 */
export function clearAllCapturedLeads(): void {
  inMemoryLeads = [];
  purgeLegacyBrowserPii();
}

/**
 * Converts a confirmed consultation record into an in-memory lead and dispatches via server proxy.
 */
export function captureBookingLead(
  booking: ConfirmedDemoBooking,
  status: LeadStatus = 'confirmed_on_site',
  options?: LeadDispatchOptions & { existingLeadId?: string | null }
): CapturedLeadRecord {
  const lead = saveCapturedLead({
    id: options?.existingLeadId || undefined,
    referenceCode: booking.referenceCode,
    clientName: booking.clientName,
    clientPhone: booking.clientPhone,
    clientEmail: booking.clientEmail,
    ritualName: booking.ritualName,
    categoryId: booking.categoryId,
    duration: booking.duration,
    examplePrice: booking.examplePrice,
    preferredDate: booking.preferredDate,
    preferredTime: booking.preferredTime,
    notes: booking.notes,
    status,
    sentNotification: false,
  });

  dispatchLeadNotification(lead, options).catch(() => {
    // Non-blocking fallback
  });

  return lead;
}

/**
 * Sends a captured lead to the same-origin `/api/lead` proxy (Cloudflare Pages Function).
 * Airtable tokens and database IDs never touch browser JavaScript.
 */
export async function sendLeadToAirtable(
  lead: CapturedLeadRecord,
  options?: LeadDispatchOptions
): Promise<boolean> {
  // Abort silently client-side if honeypot trap was filled by a bot
  if (options?.honeypot && options.honeypot.trim().length > 0) {
    return true;
  }

  // In Node test environment without relative-URL server context, return clean false
  if (typeof window === 'undefined') {
    return false;
  }

  try {
    const latestMemoryCopy = inMemoryLeads.find((l) => l.id === lead.id) || lead;

    const res = await fetch('/api/lead', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        referenceCode: latestMemoryCopy.referenceCode,
        clientName: latestMemoryCopy.clientName,
        clientPhone: latestMemoryCopy.clientPhone,
        clientEmail: latestMemoryCopy.clientEmail,
        ritualName: latestMemoryCopy.ritualName,
        duration: latestMemoryCopy.duration,
        examplePrice: latestMemoryCopy.examplePrice,
        preferredDate: latestMemoryCopy.preferredDate,
        preferredTime: latestMemoryCopy.preferredTime,
        notes: latestMemoryCopy.notes,
        status: latestMemoryCopy.status,
        airtableRecordId: latestMemoryCopy.airtableRecordId,
        airtableRecordSig: latestMemoryCopy.airtableRecordSig,
        honeypot: options?.honeypot || '',
        elapsedMs: options?.elapsedMs,
      }),
    });

    if (!res.ok) {
      return false;
    }

    const data = (await res.json()) as { ok?: boolean; id?: string; sig?: string };
    if (data.ok && data.id) {
      const idx = inMemoryLeads.findIndex((l) => l.id === lead.id);
      if (idx >= 0) {
        inMemoryLeads[idx] = {
          ...inMemoryLeads[idx],
          sentNotification: true,
          airtableRecordId: data.id,
          airtableRecordSig: data.sig,
        };
      }
      return true;
    }

    return Boolean(data.ok);
  } catch {
    return false;
  }
}

export interface VipClaimResult {
  ok: boolean;
  persisted?: boolean;
  alreadyActive?: boolean;
  alreadyRedeemed?: boolean;
  voucherCode?: string;
  voucherStatus?: string;
  error?: string;
}

/**
 * Generates an unmistakable fallback per-guest code if the server proxy is offline.
 */
export function generateClientFallbackVoucherCode(amount = 500): string {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return `NOVA-${amount}-${suffix}`;
}

/**
 * Submits a VIP Welcome Privilege claim via `/api/lead` and returns the
 * Airtable-verified unique code or duplicate/redeemed status.
 */
export async function submitVipPrivilegeClaim(
  lead: CapturedLeadRecord,
  options?: LeadDispatchOptions
): Promise<VipClaimResult> {
  if (options?.honeypot && options.honeypot.trim().length > 0) {
    return { ok: true };
  }
  if (typeof window === 'undefined') {
    return { ok: false };
  }

  try {
    const res = await fetch('/api/lead', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        referenceCode: lead.referenceCode,
        clientName: lead.clientName,
        clientPhone: lead.clientPhone,
        clientEmail: lead.clientEmail,
        ritualName: lead.ritualName,
        duration: lead.duration,
        examplePrice: lead.examplePrice,
        preferredDate: lead.preferredDate,
        preferredTime: lead.preferredTime,
        notes: lead.notes,
        status: 'vip_privilege_claimed',
        honeypot: options?.honeypot || '',
        elapsedMs: options?.elapsedMs,
      }),
    });

    if (!res.ok) {
      return { ok: false, error: 'Unable to verify mobile number right now.' };
    }

    const data = (await res.json()) as VipClaimResult & { id?: string; sig?: string };
    if (data.ok && data.id) {
      const idx = inMemoryLeads.findIndex((l) => l.id === lead.id);
      if (idx >= 0) {
        inMemoryLeads[idx] = {
          ...inMemoryLeads[idx],
          referenceCode: data.voucherCode || inMemoryLeads[idx].referenceCode,
          sentNotification: true,
          airtableRecordId: data.id,
          airtableRecordSig: data.sig,
        };
      }
    }
    return data;
  } catch {
    return { ok: false };
  }
}

/**
 * Dispatches lead securely via server proxy only (eliminating client-side tokens
 * and unsolicited third-party formsubmit.co relays).
 */
export async function dispatchLeadNotification(
  lead: CapturedLeadRecord,
  options?: LeadDispatchOptions
): Promise<{ success: boolean; channels: string[] }> {
  const sent = await sendLeadToAirtable(lead, options);
  return {
    success: sent,
    channels: sent ? ['airtable_proxy'] : [],
  };
}
