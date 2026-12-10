import test from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml, wrapEmailTemplate } from '../emailTemplates.js';
import {
  normalizeWhatsAppPhone,
  buildWhatsAppDeepLink,
  isWhatsAppCloudConfigured,
  getWhatsAppProviderMode,
  formatAppointmentConfirmationLetter,
  formatPrescriptionLetter,
} from '../whatsappConfig.js';

test('escapeHtml neutralizes HTML injection in email templates', () => {
  assert.equal(escapeHtml('<script>alert("x")</script>'), '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
  assert.equal(escapeHtml("O'Connor & Sons"), 'O&#39;Connor &amp; Sons');
});

test('wrapEmailTemplate escapes title and wraps Prescripto branding', () => {
  const html = wrapEmailTemplate('Booking <Confirmed>', '<p>Hello</p>');
  assert.ok(html.includes('Prescripto Healthcare'));
  assert.ok(html.includes('Booking &lt;Confirmed&gt;'));
  assert.ok(html.includes('<p>Hello</p>'));
});

test('backend normalizeWhatsAppPhone handles local, +intl, 00intl, and rejects placeholders', () => {
  assert.equal(normalizeWhatsAppPhone('0300 1234567'), '923001234567');
  assert.equal(normalizeWhatsAppPhone('+92-321-5556677'), '923215556677');
  assert.equal(normalizeWhatsAppPhone('00923215556677'), '923215556677');
  assert.equal(normalizeWhatsAppPhone('0000000000'), '');
  assert.equal(normalizeWhatsAppPhone('123'), '');
});

test('buildWhatsAppDeepLink produces valid wa.me links with fallback', () => {
  const valid = buildWhatsAppDeepLink('03001234567', 'Reminder: Visit tomorrow');
  assert.equal(valid, 'https://wa.me/923001234567?text=Reminder%3A%20Visit%20tomorrow');

  const fallback = buildWhatsAppDeepLink('0000000000', 'Reminder');
  assert.equal(fallback, 'https://wa.me/?text=Reminder');
});

test('isWhatsAppCloudConfigured and provider mode return valid values cleanly', () => {
  assert.equal(typeof isWhatsAppCloudConfigured(), 'boolean');
  assert.ok(['meta_cloud_api', 'twilio_api', 'direct_link'].includes(getWhatsAppProviderMode()));
});

test('formatAppointmentConfirmationLetter and formatPrescriptionLetter render formal clinic letters', () => {
  const letter = formatAppointmentConfirmationLetter({
    bookingRef: 'PRS-20261210-ABCD',
    userData: { name: 'Ali Raza', email: 'ali@example.com', phone: '03001234567' },
    docData: { name: 'Dr. Uzair', degree: 'MBBS', speciality: 'Neurologist' },
    slotDate: '2026-12-10',
    slotTime: '11:00',
    amount: 1500,
    consultationType: 'video',
    meetingLink: 'https://meet.jit.si/Prescripto-test',
    reason: 'Migraine follow-up',
  });
  assert.ok(letter.includes('PRESCRIPTO HEALTHCARE'));
  assert.ok(letter.includes('PRS-20261210-ABCD'));
  assert.ok(letter.includes('Ali Raza'));
  assert.ok(letter.includes('Video Consultation'));
  assert.ok(letter.includes('https://meet.jit.si/Prescripto-test'));

  const rxLetter = formatPrescriptionLetter({
    userData: { name: 'Ali Raza' },
    docData: { name: 'Dr. Uzair', speciality: 'Neurologist' },
    slotDate: '2026-12-10',
    prescription: { diagnosis: 'Migraine', medicines: ['Sumatriptan 50mg'], notes: 'Rest in dark room' },
  });
  assert.ok(rxLetter.includes('Official Digital Prescription'));
  assert.ok(rxLetter.includes('1. Sumatriptan 50mg'));
});
