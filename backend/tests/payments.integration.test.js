// End-to-end payment tests. They start the real server against a throwaway
// database and a local stand-in for Stripe, with email and WhatsApp switched off.
//
//   TEST_MONGODB_URI=mongodb://127.0.0.1:27017 npm run test:integration
//
// A uniquely named database is created on that server and dropped at the end.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';

const baseUri = process.env.TEST_MONGODB_URI;
const skip = baseUri ? false : 'TEST_MONGODB_URI is not set';
const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEBHOOK_SECRET = 'whsec_test_secret';
const PORT = 4800 + Math.floor(Math.random() * 900);
const API = `http://127.0.0.1:${PORT}/api`;

let server;
let stripeServer;
let db;
let admin;
let cashier;
let manager;
let patient;
let stranger;
let stripeRefundMode = 'ok';
const sessions = new Map();
const stripeRefunds = [];

const call = async (method, url, { token, staff, body, form } = {}) => {
  const response = await fetch(`${API}${url}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(staff ? { atoken: staff } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: form || (body ? JSON.stringify(body) : undefined),
  });
  const data = await response.json().catch(() => ({}));
  return { status: response.status, ...data };
};

const startFakeStripe = () =>
  new Promise((resolve) => {
    stripeServer = http.createServer((req, res) => {
      let raw = '';
      req.on('data', (chunk) => (raw += chunk));
      req.on('end', () => {
        const params = new URLSearchParams(raw);
        const reply = (status, value) => {
          res.writeHead(status, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(value));
        };
        const match = /^\/v1\/checkout\/sessions(?:\/([^/]+))?(\/expire)?$/.exec(req.url.split('?')[0]);
        if (match && req.method === 'POST' && !match[1]) {
          const id = `cs_test_${crypto.randomBytes(6).toString('hex')}`;
          const session = {
            id,
            object: 'checkout.session',
            status: 'open',
            payment_status: 'unpaid',
            url: `https://checkout.stripe.test/${id}`,
            amount_total: Number(params.get('line_items[0][price_data][unit_amount]')),
            currency: params.get('line_items[0][price_data][currency]'),
            metadata: { paymentId: params.get('metadata[paymentId]') },
            payment_intent: null,
          };
          sessions.set(id, session);
          return reply(200, session);
        }
        if (match && match[2]) {
          const session = sessions.get(match[1]);
          if (session.status !== 'open') {
            return reply(400, { error: { type: 'invalid_request_error', message: 'Session is not open' } });
          }
          session.status = 'expired';
          return reply(200, session);
        }
        if (match) return reply(200, sessions.get(match[1]));
        if (req.url === '/v1/refunds') {
          if (stripeRefundMode === 'declined') {
            return reply(400, { error: { type: 'invalid_request_error', message: 'No such charge' } });
          }
          if (stripeRefundMode === 'down') {
            return reply(500, { error: { type: 'api_error', message: 'Down' } });
          }
          stripeRefunds.push({ key: req.headers['idempotency-key'], amount: Number(params.get('amount')) });
          return reply(200, { id: 're_1', object: 'refund', status: 'succeeded' });
        }
        return reply(404, { error: { type: 'invalid_request_error', message: req.url } });
      });
    });
    stripeServer.listen(0, '127.0.0.1', () => resolve(stripeServer.address().port));
  });

const payInStripe = (url) => {
  const session = sessions.get(url.split('/').pop());
  Object.assign(session, { status: 'complete', payment_status: 'paid', payment_intent: `pi_${session.id}` });
  return session;
};

