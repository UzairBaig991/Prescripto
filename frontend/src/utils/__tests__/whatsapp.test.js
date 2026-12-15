import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeWhatsAppPhone,
  buildWhatsAppUrl,
  buildClinicSupportWhatsAppUrl,
  buildAppointmentWhatsAppUrl,
  buildPrescriptionWhatsAppUrl,
} from '../whatsapp.js';
import { buildGoogleCalendarUrl } from '../calendar.js';

test('normalizeWhatsAppPhone handles local, +intl, 00intl, and rejects placeholders', () => {
  assert.equal(normalizeWhatsAppPhone('0300-1234567'), '923001234567');
  assert.equal(normalizeWhatsAppPhone('+92 345 6745678'), '923456745678');
  assert.equal(normalizeWhatsAppPhone('00923456745678'), '923456745678');
  assert.equal(normalizeWhatsAppPhone('0000000000'), '');
  assert.equal(normalizeWhatsAppPhone('12345'), '');
  assert.equal(normalizeWhatsAppPhone(''), '');
});

test('buildClinicSupportWhatsAppUrl uses contact picker when no clinic number is set, or targets explicit recipient', () => {
  const openPicker = buildClinicSupportWhatsAppUrl('Need help booking');
  assert.ok(openPicker.startsWith('https://wa.me/?text='));
  assert.ok(openPicker.includes(encodeURIComponent('Need help booking')));
  assert.ok(!openPicker.includes('undefined'));

  const direct = buildClinicSupportWhatsAppUrl('Need help booking', '03001234567');
  assert.ok(direct.startsWith('https://wa.me/923001234567?text='));
});

test('buildWhatsAppUrl falls back to contact picker when phone is invalid', () => {
  const url = buildWhatsAppUrl('Hello', '0000000000');
  assert.equal(url, 'https://wa.me/?text=Hello');
});

test('buildAppointmentWhatsAppUrl encodes doctor, date, time, and fee cleanly', () => {
  const url = buildAppointmentWhatsAppUrl(
    {
      docData: { name: 'Dr. Ayesha Khan', speciality: 'Cardiologist' },
      slotDate: '2026-12-10',
      slotTime: '11:30',
      amount: 2500,
      reason: 'Routine heart checkup',
    },
    'Rs.'
  );
  const decoded = decodeURIComponent(url);
  assert.ok(url.startsWith('https://wa.me/?text='));
  assert.ok(decoded.includes('PRESCRIPTO HEALTHCARE'));
  assert.ok(decoded.includes('Dr. Ayesha Khan'));
  assert.ok(decoded.includes('Cardiologist'));
  assert.ok(decoded.includes('2026-12-10'));
  assert.ok(decoded.includes('11:30'));
  assert.ok(decoded.includes('Rs. 2500'));
  assert.ok(decoded.includes('Routine heart checkup'));
  assert.ok(!decoded.includes('undefined'));
});

test('buildPrescriptionWhatsAppUrl formats diagnosis, medicines, notes, and follow-up', () => {
  const url = buildPrescriptionWhatsAppUrl({
    docData: { name: 'Dr. Bilal', speciality: 'General Physician' },
    slotDate: '2026-12-10',
    prescription: {
      diagnosis: 'Mild flu',
      medicines: ['Paracetamol 500mg', 'Vitamin C'],
      notes: 'Rest and hydrate',
      followUpDate: '2026-12-17',
    },
  });
  const decoded = decodeURIComponent(url);
  assert.ok(decoded.includes('Mild flu'));
  assert.ok(decoded.includes('1. Paracetamol 500mg'));
  assert.ok(decoded.includes('2. Vitamin C'));
  assert.ok(decoded.includes('Rest and hydrate'));
  assert.ok(decoded.includes('2026-12-17'));
});

test('buildGoogleCalendarUrl creates a valid 30-minute event link', () => {
  const url = buildGoogleCalendarUrl({
    docData: { name: 'Dr. Sara', speciality: 'Dermatologist', address: { line1: 'Main Clinic' } },
    slotDate: '2026-12-10',
    slotTime: '14:00',
    reason: 'Skin consultation',
  });
  assert.ok(url.startsWith('https://calendar.google.com/calendar/render?'));
  assert.ok(url.includes('dates=20261210T140000%2F20261210T143000'));
  assert.ok(url.includes('Dr.+Sara'));
});

test('buildAppointmentWhatsAppUrl includes 3-section receipt layout, dual-phase timing, triage, and payment mode', () => {
  const url = buildAppointmentWhatsAppUrl(
    {
      bookingRef: 'PRS-20261211-991A',
      userData: { name: 'Uzair Baig', email: 'baiguzair53@gmail.com', phone: '03001234567' },
      docData: { name: 'Dr. Hamza Ali', degree: 'MBBS, FCPS', speciality: 'Cardiologist' },
      slotDate: '2026-12-12',
      slotTime: '10:00',
      amount: 3000,
      consultationType: 'video',
      meetingLink: 'https://meet.jit.si/Prescripto-Demo',
      dualPhaseTiming: { intakeStart: '10:00', doctorStart: '10:10', visitEnd: '10:30' },
      triage: { level: 'Urgent', score: 82 },
      preVisitIntake: { preferredPaymentMethod: 'upfront_express' },
      reason: 'Chest tightness',
    },
    'Rs.',
    '03001234567'
  );
  const decoded = decodeURIComponent(url);
  assert.ok(url.startsWith('https://wa.me/923001234567?text='));
  assert.ok(decoded.includes('1. PATIENT PARTICULARS'));
  assert.ok(decoded.includes('2. CONSULTATION DETAILS'));
  assert.ok(decoded.includes('3. FEE & PAYMENT RECEIPT'));
  assert.ok(decoded.includes('PRS-20261211-991A'));
  assert.ok(decoded.includes('10:00–10:10 Intake'));
  assert.ok(decoded.includes('Priority Triage: Urgent'));
  assert.ok(decoded.includes('Express check-in (pay on arrival)'));
});
