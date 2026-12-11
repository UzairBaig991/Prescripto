import test from 'node:test';
import assert from 'node:assert/strict';
import sanitizeRequest, { sanitizePayload } from '../../middlewares/sanitize.js';

test('sanitizePayload strips MongoDB operator keys and prototype pollution keys recursively', () => {
  const malicious = {
    email: 'user@example.com',
    $gt: '',
    nested: {
      $ne: null,
      'profile.role': 'admin',
      safeField: 'kept',
      constructor: { polluted: true },
    },
    items: [{ $where: '1==1', ok: true }],
  };

  const cleaned = sanitizePayload(malicious);
  assert.equal(cleaned.email, 'user@example.com');
  assert.equal('$gt' in cleaned, false);
  assert.equal('$ne' in cleaned.nested, false);
  assert.equal('profile.role' in cleaned.nested, false);
  assert.equal(Object.prototype.hasOwnProperty.call(cleaned.nested, 'constructor'), false);
  assert.equal(cleaned.nested.safeField, 'kept');
  assert.deepEqual(cleaned.items, [{ ok: true }]);
});

test('sanitizeRequest middleware cleans req.body and req.query in place and invokes next', () => {
  const req = {
    body: { name: 'Ali', $regex: '.*' },
    query: { speciality: 'Cardiologist', $where: 'true' },
  };
  let nextCalled = false;
  sanitizeRequest(req, {}, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
  assert.deepEqual(req.body, { name: 'Ali' });
  assert.deepEqual(req.query, { speciality: 'Cardiologist' });
});
