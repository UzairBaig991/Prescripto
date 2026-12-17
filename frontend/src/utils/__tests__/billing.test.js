import test from 'node:test';
import assert from 'node:assert/strict';
import { describeBill, summarizeBills } from '../billing.js';

test('describeBill explains each stage in plain words', () => {
  assert.equal(describeBill({ status: 'unpaid', balance: 100 }).text, 'Not paid yet');
  assert.equal(describeBill({ status: 'partial', balance: 1500 }).text, 'Rs. 1,500 left to pay');
  assert.equal(describeBill({ status: 'refund_due', held: 500 }).text, 'Rs. 500 refund on its way');
  assert.equal(describeBill({ status: 'unpaid' }, true).text, 'Payment being checked');
  assert.equal(describeBill(undefined).text, '');
});

test('summarizeBills adds up visits and ignores missing bills', () => {
  const totals = summarizeBills([
    { billing: { status: 'partial', balance: 500, paid: 1500, refunded: 0, held: 1500 } },
    { billing: { status: 'refund_due', balance: 0, paid: 800, refunded: 300, held: 500 } },
    {},
  ]);
  assert.deepEqual(totals, { owed: 500, paid: 2000, refundDue: 500 });
});
