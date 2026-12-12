/**
 * Edge-compatible Airtable proxy handlers shared between:
 * - Cloudflare Pages Functions (`functions/api/settings.ts` & `functions/api/lead.ts`)
 * - Local Vite dev server middleware (`vite.config.ts`)
 *
 * Security guarantee: Secrets (`AIRTABLE_TOKEN`, base/table IDs) exist strictly on the server
 * and are never exposed to client-side JS bundles or browser network headers.
 */

export interface AirtableProxyEnv {
  AIRTABLE_TOKEN?: string;
  AIRTABLE_BASE_ID?: string;
  AIRTABLE_BOOKINGS_TABLE_ID?: string;
  AIRTABLE_VIP_TABLE_ID?: string;
  AIRTABLE_SETTINGS_TABLE_ID?: string;
  TURNSTILE_SECRET_KEY?: string;
  VITE_AIRTABLE_TOKEN?: string;
  VITE_AIRTABLE_BASE_ID?: string;
  VITE_AIRTABLE_BOOKINGS_TABLE_ID?: string;
  VITE_AIRTABLE_VIP_TABLE_ID?: string;
  VITE_AIRTABLE_SETTINGS_TABLE_ID?: string;
}

export interface SafePublicVipSettings {
  voucherAmount: number;
  voucherCode: string;
  isPopupActive: boolean;
  loadedFromAirtable: boolean;
}

export const FALLBACK_VIP_SETTINGS: SafePublicVipSettings = {
  voucherAmount: 500,
  voucherCode: 'NOVA-VIP500',
  isPopupActive: true,
  loadedFromAirtable: false,
};

const ALLOWED_LEAD_STATUSES = new Set([
  'draft_entered',
  'confirmed_on_site',
  'dispatched_whatsapp',
  'vip_privilege_claimed',
  'private_feedback',
  'studio_praise',
]);

const AIRTABLE_RECORD_ID_REGEX = /^rec[a-zA-Z0-9]{10,20}$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function computeRecordHmac(recordId: string, secretKeyMaterial: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secretKeyMaterial),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuffer = await crypto.subtle.sign('HMAC', key, encoder.encode(recordId));
  return Array.from(new Uint8Array(sigBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function verifyRecordHmac(
  recordId: string,
  signatureHex: string,
  secretKeyMaterial: string
): Promise<boolean> {
  if (!signatureHex || signatureHex.length !== 64) return false;
  const expected = await computeRecordHmac(recordId, secretKeyMaterial);
  let mismatch = 0;
  for (let i = 0; i < expected.length; i++) {
    mismatch |= expected.charCodeAt(i) ^ signatureHex.charCodeAt(i);
  }
  return mismatch === 0;
}

function jsonResponse(body: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    },
  });
}

function clampString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

const VOUCHER_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/**
 * Generates a unique, human-readable per-customer voucher code (e.g. NOVA-500-7K4M).
 */
export function generatePersonalVoucherCode(voucherValue: number): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += VOUCHER_ALPHABET[bytes[i] % VOUCHER_ALPHABET.length];
  }
  const safeAmount = Number.isFinite(voucherValue) && voucherValue > 0 ? Math.round(voucherValue) : 500;
  return `NOVA-${safeAmount}-${suffix}`;
}

