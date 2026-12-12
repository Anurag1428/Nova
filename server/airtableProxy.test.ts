import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AirtableProxyEnv,
  FALLBACK_VIP_SETTINGS,
  handleLeadRequest,
  handleSettingsRequest,
  normalizeIndianPhone,
} from './airtableProxy';

const TEST_ENV: AirtableProxyEnv = {
  AIRTABLE_TOKEN: 'pat_test_secret_token_never_exposed_0000',
  AIRTABLE_BASE_ID: 'appTestBase12345',
  AIRTABLE_BOOKINGS_TABLE_ID: 'tblBook12345',
  AIRTABLE_VIP_TABLE_ID: 'tblVip12345',
  AIRTABLE_SETTINGS_TABLE_ID: 'tblSet12345',
};

test('normalizeIndianPhone validates 10-to-15 digit inputs cleanly', () => {
  assert.deepEqual(normalizeIndianPhone('91963 55139'), {
    valid: true,
    formatted: '+91 91963 55139',
    digits: '9196355139',
  });
  assert.deepEqual(normalizeIndianPhone('919196355139'), {
    valid: true,
    formatted: '+91 91963 55139',
    digits: '919196355139',
  });
  assert.equal(normalizeIndianPhone('12345').valid, false);
});

test('handleSettingsRequest strips internal fields/Notes and rejects non-GET methods', async () => {
  const postRes = await handleSettingsRequest(
    new Request('https://novasalonlucknow.in/api/settings', { method: 'POST' }),
    TEST_ENV
  );
  assert.equal(postRes.status, 405);

  const fakeFetch: typeof fetch = async () =>
    new Response(
      JSON.stringify({
        records: [
          {
            fields: {
              'Setting Key': 'VIP Welcome Credit',
              'Voucher Amount': 750,
              'Voucher Code': 'NOVA-LUX750',
              'Popup Active': true,
              Notes: 'INTERNAL SECRET STAFF NOTE',
            },
          },
        ],
      }),
      { status: 200 }
    );

  const okRes = await handleSettingsRequest(
    new Request('https://novasalonlucknow.in/api/settings', { method: 'GET' }),
    TEST_ENV,
    fakeFetch
  );
  assert.equal(okRes.status, 200);
  assert.match(okRes.headers.get('Cache-Control') || '', /s-maxage=1800/);
  const body = (await okRes.json()) as Record<string, unknown>;
  assert.equal(body.voucherAmount, 750);
  assert.equal(body.voucherCode, 'NOVA-LUX750');
  assert.equal(body.isPopupActive, true);
  assert.equal(body.loadedFromAirtable, true);
  assert.equal('Notes' in body, false);
  assert.equal('baseId' in body, false);
});

test('handleSettingsRequest gracefully returns fallback defaults without credentials', async () => {
  const res = await handleSettingsRequest(
    new Request('https://novasalonlucknow.in/api/settings', { method: 'GET' }),
    {}
  );
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), FALLBACK_VIP_SETTINGS);
});

test('handleLeadRequest blocks bots (honeypot, ultra-fast timing, cross-site CSRF) before Airtable', async () => {
  let fetchCalled = false;
  const spyFetch: typeof fetch = async () => {
    fetchCalled = true;
    return new Response('{}', { status: 200 });
  };

  // 1. Cross-site CSRF header rejected with 403
  const csrfRes = await handleLeadRequest(
    new Request('https://novasalonlucknow.in/api/lead', {
      method: 'POST',
      headers: { 'Sec-Fetch-Site': 'cross-site' },
      body: JSON.stringify({ clientPhone: '9196355139' }),
    }),
    TEST_ENV,
    spyFetch
  );
  assert.equal(csrfRes.status, 403);
  assert.equal(fetchCalled, false);

  // 2. Honeypot trap dropped silently
  const hpRes = await handleLeadRequest(
    new Request('https://novasalonlucknow.in/api/lead', {
      method: 'POST',
      body: JSON.stringify({
        clientPhone: '9196355139',
        honeypot: 'http://spam.invalid',
      }),
    }),
    TEST_ENV,
    spyFetch
  );
  assert.equal(hpRes.status, 200);
  assert.equal((await hpRes.json() as { ignored?: boolean }).ignored, true);
  assert.equal(fetchCalled, false);

  // 3. Sub-350ms fast bot drop
  const speedRes = await handleLeadRequest(
    new Request('https://novasalonlucknow.in/api/lead', {
      method: 'POST',
      body: JSON.stringify({
        clientPhone: '9196355139',
        elapsedMs: 120,
      }),
    }),
    TEST_ENV,
    spyFetch
  );
  assert.equal(speedRes.status, 200);
  assert.equal((await speedRes.json() as { ignored?: boolean }).ignored, true);
  assert.equal(fetchCalled, false);
});

