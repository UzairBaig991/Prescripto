import test from 'node:test';
import assert from 'node:assert/strict';
import { cashSuggestions, changeDue, csvCell, newRequestId } from '../finance.js';

test('changeDue returns the change, or null when cash is short', () => {
  assert.equal(changeDue('1000', 650), 350);
  assert.equal(changeDue('0.3', 0.1), 0.2);
  assert.equal(changeDue('500', 650), null);
  assert.equal(changeDue('abc', 650), null);
});

test('cashSuggestions starts with the exact amount and rounds up to real notes', () => {
  assert.deepEqual(cashSuggestions(1850), [1850, 1900, 2000, 5000]);
  assert.deepEqual(cashSuggestions(5000), [5000]);
  assert.deepEqual(cashSuggestions(0), []);
});

test('csvCell escapes quotes and defuses spreadsheet formulas', () => {
  assert.equal(csvCell('a "b"'), '"a ""b"""');
  assert.equal(csvCell('=HYPERLINK("x")'), '"\'=HYPERLINK(""x"")"');
  assert.equal(csvCell(-50), '"-50"');
});

test('request ids are unique and accepted by the server format', () => {
  assert.match(newRequestId(), /^[\w-]{8,64}$/);
  assert.notEqual(newRequestId(), newRequestId());
});