const sendWebhook = (type, object, secret = WEBHOOK_SECRET) => {
  const payload = JSON.stringify({ id: 'evt_1', object: 'event', type, data: { object } });
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = crypto.createHmac('sha256', secret).update(`${timestamp}.${payload}`).digest('hex');
  return fetch(`${API}/payments/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'stripe-signature': `t=${timestamp},v1=${signature}` },
    body: payload,
  });
};

const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

let visitCount = 0;
const makeVisit = async (fields = {}) => {
  visitCount += 1;
  const { insertedId } = await db.collection('appointments').insertOne({
    bookingRef: `PRS-TEST-${visitCount}`,
    userId: patient.id,
    docId: '507f1f77bcf86cd799439099',
    slotDate: today(),
    slotTime: '10:00',
    userData: { name: 'Ayesha Khan', email: 'ayesha@example.com', phone: '03001234567' },
    docData: { name: 'Dr. Ali', speciality: 'Dermatologist' },
    amount: 2000,
    date: Date.now(),
    cancelled: false,
    payment: false,
    isCompleted: false,
    prescription: { diagnosis: 'private', medicines: [] },
    ...fields,
  });
  return String(insertedId);
};
const readVisit = async (id) => (await call('GET', `/finance/visits/${id}`, { staff: admin })).visit;
const ledger = async (id) => (await call('GET', `/finance/visits/${id}`, { staff: admin })).payments;
const collect = (id, staff, body) => call('POST', `/finance/visits/${id}/collect`, { staff, body });
const currentShift = async (staff) => (await call('GET', '/finance/shifts/current', { staff })).shift;

const register = async (name, email) => {
  const result = await call('POST', '/user/register', { body: { name, email, password: 'Str0ngPass99' } });
  const token = result.token;
  return { token, id: JSON.parse(Buffer.from(token.split('.')[1], 'base64url')).id };
};

before(async () => {
  if (skip) return;
  const stripePort = await startFakeStripe();
  const uri = new URL(baseUri);
  uri.pathname = `/prescripto_test_${Date.now()}`;
  server = spawn(process.execPath, ['server.js'], {
    cwd: backendDir,
    env: {
      ...process.env,
      PORT: String(PORT),
      MONGODB_URI: uri.href,
      JWT_SECRET: 'integration-test-secret-integration-test',
      ADMIN_EMAIL: 'owner@example.com',
      ADMIN_PASSWORD: 'owner-password',
      CORS_ORIGINS: '',
      PATIENT_APP_URL: 'http://localhost:5173',
      REMINDERS_ENABLED: 'false',
      EMAIL_USER: '',
      EMAIL_PASS: '',
      WHATSAPP_PHONE_NUMBER_ID: '',
      WHATSAPP_ACCESS_TOKEN: '',
      TWILIO_ACCOUNT_SID: '',
      STRIPE_SECRET_KEY: 'sk_test_local',
      STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
      STRIPE_CURRENCY: 'pkr',
      STRIPE_API_BASE: `http://127.0.0.1:${stripePort}`,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  server.stderr.on('data', (chunk) => (log += chunk));
  await new Promise((resolve, reject) => {
    server.stdout.on('data', (chunk) => String(chunk).includes('Server started') && resolve());
    server.on('exit', () => reject(new Error(`Server did not start: ${log}`)));
    setTimeout(() => reject(new Error(`Server start timed out: ${log}`)), 30000).unref();
  });
  if (process.env.SHOW_SERVER_LOG) server.stderr.pipe(process.stderr);

  db = (await mongoose.createConnection(uri.href).asPromise()).db;
  admin = (await call('POST', '/admin/login', { body: { email: 'owner@example.com', password: 'owner-password' } })).token;
  for (const role of ['cashier', 'manager']) {
    const created = await call('POST', '/finance/staff', {
      staff: admin,
      body: { name: `Test ${role}`, email: `${role}@example.com`, role, password: 'Cl1nicDesk77' },
    });
    assert.equal(created.status, 201, created.message);
  }
  const signIn = async (role) => (await call('POST', '/admin/login', { body: { email: `${role}@example.com`, password: 'Cl1nicDesk77' } })).token;
  cashier = await signIn('cashier');
  manager = await signIn('manager');
  patient = await register('Ayesha Khan', 'ayesha@example.com');
  stranger = await register('Bilal Ahmed', 'bilal@example.com');
});

after(async () => {
  if (skip) return;
  const proofs = (await db?.collection('payments').find({ proofFile: /^proof-/ }).toArray()) || [];
  for (const { proofFile } of proofs) fs.rmSync(path.join(backendDir, 'private/payment-proofs', proofFile), { force: true });
  await db?.dropDatabase();
  await mongoose.disconnect();
  for (const connection of mongoose.connections) await connection.close();
  server?.kill();
  stripeServer?.close();
});

