import test from 'node:test';
import assert from 'node:assert/strict';

const {
  createResetToken,
  hashResetToken,
  resetExpiryFrom,
  getPatientAppUrl,
  buildResetUrl,
  validateNewPassword,
  RESET_TOKEN_TTL_MINUTES,
} = await import('../passwordReset.js');
const { isReminderDue, slotStartTime, REMINDER_LEAD_MS } = await import('../reminderScheduler.js');
const { holdSlot, getActiveLocksForDoctor, releaseSlot } = await import('../slotLockManager.js');

test('reset tokens are random, 64 hex chars, and only their hash is stored', () => {
  const a = createResetToken();
  const b = createResetToken();
  assert.match(a.token, /^[a-f0-9]{64}$/);
  assert.notEqual(a.token, b.token);
  assert.equal(a.tokenHash, hashResetToken(a.token));
  assert.notEqual(a.tokenHash, a.token);
});

test('reset links expire after the configured window', () => {
  const now = new Date('2026-12-14T10:00:00Z');
  assert.equal(resetExpiryFrom(now).getTime() - now.getTime(), RESET_TOKEN_TTL_MINUTES * 60 * 1000);
});

test('reset links use the configured app URL, never request headers', () => {
  assert.equal(getPatientAppUrl({ PATIENT_APP_URL: 'https://care.example.com/' }), 'https://care.example.com');
  assert.equal(getPatientAppUrl({ CORS_ORIGINS: 'https://a.example.com, https://b.example.com' }), 'https://a.example.com');
  assert.equal(getPatientAppUrl({}), 'http://localhost:5173');
  assert.equal(
    buildResetUrl('abc', 'pat+1@example.com', { PATIENT_APP_URL: 'https://care.example.com' }),
    'https://care.example.com/reset-password?token=abc&email=pat%2B1%40example.com'
  );
});

test('password rules reject weak or personal passwords', () => {
  assert.match(validateNewPassword('short1'), /at least 8/);
  assert.match(validateNewPassword('onlyletters'), /letter and one number/);
  assert.match(validateNewPassword('12345678'), /letter and one number/);
  assert.match(validateNewPassword('password123'), /too easy/);
  assert.match(validateNewPassword('uzairbaig2026', { email: 'uzairbaig@example.com' }), /name or email/);
  assert.equal(validateNewPassword('Clinic-visit-42'), '');
});

const at = (iso) => new Date(iso);
const appt = (overrides = {}) => ({
  slotDate: '2026-12-15',
  slotTime: '10:30',
  cancelled: false,
  isCompleted: false,
  reminderSentAt: null,
  date: at('2026-12-10T09:00:00').getTime(),
  ...overrides,
});

test('slotStartTime parses the clinic wall-clock time', () => {
  const start = slotStartTime('2026-12-15', '10:30');
  assert.equal(start.getHours(), 10);
  assert.equal(start.getMinutes(), 30);
  assert.equal(slotStartTime('bad', '10:30'), null);
});

test('a reminder is due only within 24 hours of the visit', () => {
  assert.equal(isReminderDue(appt(), at('2026-12-14T10:31:00')), true);
  assert.equal(isReminderDue(appt(), at('2026-12-14T10:29:00')), false); // more than 24h away
  assert.equal(isReminderDue(appt(), at('2026-12-15T10:31:00')), false); // already started
  assert.equal(REMINDER_LEAD_MS, 24 * 60 * 60 * 1000);
});

test('no reminder for cancelled, completed, already-reminded or just-booked visits', () => {
  const now = at('2026-12-14T18:00:00');
  assert.equal(isReminderDue(appt({ cancelled: true }), now), false);
  assert.equal(isReminderDue(appt({ isCompleted: true }), now), false);
  assert.equal(isReminderDue(appt({ reminderSentAt: new Date() }), now), false);
  assert.equal(isReminderDue(appt({ date: at('2026-12-14T17:00:00').getTime() }), now), false);
  assert.equal(isReminderDue(appt({ date: at('2026-12-14T15:30:00').getTime() }), now), true);
});

test('public slot holds never reveal other patients and flag the viewer\'s own hold', () => {
  const doc = 'doc-privacy-test';
  holdSlot(doc, '2026-12-20', '11:00', 'patient-a');
  holdSlot(doc, '2026-12-20', '11:30', 'patient-b');

  const asA = getActiveLocksForDoctor(doc, 'patient-a')['2026-12-20'];
  assert.equal(JSON.stringify(asA).includes('patient-'), false);
  assert.deepEqual(asA.map((l) => [l.slotTime, l.heldByYou]).sort(), [['11:00', true], ['11:30', false]]);

  const anonymous = getActiveLocksForDoctor(doc)['2026-12-20'];
  assert.equal(anonymous.every((l) => l.heldByYou === false), true);

  releaseSlot(doc, '2026-12-20', '11:00', 'patient-a');
  releaseSlot(doc, '2026-12-20', '11:30', 'patient-b');
});
