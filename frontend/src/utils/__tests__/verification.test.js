import test from 'node:test';
import assert from 'node:assert/strict';
import { buildVerificationUrl, formatVerificationCode } from '../verification.js';

test('formatVerificationCode groups the code for readability', () => {
  assert.equal(formatVerificationCode('abcd2345'), 'ABCD-2345');
  assert.equal(formatVerificationCode('AB-CD 2345'), 'ABCD-2345');
  assert.equal(formatVerificationCode(''), '');
});

test('buildVerificationUrl links to the public verify page with an encoded code', () => {
  const url = buildVerificationUrl(
    { bookingRef: 'PRS-20261215-A1B2', verificationCode: 'ABCD2345' },
    'https://prescripto.example'
  );
  assert.equal(url, 'https://prescripto.example/verify/PRS-20261215-A1B2?code=ABCD2345');
  assert.equal(buildVerificationUrl({ bookingRef: 'PRS-1' }, 'https://x'), '');
});
