import test from 'node:test';
import assert from 'node:assert/strict';

process.env.JWT_SECRET ||= 'unit-test-secret-unit-test-secret-1';
const { codeAt, decryptSecret, encryptSecret, matchStep, stepNow, toBase32 } = await import('../twoFactor.js');
const secret = Buffer.from('12345678901234567890');

test('codes match the published RFC 6238 examples', () => {
  for (const [seconds, code] of [[59, '287082'], [1111111109, '081804'], [1234567890, '005924'], [20000000000, '353130']]) {
    assert.equal(codeAt(secret, stepNow(seconds * 1000)), code);
  }
  assert.equal(toBase32(secret), 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
});

test('a code works for a neighbouring step but never twice', () => {
  const now = 1_700_000_000_000;
  const step = stepNow(now);
  assert.equal(matchStep(secret, codeAt(secret, step - 1), { now }), step - 1);
  assert.equal(matchStep(secret, codeAt(secret, step - 3), { now }), null);
  assert.equal(matchStep(secret, codeAt(secret, step), { now, after: step }), null);
});

test('the stored key is encrypted and tamper-proof', () => {
  const stored = encryptSecret(secret);
  assert.deepEqual(decryptSecret(stored), secret);
  const bytes = Buffer.from(stored, 'base64');
  bytes[bytes.length - 1] ^= 1;
  assert.throws(() => decryptSecret(bytes.toString('base64')));
});
