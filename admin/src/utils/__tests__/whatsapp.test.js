import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeWhatsAppPhone, getPatientReminderWhatsAppInfo } from '../whatsapp.js';

test('admin normalizeWhatsAppPhone converts local Pakistani numbers and rejects placeholders', () => {
  assert.equal(normalizeWhatsAppPhone('0321-9876543'), '923219876543');
  assert.equal(normalizeWhatsAppPhone('0000000000'), '');
});

test('getPatientReminderWhatsAppInfo flags valid vs missing patient phone cleanly', () => {
  const withPhone = getPatientReminderWhatsAppInfo({
    userData: { name: 'Ali', phone: '03001112233' },
    docData: { name: 'Dr. Omar' },
    slotDate: '2026-12-11',
    slotTime: '10:30',
  });
  assert.equal(withPhone.hasValidPhone, true);
  assert.equal(withPhone.phone, '923001112233');
  assert.ok(withPhone.url.startsWith('https://wa.me/923001112233?text='));

  const placeholderPhone = getPatientReminderWhatsAppInfo({
    userData: { name: 'Ali', phone: '0000000000' },
    docData: { name: 'Dr. Omar' },
    slotDate: '2026-12-11',
    slotTime: '10:30',
  });
  assert.equal(placeholderPhone.hasValidPhone, false);
  assert.ok(placeholderPhone.url.startsWith('https://wa.me/?text='));
});
