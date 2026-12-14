import test from 'node:test';
import assert from 'node:assert/strict';
import { passwordProblem, passwordScore } from '../password.js';

test('client password rules match the server rules', () => {
  assert.match(passwordProblem('short1'), /at least 8/);
  assert.match(passwordProblem('onlyletters'), /letter and one number/);
  assert.match(passwordProblem('password123'), /too easy/);
  assert.match(passwordProblem('uzairbaig2026', { email: 'uzairbaig@example.com' }), /name or email/);
  assert.equal(passwordProblem('Clinic-visit-42'), '');
});

test('strength score rises with length and variety', () => {
  assert.equal(passwordScore(''), 0);
  assert.equal(passwordScore('weak'), 1);
  assert.equal(passwordScore('visit2026x'), 2);
  assert.equal(passwordScore('longervisit2026'), 3);
  assert.equal(passwordScore('Longer-Visit-2026'), 4);
});