test('roles only reach what they should', { skip }, async () => {
  const id = await makeVisit();
  assert.equal((await call('GET', '/finance/visits')).status, 401);
  assert.equal((await call('GET', '/finance/visits', { staff: patient.token })).status, 401);
  assert.equal((await call('GET', '/finance/visits', { staff: cashier })).status, 200);
  assert.equal((await call('GET', '/finance/report', { staff: cashier })).status, 403);
  assert.equal((await call('POST', `/finance/visits/${id}/refund`, { staff: cashier, body: {} })).status, 403);
  assert.equal((await call('GET', '/finance/staff', { staff: manager })).status, 403);
  // Staff tokens never open the rest of the admin portal.
  assert.equal((await call('GET', '/admin/patients', { staff: manager })).status, 401);
  const detail = await call('GET', `/finance/visits/${id}`, { staff: cashier });
  assert.ok(!JSON.stringify(detail).includes('private'), 'medical details must not reach the desk');
});

test('cash needs an open drawer, and the drawer keeps count', { skip }, async () => {
  const id = await makeVisit();
  const closed = await collect(id, cashier, { method: 'cash', amount: 500 });
  assert.equal(closed.status, 409);
  assert.equal((await readVisit(id)).billing.paid, 0, 'a refused payment must be rolled back');

  assert.equal((await call('POST', '/finance/shifts', { staff: cashier, body: { openingFloat: 1000 } })).status, 201);
  assert.equal((await call('POST', '/finance/shifts', { staff: cashier, body: { openingFloat: 1 } })).status, 409);

  assert.equal((await collect(id, cashier, { method: 'cash', amount: 500, cashTendered: 400 })).status, 400);
  const part = await collect(id, cashier, { method: 'cash', amount: 500, cashTendered: 1000 });
  assert.equal(part.status, 201, part.message);
  assert.equal(part.payment.changeGiven, 500);
  assert.match(part.payment.receiptNo, /^RCT-\d{4}-\d{6}$/);
  assert.equal(part.visit.billing.status, 'partial');
  assert.equal((await collect(id, cashier, { method: 'cash', amount: 1501 })).status, 409);
  const rest = await collect(id, cashier, { method: 'cash', amount: 1500 });
  assert.equal(rest.visit.billing.status, 'paid');
  assert.equal((await collect(id, cashier, { method: 'cash', amount: 1 })).status, 409);
  assert.equal((await currentShift(cashier)).expectedCash, 3000);
});

test('double clicks and simultaneous payments never overcharge', { skip }, async () => {
  const requestId = crypto.randomUUID();
  const once = await makeVisit();
  const before = (await currentShift(cashier)).expectedCash;
  const clicks = await Promise.all(
    Array.from({ length: 6 }, () => collect(once, cashier, { method: 'cash', amount: 700, requestId }))
  );
  assert.deepEqual([...new Set(clicks.map((click) => click.payment?.receiptNo))].length, 1);
  assert.equal((await readVisit(once)).billing.paid, 700);
  assert.equal((await ledger(once)).length, 1);
  assert.equal((await currentShift(cashier)).expectedCash, before + 700);

  const race = await makeVisit();
  const results = await Promise.all(
    Array.from({ length: 8 }, () => collect(race, cashier, { method: 'cash', amount: 2000 }))
  );
  assert.equal(results.filter((result) => result.status === 201).length, 1);
  assert.equal((await readVisit(race)).billing.paid, 2000);
  assert.equal((await currentShift(cashier)).expectedCash, before + 2700);
});

test('discounts respect what was already paid', { skip }, async () => {
  const id = await makeVisit();
  const discount = (amount, reason = 'Student') =>
    call('POST', `/finance/visits/${id}/discount`, { staff: manager, body: { discount: amount, reason } });
  assert.equal((await discount(500, '')).status, 400);
  assert.equal((await discount(2500)).status, 400);
  const applied = await discount(500, '$amount');
  assert.equal(applied.visit.billing.balance, 1500);
  assert.equal(applied.visit.discountReason, '$amount', 'the reason is stored as plain text');
  await collect(id, cashier, { method: 'card_terminal', amount: 1500, reference: 'SLIP-1' });
  assert.equal((await readVisit(id)).billing.status, 'paid');
  assert.equal((await discount(600)).status, 409);

  const free = await makeVisit();
  const waived = await call('POST', `/finance/visits/${free}/discount`, { staff: manager, body: { discount: 2000, reason: 'Charity' } });
  assert.equal(waived.visit.billing.status, 'paid');
});

