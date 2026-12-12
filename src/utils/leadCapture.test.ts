import test from 'node:test';
import assert from 'node:assert/strict';
import {
  saveCapturedLead,
  getCapturedLeads,
  updateLeadStatus,
  clearAllCapturedLeads,
  purgeLegacyBrowserPii,
  sendLeadToAirtable,
  VIP_CLAIMED_STORAGE_KEY,
} from './leadCapture';

test('saveCapturedLead and getCapturedLeads keep leads newest first in memory only', () => {
  clearAllCapturedLeads();

  saveCapturedLead({
    referenceCode: 'NOVA-PR1125',
    clientName: 'Priya Sharma',
    clientPhone: '+91 9876543210',
    clientEmail: 'priya@example.com',
    ritualName: 'O3+ Professional Facial',
    categoryId: 'facials',
    duration: '60 min',
    examplePrice: '',
    preferredDate: '2026-11-25',
    preferredTime: '11:00 AM',
    notes: 'Hydration focus',
    status: 'confirmed_on_site',
    sentNotification: false,
  });

  saveCapturedLead({
    referenceCode: 'NOVA-AN1126',
    clientName: 'Ananya Verma',
    clientPhone: '+91 9123456789',
    clientEmail: 'ananya@example.com',
    ritualName: 'Bridal Beauty Consultation',
    categoryId: 'makeup',
    duration: '90 min',
    examplePrice: '₹8,500',
    preferredDate: '2026-11-26',
    preferredTime: '02:30 PM',
    notes: 'Spring wedding',
    status: 'draft_entered',
    sentNotification: false,
  });

  const leads = getCapturedLeads();
  assert.equal(leads.length, 2);
  assert.equal(leads[0].clientName, 'Ananya Verma');
  assert.equal(leads[1].clientName, 'Priya Sharma');
});

test('in-memory session leads are strictly capped at 20 records', () => {
  clearAllCapturedLeads();
  for (let i = 0; i < 25; i++) {
    saveCapturedLead({
      referenceCode: `NOVA-T${i}`,
      clientName: `Guest ${i}`,
      clientPhone: `+91 98765432${String(i).padStart(2, '0')}`,
      clientEmail: '',
      ritualName: 'O3+ Professional Facial',
      categoryId: 'facials',
      duration: '60 min',
      examplePrice: '',
      preferredDate: '2026-11-28',
      preferredTime: '11:00 AM',
      notes: '',
      status: 'confirmed_on_site',
      sentNotification: false,
    });
  }
  assert.equal(getCapturedLeads().length, 20);
  clearAllCapturedLeads();
});

test('updateLeadStatus cleanly transitions in-memory workflow state', () => {
  clearAllCapturedLeads();

  const lead = saveCapturedLead({
    referenceCode: 'NOVA-PR1125',
    clientName: 'Priya Sharma',
    clientPhone: '+91 9876543210',
    clientEmail: 'priya@example.com',
    ritualName: 'O3+ Professional Facial',
    categoryId: 'facials',
    duration: '60 min',
    examplePrice: '',
    preferredDate: '2026-11-25',
    preferredTime: '11:00 AM',
    notes: '',
    status: 'confirmed_on_site',
    sentNotification: false,
  });

  assert.equal(lead.status, 'confirmed_on_site');

  const updated = updateLeadStatus(lead.id, 'dispatched_whatsapp');
  assert.ok(updated);
  assert.equal(updated.status, 'dispatched_whatsapp');

  const leads = getCapturedLeads();
  assert.equal(leads[0].status, 'dispatched_whatsapp');
  clearAllCapturedLeads();
});

test('purgeLegacyBrowserPii scrubs stored PII and masks phone in VIP claimed storage key', () => {
  const store = new Map<string, string>([
    ['nova_captured_leads_v1', '[{"clientPhone":"+91 9999999999"}]'],
    ['nova_concierge_settings_v1', '{"securityPin":"1428"}'],
    [VIP_CLAIMED_STORAGE_KEY, '+91 98765 43210'],
    ['nova_vip_privilege_dismissed_v1', 'true'],
  ]);

  const origWindow = (globalThis as Record<string, unknown>).window;
  (globalThis as Record<string, unknown>).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    },
  };

  try {
    purgeLegacyBrowserPii();
    assert.equal(store.has('nova_captured_leads_v1'), false);
    assert.equal(store.has('nova_concierge_settings_v1'), false);
    assert.equal(store.get(VIP_CLAIMED_STORAGE_KEY), 'claimed');
    assert.equal(store.get('nova_vip_privilege_dismissed_v1'), 'true');
  } finally {
    if (origWindow === undefined) {
      delete (globalThis as Record<string, unknown>).window;
    } else {
      (globalThis as Record<string, unknown>).window = origWindow;
    }
  }
});

test('sendLeadToAirtable silently drops honeypot-filled calls without network execution', async () => {
  const res = await sendLeadToAirtable(
    {
      id: 'test-hp',
      referenceCode: 'NOVA-HP01',
      clientName: 'Bot User',
      clientPhone: '+91 9196355139',
      clientEmail: '',
      ritualName: 'O3+ Professional Facial',
      categoryId: 'facials',
      duration: '60 min',
      examplePrice: '',
      preferredDate: '2026-11-26',
      preferredTime: '11:00 AM',
      notes: '',
      capturedAtIso: new Date().toISOString(),
      updatedAtIso: new Date().toISOString(),
      status: 'confirmed_on_site',
      sentNotification: false,
    },
    { honeypot: 'http://spam-bot.example' }
  );
  assert.equal(res, true);
});