function escapeFormulaValue(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

interface AirtableVipRecord {
  id: string;
  fields?: Record<string, unknown>;
}

async function findExistingVipRecordsByPhone(
  baseId: string,
  vipTableId: string,
  token: string,
  phoneCheck: { formatted: string; digits: string },
  fetchImpl: typeof fetch
): Promise<AirtableVipRecord[]> {
  const last10 = phoneCheck.digits.length >= 10 ? phoneCheck.digits.slice(-10) : phoneCheck.digits;
  const spaced10 = last10.length === 10 ? `+91 ${last10.slice(0, 5)} ${last10.slice(5)}` : '';
  const variants = Array.from(
    new Set(
      [
        phoneCheck.formatted,
        phoneCheck.digits,
        last10,
        last10 ? `+91${last10}` : '',
        last10 ? `+91 ${last10}` : '',
        spaced10,
      ].filter(Boolean)
    )
  );
  if (variants.length === 0) return [];

  const formula = `OR(${variants.map((v) => `{Phone}='${escapeFormulaValue(v)}'`).join(',')})`;
  const lookupUrl = `https://api.airtable.com/v0/${encodeURIComponent(baseId)}/${encodeURIComponent(vipTableId)}?filterByFormula=${encodeURIComponent(formula)}&maxRecords=10`;

  try {
    const res = await fetchImpl(lookupUrl, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { records?: AirtableVipRecord[] };
    return Array.isArray(data.records) ? data.records : [];
  } catch {
    return [];
  }
}

export function normalizeIndianPhone(rawPhone: string): { valid: boolean; formatted: string; digits: string } {
  const digits = (rawPhone || '').replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 15) {
    return { valid: false, formatted: '', digits };
  }
  if (digits.length === 10) {
    return {
      valid: true,
      formatted: `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`,
      digits,
    };
  }
  if (digits.startsWith('91') && digits.length === 12) {
    return {
      valid: true,
      formatted: `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`,
      digits,
    };
  }
  return {
    valid: true,
    formatted: `+${digits}`,
    digits,
  };
}

function resolveAirtableCredentials(env: AirtableProxyEnv) {
  return {
    token: env.AIRTABLE_TOKEN || env.VITE_AIRTABLE_TOKEN || '',
    baseId: env.AIRTABLE_BASE_ID || env.VITE_AIRTABLE_BASE_ID || 'appy0KzWMlpXE4TNN',
    bookingsTableId: env.AIRTABLE_BOOKINGS_TABLE_ID || env.VITE_AIRTABLE_BOOKINGS_TABLE_ID || 'tblzJVBkuxP6xSINF',
    vipTableId: env.AIRTABLE_VIP_TABLE_ID || env.VITE_AIRTABLE_VIP_TABLE_ID || 'tblGXJsK7tQWqf0kP',
    settingsTableId: env.AIRTABLE_SETTINGS_TABLE_ID || env.VITE_AIRTABLE_SETTINGS_TABLE_ID || 'tblFhgDOcFoqyKjAT',
  };
}

/**
 * Handles `GET /api/settings` — returns strictly public promo display flags without exposing
 * tokens, base/table IDs, or internal Airtable notes.
 */
export async function handleSettingsRequest(
  request: Request,
  env: AirtableProxyEnv,
  fetchImpl: typeof fetch = fetch
): Promise<Response> {
  if (request.method !== 'GET') {
    return jsonResponse({ error: 'Method not allowed' }, 405, { Allow: 'GET' });
  }

  const { token, baseId, settingsTableId } = resolveAirtableCredentials(env);
  if (!token || !baseId || !settingsTableId) {
    return jsonResponse(FALLBACK_VIP_SETTINGS, 200, { 'Cache-Control': 'no-store' });
  }

  try {
    const res = await fetchImpl(
      `https://api.airtable.com/v0/${encodeURIComponent(baseId)}/${encodeURIComponent(settingsTableId)}?maxRecords=5`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    if (!res.ok) {
      return jsonResponse(FALLBACK_VIP_SETTINGS, 200, { 'Cache-Control': 'no-store' });
    }

    const data = (await res.json()) as {
      records?: Array<{ fields?: Record<string, unknown> }>;
    };

    const vipRow =
      data.records?.find(
        (r) =>
          r.fields?.['Setting Key'] === 'VIP Welcome Credit' ||
          r.fields?.['Voucher Amount'] !== undefined
      ) || data.records?.[0];

    if (!vipRow?.fields) {
      return jsonResponse(FALLBACK_VIP_SETTINGS, 200, { 'Cache-Control': 'no-store' });
    }

    const rawAmount = vipRow.fields['Voucher Amount'];
    const amount = typeof rawAmount === 'number' && rawAmount > 0 ? rawAmount : 500;
    const rawCode = vipRow.fields['Voucher Code'];
    const code = typeof rawCode === 'string' && rawCode.trim() ? rawCode.trim().slice(0, 40) : `NOVA-VIP${amount}`;
    const isActive = vipRow.fields['Popup Active'] !== false;

    const safePayload: SafePublicVipSettings = {
      voucherAmount: amount,
      voucherCode: code,
      isPopupActive: isActive,
      loadedFromAirtable: true,
    };

    return jsonResponse(safePayload, 200, {
      'Cache-Control': 'public, max-age=300, s-maxage=1800, stale-while-revalidate=3600',
    });
  } catch {
    return jsonResponse(FALLBACK_VIP_SETTINGS, 200, { 'Cache-Control': 'no-store' });
  }
}

/**
 * Handles `POST /api/lead` — validates input, checks honeypot & optional Turnstile,
 * enforces strict field allowlists, and writes server-to-server to Airtable.
 */
export async function handleLeadRequest(
  request: Request,
  env: AirtableProxyEnv,
  fetchImpl: typeof fetch = fetch
): Promise<Response> {
  if (request.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Method not allowed' }, 405, { Allow: 'POST' });
  }

  // Reject cross-site CSRF submissions automatically flagged by browsers
  const secFetchSite = request.headers.get('Sec-Fetch-Site');
  if (secFetchSite === 'cross-site') {
    return jsonResponse({ ok: false, error: 'Forbidden cross-site submission' }, 403);
  }

  let body: Record<string, unknown>;
  try {
    const rawText = await request.text();
    if (!rawText || rawText.length > 8192) {
      return jsonResponse({ ok: false, error: 'Payload empty or exceeds limit' }, 400);
    }
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return jsonResponse({ ok: false, error: 'Invalid JSON payload' }, 400);
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return jsonResponse({ ok: false, error: 'Malformed JSON body' }, 400);
  }

  // 1. Silent honeypot trap drop (anti-spam bot filter)
  const honeypot = clampString(body.honeypot ?? body.websiteTrap ?? body.fax, 100);
  if (honeypot.length > 0) {
    return jsonResponse({ ok: true, ignored: true }, 200);
  }

  // 2. Minimum interaction sanity check if elapsedMs provided (reject < 400ms scripted posts)
  if (typeof body.elapsedMs === 'number' && body.elapsedMs >= 0 && body.elapsedMs < 350) {
    return jsonResponse({ ok: true, ignored: true }, 200);
  }

  // 3. Optional Cloudflare Turnstile verification when configured in env
  if (env.TURNSTILE_SECRET_KEY) {
    const turnstileToken = clampString(body.turnstileToken, 2048);
    if (turnstileToken) {
      try {
        const verifyRes = await fetchImpl('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            secret: env.TURNSTILE_SECRET_KEY,
            response: turnstileToken,
          }),
        });
        const verifyJson = (await verifyRes.json()) as { success?: boolean };
        if (!verifyJson.success) {
          return jsonResponse({ ok: false, error: 'Verification failed' }, 403);
        }
      } catch {
        return jsonResponse({ ok: false, error: 'Verification unavailable' }, 503);
      }
    }
  }

  // 4. Validate and sanitize fields
  const rawStatus = clampString(body.status, 40) || 'confirmed_on_site';
  const status = ALLOWED_LEAD_STATUSES.has(rawStatus) ? rawStatus : 'confirmed_on_site';
  const isVip = status === 'vip_privilege_claimed';
  const isFeedback = status === 'private_feedback' || status === 'studio_praise';
  const isPraise = status === 'studio_praise';

  const phoneCheck = normalizeIndianPhone(clampString(body.clientPhone, 30));
  if (!phoneCheck.valid && !isFeedback) {
    return jsonResponse({ ok: false, error: 'Valid mobile number (10-15 digits) is required' }, 400);
  }
  const safePhoneDisplay = phoneCheck.valid ? phoneCheck.formatted : 'Not Provided';

  const clientName = clampString(body.clientName, 80) || 'Sanctuary Guest';
  const rawEmail = clampString(body.clientEmail, 120);
  const validEmail = rawEmail && EMAIL_REGEX.test(rawEmail) ? rawEmail : '';
  const ritualName = clampString(body.ritualName, 120) || 'Signature Facial';
  const duration = clampString(body.duration, 30);
  const examplePrice = clampString(body.examplePrice, 30);
  const referenceCode = clampString(body.referenceCode, 40) || 'NOVA-WEB';
  const rawDate = clampString(body.preferredDate, 20);
  const preferredDate = ISO_DATE_REGEX.test(rawDate)
    ? rawDate
    : new Date().toISOString().split('T')[0];
  const preferredTime = clampString(body.preferredTime, 30) || '11:00 AM';
  const notes = clampString(body.notes, 500);
  const rawRecordId = clampString(body.airtableRecordId, 30);
  const rawRecordSig = clampString(body.airtableRecordSig, 80);

  const { token, baseId, bookingsTableId, vipTableId } = resolveAirtableCredentials(env);
  if (!token || !baseId) {
    return jsonResponse({ ok: false, persisted: false }, 200);
  }

  const tableId = isVip ? vipTableId : bookingsTableId;
  let verifiedRecordId = '';
  if (rawRecordId && AIRTABLE_RECORD_ID_REGEX.test(rawRecordId)) {
    const validSig = await verifyRecordHmac(`${tableId}:${rawRecordId}`, rawRecordSig, token);
    if (!validSig) {
      return jsonResponse({ ok: false, error: 'Invalid record signature' }, 403);
    }
    verifiedRecordId = rawRecordId;
  }

  const parsedVoucher = parseInt((examplePrice || notes).replace(/[^\d]/g, ''), 10);
  const voucherValue = !isNaN(parsedVoucher) && parsedVoucher > 0 ? parsedVoucher : 500;

  // Enforce 1-welcome-credit-per-mobile-number against Airtable VIP table before inserting
  let assignedVipCode = generatePersonalVoucherCode(voucherValue);
  if (isVip && !verifiedRecordId) {
    const existingRecords = await findExistingVipRecordsByPhone(
      baseId,
      vipTableId,
      token,
      phoneCheck,
      fetchImpl
    );

    const redeemedRecord = existingRecords.find((rec) => {
      const st = clampString(rec.fields?.Status, 30).toLowerCase();
      return st === 'redeemed' || st === 'used' || st === 'expired';
    });

    if (redeemedRecord) {
      return jsonResponse(
        {
          ok: false,
          persisted: false,
          alreadyRedeemed: true,
          voucherStatus: clampString(redeemedRecord.fields?.Status, 30) || 'Redeemed',
          error: `This ₹${voucherValue} welcome privilege has already been redeemed on ${phoneCheck.formatted}.`,
        },
        200
      );
    }

    const activeRecord = existingRecords[0];
    if (activeRecord) {
      const existingCode =
        clampString(activeRecord.fields?.['Voucher Code'], 40) || assignedVipCode;
      const existingSig = await computeRecordHmac(`${tableId}:${activeRecord.id}`, token);
      return jsonResponse(
        {
          ok: true,
          persisted: true,
          alreadyActive: true,
          id: activeRecord.id,
          sig: existingSig,
          voucherCode: existingCode,
          voucherStatus: clampString(activeRecord.fields?.Status, 30) || 'Active',
        },
        200
      );
    }
  } else if (isVip && verifiedRecordId && referenceCode && !referenceCode.startsWith('NOVA-VIP')) {
    assignedVipCode = referenceCode;
  }

  const fields: Record<string, unknown> = isVip
    ? {
        'Voucher Code': assignedVipCode,
        'Client Name': clientName,
        Phone: phoneCheck.formatted,
        ...(validEmail ? { Email: validEmail } : {}),
        Ritual: ritualName,
        'Voucher Value': voucherValue,
        Status: 'Active',
        'Issue Date': new Date().toISOString().split('T')[0],
        Notes: notes || `Claimed ₹${voucherValue} VIP Welcome Privilege (${assignedVipCode})`,
      }
    : {
        'Client Name': clientName,
        Phone: safePhoneDisplay,
        ...(validEmail ? { Email: validEmail } : {}),
        Ritual: ritualName,
        'Preferred Date': preferredDate,
        'Preferred Time': preferredTime,
        Status: status === 'dispatched_whatsapp' ? 'Confirmed' : 'Requested',
        Notes: isPraise
          ? `[5★ Studio Praise] ${notes || 'Guest left positive rating in studio.'}`
          : isFeedback
            ? `[Private Review Filter] ${notes || 'Studio guest submitted private feedback.'}`
            : `Booking Ref: ${referenceCode}${duration ? ' · ' + duration : ''}${examplePrice ? ' · ' + examplePrice : ''}${notes ? ' · ' + notes : ''}`,
      };

  try {
    const endpoint = `https://api.airtable.com/v0/${encodeURIComponent(baseId)}/${encodeURIComponent(tableId)}`;
    const airtableMethod = verifiedRecordId ? 'PATCH' : 'POST';
    const requestPayload = verifiedRecordId
      ? { typecast: true, records: [{ id: verifiedRecordId, fields }] }
      : { typecast: true, records: [{ fields }] };

    const res = await fetchImpl(endpoint, {
      method: airtableMethod,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestPayload),
    });

    if (!res.ok) {
      // Never reflect Airtable token/internal errors back to the browser
      return jsonResponse({ ok: false, persisted: false }, 502);
    }

    const resData = (await res.json()) as { records?: Array<{ id?: string }> };
    const savedId = resData.records?.[0]?.id;
    const savedSig = savedId ? await computeRecordHmac(`${tableId}:${savedId}`, token) : undefined;
    return jsonResponse(
      {
        ok: true,
        persisted: true,
        id: savedId,
        sig: savedSig,
        ...(isVip ? { voucherCode: assignedVipCode, voucherStatus: 'Active', alreadyActive: false } : {}),
      },
      200
    );
  } catch {
    return jsonResponse({ ok: false, persisted: false }, 502);
  }
}