test('voiding a mistake reopens the bill and the drawer', { skip }, async () => {
  const id = await makeVisit();
  const before = (await currentShift(cashier)).expectedCash;
  const { payment } = await collect(id, cashier, { method: 'cash', amount: 2000 });
  const voided = await call('POST', `/finance/payments/${payment._id}/void`, { staff: manager, body: { reason: 'Wrong patient' } });
  assert.equal(voided.status, 200, voided.message);
  assert.equal((await readVisit(id)).billing.balance, 2000);
  assert.equal((await currentShift(cashier)).expectedCash, before);
  assert.equal((await call('POST', `/finance/payments/${payment._id}/void`, { staff: manager, body: { reason: 'Again' } })).status, 409);
});

test('refunds stay within the money held and the drawer', { skip }, async () => {
  const id = await makeVisit();
  await collect(id, cashier, { method: 'cash', amount: 2000 });
  const refund = (body) => call('POST', `/finance/visits/${id}/refund`, { staff: manager, body: { reason: 'Doctor absent', ...body } });
  assert.equal((await refund({ method: 'cash', amount: 500 })).status, 409, 'manager has no drawer open');
  assert.equal((await readVisit(id)).billing.refunded, 0);

  await call('POST', '/finance/shifts', { staff: manager, body: { openingFloat: 600 } });
  assert.equal((await refund({ method: 'cash', amount: 700 })).status, 409, 'not enough cash in the drawer');
  const part = await refund({ method: 'cash', amount: 500 });
  assert.equal(part.status, 201, part.message);
  assert.match(part.payment.receiptNo, /^RFD-/);
  assert.equal(part.visit.billing.balance, 0, 'a refund does not reopen the bill');
  assert.equal((await refund({ method: 'bank_transfer', amount: 1501, reference: 'TX1' })).status, 409);
  const race = await Promise.all(
    [1, 2, 3].map((n) => refund({ method: 'bank_transfer', amount: 1500, reference: `TX-${n}` }))
  );
  assert.equal(race.filter((result) => result.status === 201).length, 1);
  assert.equal((await readVisit(id)).billing.status, 'refunded');
});

test('visits marked paid before the ledger can still be refunded', { skip }, async () => {
  const id = await makeVisit({ payment: true, cancelled: true });
  const due = await call('GET', '/finance/visits?view=refund', { staff: manager });
  assert.ok(due.visits.some((visit) => visit._id === id));
  const refund = await call('POST', `/finance/visits/${id}/refund`, {
    staff: manager,
    body: { method: 'easypaisa', amount: 2000, reference: 'EP-9', reason: 'Cancelled' },
  });
  assert.equal(refund.status, 201, refund.message);
  assert.equal(refund.visit.billing.status, 'refunded');
});

