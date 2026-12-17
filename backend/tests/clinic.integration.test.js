// End-to-end tests for booking, the front desk, leave and medical records.
// Run with the payment tests: see payments.integration.test.js for how.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';

const baseUri = process.env.TEST_MONGODB_URI;
const skip = baseUri ? false : 'TEST_MONGODB_URI is not set';
const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 5800 + Math.floor(Math.random() * 900);
const API = `http://127.0.0.1:${PORT}/api`;
const PDF = new Blob([Buffer.from('%PDF-1.4\n%test file\n')], { type: 'application/pdf' });

let server;
let connection;
let db;
const tokens = {};
let docId;
let otherDocId;
let patient;
let stranger;

const call = async (method, url, { headers = {}, body, form, raw } = {}) => {
  const response = await fetch(`${API}${url}`, {
    method,
    headers: { ...headers, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: form || (body ? JSON.stringify(body) : undefined),
  });
  if (raw) return response;
  return { status: response.status, ...(await response.json().catch(() => ({}))) };
};
const asStaff = (name) => ({ headers: { atoken: tokens[name] } });
const asDoctor = (name = 'doctor') => ({ headers: { dtoken: tokens[name] } });
const asPatient = (person = patient) => ({ headers: { Authorization: `Bearer ${person.token}` } });

const dateIn = (days) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
let hour = 6;
const nextTime = () => `${String((hour += 1)).padStart(2, '0')}:00`;

const seedDoctor = async (name, email) => {
  const bcrypt = (await import('bcrypt')).default;
  const { insertedId } = await db.collection('doctors').insertOne({
    name, email, password: await bcrypt.hash('Doct0rPass1', 10), image: '/uploads/none.png', speciality: 'Dermatologist', degree: 'MBBS',
    experience: '5 Years', about: 'About', fees: 2000, address: { line1: 'a' }, available: true, slots_booked: {}, tokenVersion: 0,
    schedule: { workingDays: [0, 1, 2, 3, 4, 5, 6], startHour: 6, endHour: 23, slotDurationMinutes: 60 },
  });
  return String(insertedId);
};
/** A visit today that already exists, whatever time the tests run at. */
const seedVisit = async (fields = {}) => {
  const { insertedId } = await db.collection('appointments').insertOne({
    bookingRef: `PRS-SEED-${Math.random()}`, userId: patient.id, docId, slotDate: dateIn(0), slotTime: '00:00', userData: { name: 'Ayesha', phone: '03001234567' },
    docData: { name: 'Dr. One' }, amount: 2000, date: Date.now(), cancelled: false, payment: false, isCompleted: false, ...fields,
  });
  return String(insertedId);
};
const register = async (name, email) => {
  const { token } = await call('POST', '/user/register', { body: { name, email, password: 'Str0ngPass99' } });
  return { token, id: JSON.parse(Buffer.from(token.split('.')[1], 'base64url')).id };
};
const book = (fields, person = patient) => call('POST', '/user/book-appointment', { ...asPatient(person), body: { docId, ...fields } });

before(async () => {
  if (skip) return;
  const uri = new URL(baseUri);
  uri.pathname = `/prescripto_clinic_test_${Date.now()}`;
  server = spawn(process.execPath, ['server.js'], {
    cwd: backendDir,
    env: {
      ...process.env, PORT: String(PORT), MONGODB_URI: uri.href, JWT_SECRET: 'integration-test-secret-integration-test', ADMIN_EMAIL: 'owner@example.com',
      ADMIN_PASSWORD: 'owner-password', CORS_ORIGINS: '', REMINDERS_ENABLED: 'false', EMAIL_USER: '', EMAIL_PASS: '', WHATSAPP_PHONE_NUMBER_ID: '',
      WHATSAPP_ACCESS_TOKEN: '', TWILIO_ACCOUNT_SID: '', STRIPE_SECRET_KEY: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  server.stderr.on('data', (chunk) => (log += chunk));
  if (process.env.SHOW_SERVER_LOG) server.stderr.pipe(process.stderr);
  await new Promise((resolve, reject) => {
    server.stdout.on('data', (chunk) => String(chunk).includes('Server started') && resolve());
    server.on('exit', () => reject(new Error(`Server did not start: ${log}`)));
    setTimeout(() => reject(new Error(`Server start timed out: ${log}`)), 30000).unref();
  });
  connection = await mongoose.createConnection(uri.href).asPromise();
  db = connection.db;
  docId = await seedDoctor('Dr. One', 'one@example.com');
  otherDocId = await seedDoctor('Dr. Two', 'two@example.com');
  tokens.admin = (await call('POST', '/admin/login', { body: { email: 'owner@example.com', password: 'owner-password' } })).token;
  tokens.doctor = (await call('POST', '/doctor/login', { body: { email: 'one@example.com', password: 'Doct0rPass1' } })).token;
  tokens.otherDoctor = (await call('POST', '/doctor/login', { body: { email: 'two@example.com', password: 'Doct0rPass1' } })).token;
  for (const role of ['cashier', 'receptionist']) {
    const account = { name: `Test ${role}`, email: `${role}@example.com`, role, password: 'Cl1nicDesk77' };
    assert.equal((await call('POST', '/finance/staff', { ...asStaff('admin'), body: account })).status, 201);
    tokens[role] = (await call('POST', '/admin/login', { body: account })).token;
  }
  patient = await register('Ayesha Khan', 'ayesha@example.com');
  stranger = await register('Omar Ali', 'omar@example.com');
});

after(async () => {
  if (skip) return;
  const files = await db?.collection('medicalrecords').find().toArray();
  for (const { file } of files || []) fs.rmSync(path.join(backendDir, 'private', 'medical-records', file), { force: true });
  await db?.dropDatabase();
  await connection?.close();
  server?.kill();
});

test('only reception roles reach the front desk', { skip }, async () => {
  assert.equal((await call('GET', '/frontdesk/queue')).status, 401);
  assert.equal((await call('GET', '/frontdesk/queue', asStaff('cashier'))).status, 403);
  assert.equal((await call('GET', '/frontdesk/queue', asStaff('receptionist'))).status, 200);
  assert.equal((await call('GET', '/admin/patients', asStaff('receptionist'))).status, 401);
  assert.equal((await call('GET', '/finance/report', asStaff('receptionist'))).status, 403);
  assert.equal((await call('GET', '/finance/visits', asStaff('receptionist'))).status, 200);
});

test('twenty people racing for one slot produce exactly one visit', { skip }, async () => {
  const slot = { docId, slotDate: dateIn(2), slotTime: nextTime() };
  const desk = Array.from({ length: 19 }, (_, i) =>
    call('POST', '/frontdesk/bookings', { ...asStaff('receptionist'), body: { ...slot, name: `Walk In ${i}`, phone: `0300555${1000 + i}` } })
  );
  const results = await Promise.all([...desk, book(slot)]);
  assert.equal(results.filter((r) => r.status === 201).length, 1, JSON.stringify(results.map((r) => r.status)));
  assert.equal(results.filter((r) => r.status === 409).length, 19);
  assert.equal(await db.collection('appointments').countDocuments({ docId, slotDate: slot.slotDate, slotTime: slot.slotTime }), 1);
});

test('the desk books guests and registered patients', { skip }, async () => {
  const guest = { name: 'Bilal  Ahmed', phone: '0301 222 3344' };
  const post = (body) => call('POST', '/frontdesk/bookings', { ...asStaff('receptionist'), body: { docId, slotDate: dateIn(3), slotTime: nextTime(), ...body } });
  const first = await post(guest);
  const again = await post({ name: 'bilal ahmed', phone: '+92 301 2223344' });
  assert.equal(first.status, 201, first.message);
  assert.ok(!('reason' in first.visit));
  const rows = await db.collection('appointments').find({ _id: { $in: [first, again].map((r) => new mongoose.Types.ObjectId(r.visit._id)) } }).toArray();
  assert.equal(rows[0].userId, rows[1].userId, 'the same guest keeps one history');
  assert.match(rows[0].userId, /^guest-/);
  assert.equal(rows[0].source, 'walk_in');

  assert.equal((await post({ name: 'X', phone: '03001112233' })).status, 400);
  assert.equal((await post({ name: 'No Phone', phone: 'abc' })).status, 400);
  assert.equal((await post({ name: 'Bad Slot', phone: '03001112233', slotTime: '10:17' })).status, 400);
  assert.equal((await post({ patientId: '507f1f77bcf86cd799439011' })).status, 404);

  const { patients } = await call('GET', '/frontdesk/patients?q=ayesha', asStaff('receptionist'));
  assert.deepEqual(Object.keys(patients[0]).sort(), ['_id', 'email', 'name', 'phone']);
  assert.equal((await post({ patientId: patients[0]._id, source: 'phone' })).status, 201);
  const mine = await call('GET', '/user/my-appointments', asPatient());
  assert.ok(mine.appointments.some((visit) => visit.source === 'phone'), 'the patient sees the visit in their app');
});

test('the waiting line: tokens, calling in, position and finishing', { skip }, async () => {
  const ids = [await seedVisit(), await seedVisit({ userId: stranger.id, slotTime: '00:30' })];
  const checkIn = (id) => call('POST', `/frontdesk/visits/${id}/check-in`, asStaff('receptionist'));
  const doubleClick = await Promise.all([checkIn(ids[0]), checkIn(ids[0]), checkIn(ids[0])]);
  assert.deepEqual(doubleClick.map((r) => r.status).sort(), [200, 409, 409]);
  assert.equal(doubleClick.find((r) => r.status === 200).visit.tokenNo, 1);
  assert.equal((await checkIn(ids[1])).visit.tokenNo, 2);

  const position = (id, person) => call('GET', `/user/appointments/${id}/queue`, asPatient(person));
  assert.deepEqual((await position(ids[1], stranger)).queue, { status: 'waiting', tokenNo: 2, ahead: 1 });
  assert.equal((await position(ids[1], patient)).status, 404);

  assert.equal((await call('POST', `/doctor/appointments/${ids[0]}/call`, asDoctor('otherDoctor'))).status, 404);
  assert.equal((await call('POST', `/doctor/appointments/${ids[0]}/call`, asDoctor())).status, 200);
  assert.equal((await call('POST', `/frontdesk/visits/${ids[0]}/call`, asStaff('receptionist'))).status, 409);
  assert.equal((await position(ids[1], stranger)).queue.ahead, 0);

  assert.equal((await call('PATCH', `/doctor/appointments/${ids[0]}/complete`, { ...asDoctor(), body: { diagnosis: 'Eczema', medicines: ['Cream'] } })).status, 200);
  assert.equal((await position(ids[0])).queue.status, 'done');
  assert.equal((await checkIn(ids[0])).status, 409);
  const future = await seedVisit({ slotDate: dateIn(1) });
  assert.match((await checkIn(future)).message, /booked for today/);
  assert.equal((await call('GET', '/doctor/queue', asDoctor())).appointments.length, 2);
});

test('missed visits close without a refund being chased', { skip }, async () => {
  const miss = (id) => call('POST', `/frontdesk/visits/${id}/no-show`, asStaff('receptionist'));
  const paid = await seedVisit({ slotDate: dateIn(-1), payment: true, amountPaid: 2000 });
  const result = await miss(paid);
  assert.equal(result.status, 200, result.message);
  assert.equal(result.visit.billing.status, 'paid');
  const { visits } = await call('GET', '/finance/visits?view=refund', asStaff('admin'));
  assert.ok(!visits.some((visit) => visit._id === paid));
  assert.equal((await miss(paid)).status, 409);
  assert.equal((await miss(await seedVisit({ slotDate: dateIn(1) }))).status, 409, 'not before it starts');
  const arrived = await seedVisit();
  await call('POST', `/frontdesk/visits/${arrived}/check-in`, asStaff('receptionist'));
  assert.equal((await miss(arrived)).status, 409, 'not once they are here');
  const list = await call('GET', '/admin/appointments?status=Missed', asStaff('admin'));
  assert.equal(list.total, 1);
});

test('a visit is never both cancelled and completed', { skip }, async () => {
  for (let round = 0; round < 8; round += 1) {
    const id = await seedVisit({ slotDate: dateIn(1), slotTime: nextTimeFor(round) });
    await Promise.all([
      call('PATCH', `/admin/appointments/${id}/cancel`, asStaff('admin')),
      call('PATCH', `/admin/appointments/${id}/complete`, asStaff('admin')),
      call('PATCH', `/doctor/appointments/${id}/complete`, { ...asDoctor(), body: {} }),
    ]);
    const row = await db.collection('appointments').findOne({ _id: new mongoose.Types.ObjectId(id) });
    assert.notEqual(row.cancelled, row.isCompleted);
  }
});
const nextTimeFor = (n) => `${String(8 + n).padStart(2, '0')}:00`;

test('leave blocks booking everywhere and survives a profile save', { skip }, async () => {
  const day = dateIn(4);
  const slotTime = nextTime();
  const booked = await book({ slotDate: day, slotTime });
  assert.equal(booked.status, 201, booked.message);
  const saved = await call('PUT', `/admin/doctors/${docId}/time-off`, { ...asStaff('admin'), body: { timeOff: [{ from: day, to: dateIn(5) }] } });
  assert.equal(saved.visitsDuringLeave, 1);

  assert.match((await book({ slotDate: day, slotTime: nextTime() })).message, /on leave/);
  assert.equal((await call('POST', `/doctor/${docId}/hold-slot`, { ...asPatient(), body: { slotDate: day, slotTime: '20:00' } })).status, 400);
  assert.deepEqual((await call('GET', `/frontdesk/doctors/${docId}/slots?date=${day}`, asStaff('receptionist'))).slots, []);
  const moving = await book({ slotDate: dateIn(6), slotTime: '09:00' });
  assert.equal((await call('POST', '/user/reschedule-appointment', { ...asPatient(), body: { appointmentId: moving.appointment._id, slotDate: day, slotTime: '21:00' } })).status, 400);

  const schedule = { workingDays: [0, 1, 2, 3, 4, 5, 6], startHour: 6, endHour: 23, slotDurationMinutes: 60 };
  await call('PATCH', '/doctor/profile', { ...asDoctor(), body: { schedule } });
  assert.equal((await call('GET', `/doctor/get-slots/${docId}`)).schedule.timeOff.length, 1);
  await call('PATCH', '/doctor/profile', { ...asDoctor(), body: { schedule: { ...schedule, timeOff: [] } } });
  assert.equal((await book({ slotDate: day, slotTime: nextTime() })).status, 201);
});

test('medical records: private, checked, and shared only through a visit', { skip }, async () => {
  const upload = (blob, name, fields = {}) => {
    const form = new FormData();
    Object.entries({ title: 'Blood test', category: 'lab_report', recordDate: dateIn(-2), ...fields }).forEach(([key, value]) => form.append(key, value));
    form.append('file', blob, name);
    return call('POST', '/user/records', { ...asPatient(), form });
  };
  const saved = await upload(PDF, 'report.pdf');
  assert.equal(saved.status, 201, saved.message);
  assert.ok(!('file' in saved.record));
  assert.equal((await upload(new Blob(['<script>'], { type: 'image/png' }), 'x.png')).status, 400, 'a fake image is refused');
  assert.equal((await upload(new Blob(['x'], { type: 'text/html' }), 'x.html')).status, 400);
  assert.equal((await upload(PDF, 'r.pdf', { recordDate: '2026-02-31' })).status, 400);
  assert.equal((await upload(PDF, 'r.pdf', { recordDate: dateIn(3) })).status, 400);
  assert.equal((await upload(new Blob([Buffer.alloc(11 * 1024 * 1024)], { type: 'application/pdf' }), 'big.pdf')).status, 400);
  const folder = path.join(backendDir, 'private', 'medical-records');
  const onDisk = (await db.collection('medicalrecords').find().toArray()).map((row) => row.file);
  assert.equal(onDisk.length, 1);
  assert.ok(fs.existsSync(path.join(folder, onDisk[0])));

  const id = saved.record._id;
  const mine = await call('GET', `/user/records/${id}/file`, { ...asPatient(), raw: true });
  assert.equal(mine.headers.get('content-type'), 'application/pdf');
  assert.match(await mine.text(), /^%PDF/);
  assert.equal((await call('GET', `/user/records/${id}/file`, asPatient(stranger))).status, 404);

  const visit = await seedVisit({ docId: otherDocId });
  const file = await call('GET', `/doctor/appointments/${visit}/patient`, asDoctor('otherDoctor'));
  assert.equal(file.status, 200, file.message);
  assert.equal(file.records.length, 1);
  assert.ok(file.history.some((row) => row.prescription.diagnosis === 'Eczema'));
  assert.equal((await call('GET', `/doctor/appointments/${visit}/records/${id}/file`, { ...asDoctor('otherDoctor'), raw: true })).status, 200);
  assert.equal((await call('GET', `/doctor/appointments/${visit}/patient`, asDoctor())).status, 404, "another doctor's visit");
  await call('PATCH', `/doctor/appointments/${visit}/cancel`, asDoctor('otherDoctor'));
  assert.equal((await call('GET', `/doctor/appointments/${visit}/patient`, asDoctor('otherDoctor'))).status, 404, 'a cancelled visit gives no access');

  assert.equal((await call('DELETE', `/user/records/${id}`, asPatient(stranger))).status, 404);
  assert.equal((await call('DELETE', `/user/records/${id}`, asPatient())).status, 200);
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.ok(!fs.existsSync(path.join(folder, onDisk[0])));
});

test('lists are paged and searched on the server', { skip }, async () => {
  const first = await call('GET', '/admin/appointments?limit=3&page=1', asStaff('admin'));
  const second = await call('GET', '/admin/appointments?limit=3&page=2', asStaff('admin'));
  assert.equal(first.appointments.length, 3);
  assert.ok(first.total > 6 && first.pages === Math.ceil(first.total / 3));
  const ids = new Set([...first.appointments, ...second.appointments].map((row) => row._id));
  assert.equal(ids.size, 6, 'pages do not overlap');
  assert.equal((await call('GET', '/admin/appointments?q=Bilal', asStaff('admin'))).total, 2);
  assert.equal((await call('GET', '/admin/appointments?q=(', asStaff('admin'))).status, 200);
  assert.equal((await call('GET', '/admin/patients?q=omar', asStaff('admin'))).patients.length, 1);
  const own = await call('GET', '/doctor/appointments?limit=500', asDoctor('otherDoctor'));
  assert.ok(own.appointments.every((row) => row.docId === otherDocId));
});

test('odd input gets a clear answer instead of a server error', { skip }, async () => {
  const bodies = [{ email: {}, password: [] }, { email: 5, password: 5 }, {}];
  for (const body of bodies) {
    for (const url of ['/user/login', '/user/register', '/doctor/login', '/admin/login']) {
      const { status } = await call('POST', url, { body });
      assert.ok(status >= 400 && status < 500, `${url} ${JSON.stringify(body)} gave ${status}`);
    }
  }
  assert.equal((await book({ slotDate: ['x'], slotTime: {} })).status, 400);
  assert.equal((await call('POST', '/user/vitals', { ...asPatient(), body: { heartRate: 'abc', weightKg: 60 } })).status, 400);
  assert.match((await call('POST', '/user/vitals', { ...asPatient(), body: { heartRate: 900 } })).message, /outside the possible range/);
  assert.equal((await call('DELETE', '/admin/delete-doctor/nope', asStaff('admin'))).status, 400);
});