test('handleLeadRequest validates phone and enforces HMAC signature on PATCH updates (anti-IDOR)', async () => {
  const invalidPhone = await handleLeadRequest(
    new Request('https://novasalonlucknow.in/api/lead', {
      method: 'POST',
      body: JSON.stringify({ clientPhone: '123', clientName: 'Short Phone' }),
    }),
    TEST_ENV
  );
  assert.equal(invalidPhone.status, 400);

  // Valid initial POST creates a record and returns an HMAC signature
  let capturedMethod = '';
  const mockAirtableFetch: typeof fetch = async (_url, init) => {
    capturedMethod = init?.method || '';
    return new Response(JSON.stringify({ records: [{ id: 'recVerified123456' }] }), {
      status: 200,
    });
  };

  const createRes = await handleLeadRequest(
    new Request('https://novasalonlucknow.in/api/lead', {
      method: 'POST',
      body: JSON.stringify({
        clientName: 'Priya',
        clientPhone: '9876543210',
        ritualName: 'O3+ Professional Facial',
        status: 'draft_entered',
        elapsedMs: 2500,
      }),
    }),
    TEST_ENV,
    mockAirtableFetch
  );
  assert.equal(createRes.status, 200);
  assert.equal(capturedMethod, 'POST');
  const created = (await createRes.json()) as { ok: boolean; id: string; sig: string };
  assert.equal(created.ok, true);
  assert.equal(created.id, 'recVerified123456');
  assert.equal(created.sig.length, 64);

  // Forged signature attempting to overwrite another record ID must fail with 403
  const forgedRes = await handleLeadRequest(
    new Request('https://novasalonlucknow.in/api/lead', {
      method: 'POST',
      body: JSON.stringify({
        clientPhone: '9876543210',
        airtableRecordId: 'recVerified123456',
        airtableRecordSig: '0'.repeat(64),
      }),
    }),
    TEST_ENV,
    mockAirtableFetch
  );
  assert.equal(forgedRes.status, 403);

  // Authentic signed PATCH succeeds cleanly
  const patchRes = await handleLeadRequest(
    new Request('https://novasalonlucknow.in/api/lead', {
      method: 'POST',
      body: JSON.stringify({
        clientName: 'Priya Sharma',
        clientPhone: '9876543210',
        status: 'dispatched_whatsapp',
        airtableRecordId: created.id,
        airtableRecordSig: created.sig,
      }),
    }),
    TEST_ENV,
    mockAirtableFetch
  );
  assert.equal(patchRes.status, 200);
  assert.equal(capturedMethod, 'PATCH');
});