test('patient transfers are reviewed once and cannot reuse a transaction ID', { skip }, async () => {
  const id = await makeVisit();
  const report = (appointmentId, token, fields = {}, proof) => {
    const form = new FormData();
    const values = { appointmentId, method: 'easypaisa', amount: '2000', reference: 'ep 1234', senderName: 'Ayesha', ...fields };
    for (const [key, value] of Object.entries(values)) form.append(key, value);
    if (proof) form.append('proof', new Blob([proof.bytes], { type: proof.type }), proof.name);
    return call('POST', '/payments/transfer', { token, form });
  };
  assert.equal((await report(id, patient.token)).status, 400, 'method is switched off');
  const saved = await call('PUT', '/finance/settings', {
    staff: admin,
    body: { easypaisa: { enabled: true, accountTitle: 'Clinic', accountNumber: '03001112223' } },
  });
  assert.equal(saved.status, 200, saved.message);
  assert.equal((await call('GET', '/payments/methods', { token: patient.token })).transfers.length, 1);

  assert.equal((await report(id, stranger.token)).status, 404, 'not their visit');
  assert.equal((await report(id, patient.token, { amount: '2001' })).status, 400);
  assert.equal((await report(id, patient.token, {}, { bytes: 'x', type: 'text/html', name: 'x.html' })).status, 400);
  const png = { bytes: Buffer.from('89504e470d0a1a0a', 'hex'), type: 'image/png', name: 'p.png' };
  const sent = await report(id, patient.token, {}, png);
  assert.equal(sent.status, 201, sent.message);
  assert.equal((await readVisit(id)).billing.paid, 0, 'nothing is credited before review');
  assert.equal((await report(id, patient.token, { reference: 'EP999' })).status, 409);
  const other = await makeVisit();
  assert.equal((await report(other, patient.token, { reference: 'EP1234' })).status, 409, 'same transaction');

  const proof = (staff) => fetch(`${API}/finance/payments/${sent.payment._id}/proof`, { headers: { atoken: staff } });
  assert.equal((await proof(cashier)).status, 403);
  assert.equal((await proof(manager)).headers.get('content-type'), 'image/png');

  const approve = () => call('POST', `/finance/payments/${sent.payment._id}/approve`, { staff: manager });
  const approvals = await Promise.all([approve(), approve(), approve()]);
  assert.equal(approvals.filter((result) => result.status === 200).length, 1);
  assert.equal((await readVisit(id)).billing.paid, 2000);

  const second = await report(other, patient.token, { reference: 'EP5555' });
  assert.equal((await call('POST', `/finance/payments/${second.payment._id}/reject`, { staff: manager, body: {} })).status, 400);
  assert.equal((await call('POST', `/finance/payments/${second.payment._id}/reject`, { staff: manager, body: { reason: 'Not found' } })).status, 200);
  assert.equal((await report(other, patient.token, { reference: 'EP5555' })).status, 201, 'can try again');
  const history = await call('GET', '/payments/mine', { token: patient.token });
  assert.ok(!JSON.stringify(history).includes('proofFile'));
});

test('online card payments are credited once, whoever reports them', { skip }, async () => {
  const id = await makeVisit();
  const checkout = (token = patient.token) => call('POST', '/payments/checkout', { token, body: { appointmentId: id } });
  assert.equal((await checkout(stranger.token)).status, 404);
  const first = await checkout();
  assert.equal(first.status, 200, first.message);
  assert.equal((await checkout()).url, first.url, 'an open page is reused');
  const session = sessions.get(first.url.split('/').pop());
  assert.equal(session.amount_total, 200000);

  const confirm = (token = patient.token) => call('POST', '/payments/checkout/confirm', { token, body: { sessionId: session.id } });
  assert.equal((await confirm()).paid, false);
  payInStripe(first.url);
  assert.equal((await confirm(stranger.token)).status, 404);
  assert.equal((await sendWebhook('checkout.session.completed', session, 'whsec_wrong')).status, 400);
  assert.equal((await readVisit(id)).billing.paid, 0);

  await Promise.all([
    sendWebhook('checkout.session.completed', session),
    sendWebhook('checkout.session.completed', session),
    confirm(),
    confirm(),
  ]);
  const visit = await readVisit(id);
  assert.deepEqual([visit.billing.paid, visit.billing.status], [2000, 'paid']);
  assert.equal((await checkout()).status, 409);

  const refund = (body) => call('POST', `/finance/visits/${id}/refund`, { staff: manager, body: { method: 'card_online', reason: 'Cancelled', ...body } });
  stripeRefundMode = 'declined';
  assert.equal((await refund({ amount: 2000 })).status, 502);
  assert.equal((await readVisit(id)).billing.refunded, 0, 'a declined refund is released');
  stripeRefundMode = 'down';
  assert.equal((await refund({ amount: 800 })).status, 502);
  const waiting = (await ledger(id)).find((row) => row.status === 'processing');
  assert.ok(waiting, 'an unknown result stays on the books');
  assert.equal((await refund({ amount: 2000 })).status, 409);
  stripeRefundMode = 'ok';
  const retried = await call('POST', `/finance/payments/${waiting._id}/retry-refund`, { staff: manager });
  assert.equal(retried.status, 200, retried.message);
  assert.deepEqual(stripeRefunds, [{ key: `refund-${waiting._id}`, amount: 80000 }]);
  assert.equal((await readVisit(id)).billing.refunded, 800);
});

