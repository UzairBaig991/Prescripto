import test from 'node:test';
import assert from 'node:assert/strict';
import { billingSummary, drawerExpected, normalizeReference, parseAmount } from '../billing.js';
import { can, resolveActor } from '../../middlewares/authStaff.js';
import { signAdminToken, signRoleToken } from '../tokens.js';

test('parseAmount accepts rupees with up to two decimals and nothing else', () => {
  assert.equal(parseAmount('1500'), 1500);
  assert.equal(parseAmount(99.5), 99.5);
  for (const bad of ['', '0', '-5', '1e5', '12.345', 'abc', null, undefined, {}, NaN, Infinity, '99999999999']) {
    assert.equal(parseAmount(bad), null, String(bad));
  }
  assert.equal(parseAmount('0', { allowZero: true }), 0);
});

test('billingSummary follows a bill from unpaid to paid', () => {
  assert.equal(billingSummary({ amount: 2000 }).status, 'unpaid');
  const partial = billingSummary({ amount: 2000, discountAmount: 200, amountPaid: 800 });
  assert.deepEqual([partial.net, partial.balance, partial.status], [1800, 1000, 'partial']);
  assert.equal(billingSummary({ amount: 2000, discountAmount: 200, amountPaid: 1800 }).status, 'paid');
  assert.equal(billingSummary({ amount: 2000, discountAmount: 2000, payment: true }).status, 'paid');
});

test('visits marked paid before the ledger existed count as fully paid', () => {
  const legacy = billingSummary({ amount: 1500, payment: true });
  assert.deepEqual([legacy.paid, legacy.balance, legacy.status], [1500, 0, 'paid']);
  assert.equal(billingSummary({ amount: 1500, payment: true, cancelled: true }).status, 'refund_due');
});

test('a refund never makes the patient owe the money again', () => {
  const refunded = billingSummary({ amount: 1000, amountPaid: 1000, amountRefunded: 1000 });
  assert.deepEqual([refunded.balance, refunded.held, refunded.status], [0, 0, 'refunded']);
  assert.equal(billingSummary({ amount: 1000, amountPaid: 1000, amountRefunded: 300 }).status, 'paid');
});

test('cancelled visits owe nothing but flag money to give back', () => {
  assert.equal(billingSummary({ amount: 1000, cancelled: true }).status, 'void');
  const due = billingSummary({ amount: 1000, amountPaid: 400, cancelled: true });
  assert.deepEqual([due.balance, due.held, due.status], [0, 400, 'refund_due']);
  assert.equal(billingSummary({ amount: 1000, amountPaid: 400, amountRefunded: 400, cancelled: true }).status, 'refunded');
});

test('decimal amounts do not drift', () => {
  assert.equal(billingSummary({ amount: 0.3, amountPaid: 0.1 + 0.2 }).balance, 0);
  assert.equal(drawerExpected({ openingFloat: 0.1, cashSales: 0.2, paidIn: 0, cashRefunds: 0.1, paidOut: 0 }), 0.2);
});

test('normalizeReference treats spacing and case as the same transaction', () => {
  assert.equal(normalizeReference(' tx 12ab '), normalizeReference('TX12AB'));
});

test('staff permissions separate collecting money from approving it', () => {
  assert.ok(can({ role: 'cashier' }, 'desk'));
  assert.ok(!can({ role: 'cashier' }, 'finance'));
  assert.ok(!can({ role: 'cashier' }, 'reception'));
  assert.ok(can({ role: 'receptionist' }, 'reception') && !can({ role: 'receptionist' }, 'finance'));
  assert.ok(can({ role: 'manager' }, 'finance'));
  assert.ok(!can({ role: 'manager' }, 'owner'));
  assert.ok(can({ role: 'admin' }, 'owner'));
  assert.ok(!can({ role: 'constructor' }, 'desk'));
});

test('resolveActor rejects deactivated, signed-out and non-staff tokens', async () => {
  process.env.JWT_SECRET ||= 'test-secret-that-is-long-enough-for-tests';
  process.env.ADMIN_EMAIL = 'owner@example.com';
  const id = '507f1f77bcf86cd799439011';
  const token = signRoleToken({ id, tv: 1 }, 'staff');
  const as = (staff) => resolveActor(token, { loadStaff: async () => staff });
  assert.equal((await as({ name: 'Sana', role: 'cashier', active: true, tokenVersion: 1 })).role, 'cashier');
  assert.equal(await as({ name: 'Sana', role: 'cashier', active: false, tokenVersion: 1 }), null);
  assert.equal(await as({ name: 'Sana', role: 'cashier', active: true, tokenVersion: 2 }), null);
  assert.equal(await as(null), null);
  assert.equal(await resolveActor(signRoleToken({ id, tv: 0 }, 'doctor')), null);
  assert.equal(await resolveActor(signAdminToken('other@example.com')), null);
  assert.equal((await resolveActor(signAdminToken('owner@example.com'))).role, 'admin');
});

test('a missed visit owes nothing and is not chased as a refund', () => {
  const missed = { amount: 2000, cancelled: true, noShow: true };
  assert.equal(billingSummary(missed).status, 'void');
  assert.equal(billingSummary(missed).balance, 0);
  assert.equal(billingSummary({ ...missed, amountPaid: 2000, payment: true }).status, 'paid');
});