test('VIP claims generate unique personal codes and block duplicate or redeemed mobile numbers', async () => {
  // 1. Fresh mobile number: GET returns empty [], then POST creates unique NOVA-500-XXXX
  let postCount = 0;
  const freshFetch: typeof fetch = async (_url, init) => {
    const method = (init?.method || 'GET').toUpperCase();
    if (method === 'GET') {
      return new Response(JSON.stringify({ records: [] }), { status: 200 });
    }
    postCount += 1;
    return new Response(JSON.stringify({ records: [{ id: 'recVipFresh123456' }] }), { status: 200 });
  };

  const freshRes = await handleLeadRequest(
    new Request('https://novasalonlucknow.in/api/lead', {
      method: 'POST',
      body: JSON.stringify({
        clientName: 'Ananya',
        clientPhone: '9196355139',
        examplePrice: '₹500 Credit',
        status: 'vip_privilege_claimed',
        elapsedMs: 1800,
      }),
    }),
    TEST_ENV,
    freshFetch
  );
  const freshJson = (await freshRes.json()) as {
    ok: boolean;
    voucherCode: string;
    alreadyActive: boolean;
  };
  assert.equal(freshJson.ok, true);
  assert.equal(freshJson.alreadyActive, false);
  assert.match(freshJson.voucherCode, /^NOVA-500-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/);
  assert.equal(postCount, 1);

  // 2. Existing Active mobile number: GET finds active record, skips POST, returns same code
  let duplicatePostCount = 0;
  const activeFetch: typeof fetch = async (_url, init) => {
    const method = (init?.method || 'GET').toUpperCase();
    if (method === 'GET') {
      return new Response(
        JSON.stringify({
          records: [
            {
              id: 'recVipExisting123',
              fields: {
                Phone: '+91 91963 55139',
                'Voucher Code': 'NOVA-500-7K4M',
                Status: 'Active',
              },
            },
          ],
        }),
        { status: 200 }
      );
    }
    duplicatePostCount += 1;
    return new Response('{}', { status: 500 });
  };

  const activeRes = await handleLeadRequest(
    new Request('https://novasalonlucknow.in/api/lead', {
      method: 'POST',
      body: JSON.stringify({
        clientPhone: '9196355139',
        status: 'vip_privilege_claimed',
        elapsedMs: 1800,
      }),
    }),
    TEST_ENV,
    activeFetch
  );
  const activeJson = (await activeRes.json()) as {
    ok: boolean;
    alreadyActive: boolean;
    voucherCode: string;
  };
  assert.equal(activeJson.ok, true);
  assert.equal(activeJson.alreadyActive, true);
  assert.equal(activeJson.voucherCode, 'NOVA-500-7K4M');
  assert.equal(duplicatePostCount, 0);

  // 3. Already Redeemed mobile number: blocked cleanly without creating new row
  let redeemedPostCount = 0;
  const redeemedFetch: typeof fetch = async (_url, init) => {
    const method = (init?.method || 'GET').toUpperCase();
    if (method === 'GET') {
      return new Response(
        JSON.stringify({
          records: [
            {
              id: 'recVipUsed123456',
              fields: {
                Phone: '+91 91963 55139',
                'Voucher Code': 'NOVA-500-9P2R',
                Status: 'Redeemed',
              },
            },
          ],
        }),
        { status: 200 }
      );
    }
    redeemedPostCount += 1;
    return new Response('{}', { status: 500 });
  };

  const redeemedRes = await handleLeadRequest(
    new Request('https://novasalonlucknow.in/api/lead', {
      method: 'POST',
      body: JSON.stringify({
        clientPhone: '9196355139',
        status: 'vip_privilege_claimed',
        elapsedMs: 1800,
      }),
    }),
    TEST_ENV,
    redeemedFetch
  );
  const redeemedJson = (await redeemedRes.json()) as {
    ok: boolean;
    alreadyRedeemed: boolean;
    error: string;
  };
  assert.equal(redeemedJson.ok, false);
  assert.equal(redeemedJson.alreadyRedeemed, true);
  assert.match(redeemedJson.error, /already been redeemed/i);
  assert.equal(redeemedPostCount, 0);
});

test('private_feedback saves to Airtable cleanly even without a phone number', async () => {
  let savedBody: Record<string, unknown> = {};
  const fbFetch: typeof fetch = async (_url, init) => {
    savedBody = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
    return new Response(JSON.stringify({ records: [{ id: 'recFeedback123456' }] }), { status: 200 });
  };

  const res = await handleLeadRequest(
    new Request('https://nova-qr.example/api/lead', {
      method: 'POST',
      body: JSON.stringify({
        clientName: 'Anonymous Guest',
        clientPhone: '',
        ritualName: 'Private Visit Feedback (2/5)',
        notes: 'Areas: Wait Time',
        status: 'private_feedback',
        elapsedMs: 1200,
      }),
    }),
    TEST_ENV,
    fbFetch
  );
  assert.equal(res.status, 200);
  const json = (await res.json()) as { ok: boolean; persisted: boolean };
  assert.equal(json.ok, true);
  assert.equal(json.persisted, true);
  const recFields = (savedBody.records as Array<{ fields: Record<string, unknown> }>)[0].fields;
  assert.equal(recFields.Phone, 'Not Provided');
  assert.match(String(recFields.Notes), /\[Private Review Filter\]/);
});

test('studio_praise saves 5-star quick in-studio compliment without phone number', async () => {
  let savedBody: Record<string, unknown> = {};
  const praiseFetch: typeof fetch = async (_url, init) => {
    savedBody = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
    return new Response(JSON.stringify({ records: [{ id: 'recPraise123456' }] }), { status: 200 });
  };

  const res = await handleLeadRequest(
    new Request('https://nova-qr.example/api/lead', {
      method: 'POST',
      body: JSON.stringify({
        clientName: 'Happy Guest',
        clientPhone: '',
        ritualName: 'Studio Rating (5/5 ★)',
        notes: 'Loved: Clean & Calm Vibe, Polite Staff',
        status: 'studio_praise',
        elapsedMs: 1100,
      }),
    }),
    TEST_ENV,
    praiseFetch
  );
  assert.equal(res.status, 200);
  const json = (await res.json()) as { ok: boolean; persisted: boolean };
  assert.equal(json.ok, true);
  assert.equal(json.persisted, true);
  const recFields = (savedBody.records as Array<{ fields: Record<string, unknown> }>)[0].fields;
  assert.equal(recFields.Phone, 'Not Provided');
  assert.match(String(recFields.Notes), /\[5★ Studio Praise\]/);
});