test('a card page closes when the bill changes, and late money becomes a refund due', { skip }, async () => {
  const paidAtDesk = await makeVisit();
  const page = await call('POST', '/payments/checkout', { token: patient.token, body: { appointmentId: paidAtDesk } });
  await collect(paidAtDesk, cashier, { method: 'cash', amount: 2000 });
  assert.equal(sessions.get(page.url.split('/').pop()).status, 'expired');

  const late = await makeVisit();
  const latePage = await call('POST', '/payments/checkout', { token: patient.token, body: { appointmentId: late } });
  const session = payInStripe(latePage.url);
  const cancelled = await call('POST', '/user/cancel-appointment', { token: patient.token, body: { appointmentId: late } });
  assert.equal(cancelled.status, 200, cancelled.message);
  await sendWebhook('checkout.session.completed', session);
  assert.equal((await readVisit(late)).billing.status, 'refund_due');
});

test('closing the drawer records the difference and stops further cash', { skip }, async () => {
  const shift = await currentShift(cashier);
  const moved = await call('POST', '/finance/shifts/current/movements', { staff: cashier, body: { type: 'out', amount: 200, reason: 'Stationery' } });
  assert.equal(moved.shift.expectedCash, shift.expectedCash - 200);
  assert.equal((await call('POST', '/finance/shifts/current/movements', { staff: cashier, body: { type: 'out', amount: 9999999, reason: 'Too much' } })).status, 409);
  const closed = await call('POST', `/finance/shifts/${shift._id}/close`, { staff: cashier, body: { countedCash: shift.expectedCash - 250, note: '$x' } });
  assert.equal(closed.status, 200, closed.message);
  assert.equal(closed.shift.variance, -50);
  assert.equal(closed.shift.closingNote, '$x');
  assert.ok(closed.shift.closedAt);
  assert.equal((await collect(await makeVisit(), cashier, { method: 'cash', amount: 10 })).status, 409);
});

test('the report matches the ledger', { skip }, async () => {
  const { report } = await call('GET', '/finance/report', { staff: manager });
  const { payments } = await call('GET', '/finance/payments?status=confirmed&limit=1000', { staff: manager });
  const total = (kind) => payments.filter((row) => row.kind === kind).reduce((sum, row) => sum + row.amount, 0);
  assert.equal(report.collected, total('payment'));
  assert.equal(report.refunded, total('refund'));
  assert.equal(report.byDay.reduce((sum, day) => sum + day.collected, 0), report.collected);
  assert.equal(report.byMethod.reduce((sum, row) => sum + row.collected, 0), report.collected);
  assert.equal(report.byDay.length, 30);
  assert.equal((await call('GET', '/finance/report?from=2026-13-01', { staff: manager })).status, 400);

  const own = await call('GET', '/finance/payments?limit=1000', { staff: cashier });
  assert.ok(own.payments.length > 0 && own.payments.every((row) => row.handledByName === 'Test cashier'));
  const audit = await call('GET', '/finance/audit', { staff: admin });
  assert.ok(audit.entries.some((entry) => entry.action === 'drawer.closed'));
});

test('deactivating a staff account ends its session at once', { skip }, async () => {
  const { staff } = await call('GET', '/finance/staff', { staff: admin });
  assert.ok(!JSON.stringify(staff).includes('password'));
  const person = staff.find((member) => member.role === 'cashier');
  await call('PATCH', `/finance/staff/${person._id}`, { staff: admin, body: { active: false } });
  assert.equal((await call('GET', '/finance/visits', { staff: cashier })).status, 401);
  assert.equal((await call('POST', '/admin/login', { body: { email: 'cashier@example.com', password: 'Cl1nicDesk77' } })).status, 401);
});
