import test from 'node:test';
import assert from 'node:assert/strict';

process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-hs256-signing';

const {
  computeVerificationCode,
  isValidVerificationCode,
  normalizeVerificationCode,
  maskPatientName,
  buildVerificationSummary,
  VERIFICATION_CODE_LENGTH,
} = await import('../verification.js');
const { periodForTime, matchesPreferredPeriod, isWaitlistDateAllowed } = await import('../waitlist.js');

const APPOINTMENT_ID = '64b7f0c2a1b2c3d4e5f60718';
const REF = 'PRS-20261215-A1B2';

test('verification codes are deterministic, fixed-length and unambiguous', () => {
  const code = computeVerificationCode(APPOINTMENT_ID, REF);
  assert.equal(code.length, VERIFICATION_CODE_LENGTH);
  assert.equal(code, computeVerificationCode(APPOINTMENT_ID, REF.toLowerCase()));
  assert.match(code, /^[A-HJ-NP-Z2-9]+$/);
});

test('verification codes differ per appointment and per secret', () => {
  const code = computeVerificationCode(APPOINTMENT_ID, REF);
  assert.notEqual(code, computeVerificationCode('64b7f0c2a1b2c3d4e5f60719', REF));
  assert.notEqual(code, computeVerificationCode(APPOINTMENT_ID, 'PRS-20261215-A1B3'));

  const original = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'a-completely-different-secret-value-for-testing';
  assert.notEqual(code, computeVerificationCode(APPOINTMENT_ID, REF));
  process.env.JWT_SECRET = original;
});

test('isValidVerificationCode accepts friendly formatting and rejects wrong codes', () => {
  const code = computeVerificationCode(APPOINTMENT_ID, REF);
  const spaced = `${code.slice(0, 4).toLowerCase()}-${code.slice(4)}`;
  assert.equal(isValidVerificationCode(APPOINTMENT_ID, REF, spaced), true);
  assert.equal(isValidVerificationCode(APPOINTMENT_ID, REF, 'AAAAAAAA'), false);
  assert.equal(isValidVerificationCode(APPOINTMENT_ID, REF, ''), false);
  assert.equal(normalizeVerificationCode(' ab-cd ef12345 '), 'ABCDEF12');
});

test('verification summary reveals only initials and no clinical details', () => {
  const summary = buildVerificationSummary({
    bookingRef: REF,
    userData: { name: 'Uzair Ahmed Baig', email: 'secret@example.com', phone: '923001234567' },
    docData: { name: 'Dr. Sara Khan', speciality: 'Neurologist' },
    slotDate: '2026-12-15',
    slotTime: '14:30',
    isCompleted: true,
    cancelled: false,
    payment: true,
    consultationType: 'video',
    prescription: { diagnosis: 'private', medicines: ['secret'], issuedAt: new Date('2026-12-15T10:00:00Z') },
  });

  assert.equal(summary.patientInitials, 'U. A. B.');
  assert.equal(summary.status, 'completed');
  assert.equal(summary.prescriptionIssued, true);
  const serialized = JSON.stringify(summary);
  for (const secret of ['secret@example.com', '923001234567', 'private', 'secret', 'Uzair']) {
    assert.equal(serialized.includes(secret), false, `leaked ${secret}`);
  }
  assert.equal(maskPatientName(''), 'Patient');
});

test('waitlist time preferences split the day at noon', () => {
  assert.equal(periodForTime('09:30'), 'morning');
  assert.equal(periodForTime('11:59'), 'morning');
  assert.equal(periodForTime('12:00'), 'afternoon');
  assert.equal(matchesPreferredPeriod('any', '16:00'), true);
  assert.equal(matchesPreferredPeriod('morning', '16:00'), false);
  assert.equal(matchesPreferredPeriod('afternoon', '16:00'), true);
});

test('waitlist dates must be real days within the next 30 days', () => {
  const now = new Date(2026, 11, 14, 15, 0, 0);
  assert.equal(isWaitlistDateAllowed('2026-12-14', now), true);
  assert.equal(isWaitlistDateAllowed('2027-01-13', now), true);
  assert.equal(isWaitlistDateAllowed('2027-01-14', now), false);
  assert.equal(isWaitlistDateAllowed('2026-12-13', now), false);
  assert.equal(isWaitlistDateAllowed('2026-02-30', now), false);
  assert.equal(isWaitlistDateAllowed('tomorrow', now), false);
});
