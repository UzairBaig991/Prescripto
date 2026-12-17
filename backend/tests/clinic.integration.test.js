// End-to-end tests for booking, the front desk, leave and medical records.
// Run with the payment tests: see payments.integration.test.js for how.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { codeAt, stepNow } from '../utils/twoFactor.js';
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
      ADMIN_PASSWORD: 'owner-password', CORS_ORIGINS: '', TRUST_PROXY_HOPS: '1', REMINDERS_ENABLED: 'false', EMAIL_USER: '', EMAIL_PASS: '', WHATSAPP_PHONE_NUMBER_ID: '',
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
  for (const role of ['cashier', 'receptionist', 'nurse', 'pharmacist', 'lab', 'manager']) {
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
  assert.deepEqual(Object.keys(patients[0]).sort(), ['_id', 'email', 'family', 'name', 'phone']);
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

const addService = (kind, name, price) => call('POST', '/finance/services', { ...asStaff('manager'), body: { kind, name, price } });

test('family members have their own visits, details and file', { skip }, async () => {
  const add = (body, person) => call('POST', '/user/family', { ...asPatient(person), body });
  const child = await add({ name: 'Zara Khan', relation: 'child', dob: '2019-04-01', allergies: 'Peanuts', bloodGroup: 'O+' });
  assert.equal(child.status, 201, child.message);
  const memberId = child.member._id;
  assert.equal((await add({ name: 'X' })).status, 400);
  assert.equal((await add({ name: 'Future Child', dob: dateIn(9) })).status, 400);

  const slot = { slotDate: dateIn(6), slotTime: '13:00' };
  const own = await book(slot);
  assert.equal(own.status, 201, own.message);
  // Parent and child at the same time with different doctors is possible; the child twice is not.
  const visit = await book({ ...slot, docId: otherDocId, memberId });
  assert.equal(visit.status, 201, visit.message);
  assert.deepEqual([visit.appointment.userData.name, visit.appointment.userData.allergies, visit.appointment.userData.phone], ['Zara Khan', 'Peanuts', '']);
  assert.equal((await book({ slotDate: dateIn(6), slotTime: '14:00', memberId }, stranger)).status, 404, "someone else's child");
  assert.equal((await call('DELETE', `/user/family/${memberId}`, asPatient())).status, 409, 'an upcoming visit keeps them');

  const file = await call('GET', `/doctor/appointments/${visit.appointment._id}/patient`, asDoctor('otherDoctor'));
  assert.equal(file.status, 200, file.message);
  assert.deepEqual([file.patient.name, file.patient.allergies, file.patient.isMember], ['Zara Khan', 'Peanuts', true]);
  assert.equal(file.history.length, 0, "the parent's visits are not the child's");
  assert.ok((await call('GET', `/doctor/appointments/${own.appointment._id}/patient`, asDoctor())).history.length > 0);

  const { patients } = await call('GET', '/frontdesk/patients?q=ayesha', asStaff('receptionist'));
  assert.deepEqual(patients[0].family.map((member) => member.name), ['Zara Khan']);
  const desk = await call('POST', '/frontdesk/bookings', { ...asStaff('receptionist'), body: { docId, slotDate: dateIn(6), slotTime: '15:00', patientId: patient.id, memberId } });
  assert.equal(desk.visit?.patientName, 'Zara Khan', desk.message);

  await Promise.all([visit.appointment._id, desk.visit._id].map((id) => call('POST', '/user/cancel-appointment', { ...asPatient(), body: { appointmentId: id } })));
  assert.equal((await call('DELETE', `/user/family/${memberId}`, asPatient())).status, 200);
  assert.equal((await call('GET', '/user/family', asPatient())).family.length, 0);
});

test('extras join the bill once, reopen a paid visit, and cannot undo a payment', { skip }, async () => {
  assert.equal((await call('POST', '/finance/services', { ...asStaff('cashier'), body: { kind: 'service', name: 'Free money', price: 1 } })).status, 403);
  const service = (await addService('service', 'Dressing', 500)).service;
  assert.equal((await addService('service', 'dressing', 900)).status, 409, 'names are unique whatever the case');
  const id = await seedVisit({ payment: true });
  const add = (requestId) => call('POST', `/finance/visits/${id}/charges`, { ...asStaff('cashier'), body: { serviceId: service._id, requestId } });
  const twice = await Promise.all([add('request-one'), add('request-one'), add('request-one')]);
  assert.ok(twice.every((r) => r.status === 201), JSON.stringify(twice));
  let { visit } = await call('GET', `/finance/visits/${id}`, asStaff('cashier'));
  assert.equal(visit.charges.length, 1);
  assert.deepEqual([visit.billing.fee, visit.billing.consultation, visit.billing.paid, visit.billing.balance, visit.billing.status], [2500, 2000, 2000, 500, 'partial']);

  const pay = await call('POST', `/finance/visits/${id}/collect`, { ...asStaff('cashier'), body: { method: 'card_terminal', amount: 200, reference: 'SLIP1' } });
  assert.equal(pay.status, 201, pay.message);
  const remove = () => call('DELETE', `/finance/visits/${id}/charges/${visit.charges[0]._id}`, asStaff('cashier'));
  assert.equal((await remove()).status, 409, 'part of it is paid');
  await add('request-two');
  ({ visit } = await call('GET', `/finance/visits/${id}`, asStaff('cashier')));
  assert.equal(visit.billing.balance, 800);
  const removed = await remove();
  assert.equal(removed.status, 200, removed.message);
  assert.deepEqual([removed.visit.billing.fee, removed.visit.billing.balance], [2500, 300]);

  const cancelled = await seedVisit({ cancelled: true });
  assert.equal((await call('POST', `/finance/visits/${cancelled}/charges`, { ...asStaff('cashier'), body: { serviceId: service._id } })).status, 409);
});

test('lab tests: ordered, billed on collection, then shared with the right people only', { skip }, async () => {
  const cbc = (await addService('lab', 'Complete blood count', 900)).service;
  const free = (await addService('lab', 'Blood pressure check', 0)).service;
  const id = await seedVisit();
  const order = (testIds, who = 'doctor') => call('POST', `/doctor/appointments/${id}/lab-orders`, { ...asDoctor(who), body: { testIds, note: 'Fasting' } });
  assert.equal((await order([cbc._id], 'otherDoctor')).status, 404);
  assert.equal((await order([])).status, 400);
  const race = await Promise.all([order([cbc._id, free._id]), order([cbc._id, free._id])]);
  assert.equal(race.flatMap((r) => r.orders || []).length, 2, 'a double click orders each test once');

  assert.equal((await call('GET', '/lab/orders', asStaff('receptionist'))).status, 403);
  assert.equal((await call('GET', '/finance/visits', asStaff('lab'))).status, 403);
  const { orders } = await call('GET', '/lab/orders', asStaff('lab'));
  const test_ = orders.find((row) => row.testName === 'Complete blood count');
  const send = (blob, fields = {}) => {
    const form = new FormData();
    Object.entries(fields).forEach(([key, value]) => form.append(key, value));
    if (blob) form.append('file', blob, 'r.pdf');
    return call('POST', `/lab/orders/${test_._id}/result`, { ...asStaff('lab'), form });
  };
  assert.equal((await send(PDF)).status, 409, 'no result before a sample');
  const taken = await Promise.all([1, 2, 3].map(() => call('POST', `/lab/orders/${test_._id}/collect`, asStaff('lab'))));
  assert.deepEqual(taken.map((r) => r.status).sort(), [200, 409, 409]);
  const { visit } = await call('GET', `/finance/visits/${id}`, asStaff('cashier'));
  assert.deepEqual([visit.billing.fee, visit.charges.length], [2900, 1]);
  assert.equal((await call('POST', `/doctor/lab-orders/${test_._id}/cancel`, asDoctor())).status, 409);

  assert.equal((await send(null)).status, 400);
  const first = await send(PDF, { resultText: 'Hb 9.1', abnormal: 'true' });
  assert.equal(first.status, 200, first.message);
  const second = await send(PDF, { resultText: 'Hb 9.4', abnormal: 'true' });
  assert.notEqual(second.order.recordId, first.order.recordId);
  assert.equal(await db.collection('medicalrecords').countDocuments({ fromClinic: true }), 1, 'the replaced file is gone');

  const review = (readyAt) => call('POST', `/doctor/lab-orders/${test_._id}/review`, { ...asDoctor(), body: { readyAt } });
  assert.equal((await review(first.order.readyAt)).status, 409, 'the corrected result has not been seen');
  assert.equal((await call('GET', '/doctor/lab-orders', asDoctor())).toReview, 1);
  assert.equal((await review(second.order.readyAt)).status, 200);
  assert.equal((await call('GET', '/doctor/lab-orders', asDoctor())).toReview, 0);
  assert.equal((await call('GET', `/doctor/lab-orders/${test_._id}/file`, { ...asDoctor(), raw: true })).status, 200);
  assert.equal((await call('GET', `/doctor/lab-orders/${test_._id}/file`, { ...asDoctor('otherDoctor'), raw: true })).status, 404);

  const { orders: mine } = await call('GET', '/user/lab-orders', asPatient());
  assert.ok(mine.some((row) => row.resultText === 'Hb 9.4'));
  assert.equal((await call('GET', '/user/lab-orders', asPatient(stranger))).orders.length, 0);
  assert.equal((await call('GET', `/user/records/${second.order.recordId}/file`, { ...asPatient(), raw: true })).status, 200);
  assert.equal((await call('DELETE', `/user/records/${second.order.recordId}`, asPatient())).status, 403, 'clinic results stay');

  // A cancelled visit can't be billed, so its sample isn't taken either.
  const second_ = orders.find((row) => row.testName === 'Blood pressure check');
  await db.collection('laborders').updateOne({ _id: new mongoose.Types.ObjectId(second_._id) }, { $set: { price: 100 } });
  await call('PATCH', `/admin/appointments/${id}/cancel`, asStaff('admin'));
  assert.equal((await call('POST', `/lab/orders/${second_._id}/collect`, asStaff('lab'))).status, 409);
  assert.equal((await call('POST', `/lab/orders/${second_._id}/cancel`, asStaff('lab'))).status, 200);
});

test('two-step sign-in', { skip }, async () => {
  const account = { email: 'cashier@example.com', password: 'Cl1nicDesk77' };
  // Its own address, so the sign-ins other tests made don't count towards the limit.
  const login = (code) => call('POST', '/admin/login', { headers: { 'X-Forwarded-For': '198.51.100.7' }, body: { ...account, code } });
  const security = (path, body) => call('POST', `/security/two-factor/${path}`, { ...asStaff('cashier'), body });
  assert.equal((await security('setup', { password: 'wrong' })).status, 400);
  const { key, uri } = await security('setup', { password: account.password });
  assert.match(uri, /^otpauth:\/\/totp\/Prescripto:cashier%40example\.com\?secret=/);
  const bits = [...key].map((char) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(char).toString(2).padStart(5, '0')).join('');
  const secret = Buffer.from(bits.match(/.{8}/g).map((byte) => parseInt(byte, 2)));
  const codeIn = (steps) => codeAt(secret, stepNow() + steps);
  assert.equal((await login()).status, 200, 'not needed until it is confirmed');

  const enabled = await security('enable', { code: codeIn(-1) });
  assert.equal(enabled.recoveryCodes?.length, 8, enabled.message);
  const asked = await login();
  assert.deepEqual([asked.status, asked.needsCode, asked.token], [401, true, undefined]);
  assert.equal((await call('POST', '/admin/login', { body: { ...account, password: 'wrong', code: codeIn(0) } })).needsCode, undefined);
  const code = codeIn(0);
  const replay = await Promise.all([login(code), login(code)]);
  assert.deepEqual(replay.map((r) => r.status).sort(), [200, 400], 'one code, one sign-in');
  const recovery = enabled.recoveryCodes[0].toLowerCase();
  assert.equal((await login(recovery)).status, 200);
  assert.equal((await login(recovery)).status, 400);
  assert.ok(!JSON.stringify(await db.collection('twofactors').find().toArray()).includes(key), 'the key is not stored in the clear');

  for (let i = 0; i < 4; i += 1) await login('000000');
  assert.match((await login(enabled.recoveryCodes[1])).message, /wrong codes/, 'locked after five wrong codes');
  const staff = await db.collection('staffs').findOne({ email: account.email });
  assert.equal((await call('POST', `/security/two-factor/reset/staff/${staff._id}`, asStaff('manager'))).status, 403);
  assert.equal((await call('POST', `/security/two-factor/reset/staff/${staff._id}`, asStaff('admin'))).status, 200);
  assert.equal(await db.collection('twofactors').countDocuments(), 0);
});

test('clinic performance and the patient data download', { skip }, async () => {
  const range = `from=${dateIn(-1)}&to=${dateIn(6)}`;
  assert.equal((await call('GET', `/finance/performance?${range}`, asStaff('cashier'))).status, 403);
  const { report } = await call('GET', `/finance/performance?${range}`, asStaff('manager'));
  assert.equal(report.missed, 1);
  assert.ok(report.completed > 0 && report.averageWait === 0 && report.averageConsult === 0);
  assert.ok(report.patients.new > 0 && report.byDoctor.length === 2);

  const raw = await call('GET', '/user/export', { ...asPatient(), raw: true });
  assert.match(raw.headers.get('content-disposition'), /attachment/);
  const text = await raw.text();
  const data = JSON.parse(text);
  assert.equal(data.profile.email, 'ayesha@example.com');
  assert.ok(data.visits.length > 3 && data.labResults.length === 1);
  assert.doesNotMatch(text, /password|tokenVersion|\$2b\$|omar@example/i);
});

test('pharmacy: stock, allergy check, billing, races and undo', { skip }, async () => {
  const as = asStaff('pharmacist');
  assert.equal((await call('GET', '/pharmacy/medicines', asStaff('manager'))).status, 403);
  assert.equal((await call('GET', '/finance/visits', as)).status, 403);
  assert.equal((await call('GET', '/frontdesk/queue', as)).status, 403);
  const add = (name, price) => call('POST', '/pharmacy/medicines', { ...as, body: { name, price, unit: 'capsule', reorderLevel: 5 } });
  const { medicine: amoxil } = await add('Amoxicillin 500mg', 12.5);
  const { medicine: cetirizine } = await add('Cetirizine 10mg', 5);
  assert.equal((await add('amoxicillin 500MG', 1)).status, 409, 'same name in another case');
  const receive = (medicine, body) => call('POST', `/pharmacy/medicines/${medicine._id}/batches`, { ...as, body });
  assert.equal((await receive(amoxil, { quantity: 5, expiry: dateIn(-1) })).status, 400);
  assert.equal((await receive(amoxil, { quantity: 1.5, expiry: dateIn(90) })).status, 400);
  await receive(amoxil, { quantity: 10, expiry: dateIn(90), batchNo: 'b2' });
  await receive(amoxil, { quantity: 4, expiry: dateIn(20), batchNo: 'a1' });
  const stocked = (await receive(cetirizine, { quantity: 10, expiry: dateIn(90) })).medicine;
  assert.deepEqual([stocked.stock, stocked.low], [10, false]);

  // The doctor is warned first, then may decide to go ahead.
  await db.collection('users').updateOne({ email: 'ayesha@example.com' }, { $set: { allergies: 'Penicillin' } });
  const id = await seedVisit();
  const prescribe = (body) => call('PATCH', `/doctor/appointments/${id}/complete`, { ...asDoctor(), body: { medicines: ['Amoxicillin 500mg, 3 times a day'], diagnosis: 'Private detail', ...body } });
  const warned = await prescribe({});
  assert.deepEqual([warned.status, warned.clashes?.[0]?.allergy], [409, 'penicillin']);
  assert.equal((await db.collection('appointments').findOne({ _id: new mongoose.Types.ObjectId(id) })).isCompleted, false, 'nothing is saved until confirmed');
  assert.equal((await prescribe({ allergyConfirmed: true })).status, 200);

  const list = async (view = 'todo') => (await call('GET', `/pharmacy/prescriptions?view=${view}&limit=100`, as)).prescriptions;
  const row = (await list()).find((item) => item._id === id);
  assert.deepEqual([row.allergies, row.allergyConfirmed], ['Penicillin', true]);
  assert.ok(!JSON.stringify(row).includes('Private detail'));

  let n = 0;
  const give = (items, extra = {}) => call('POST', `/pharmacy/prescriptions/${id}/dispense`, { ...as, body: { requestId: `pharmacy-test-${(n += 1)}`, items, ...extra } });
  const one = (medicine, quantity) => [{ medicineId: medicine._id, quantity }];
  assert.ok((await give(one(amoxil, 6))).clashes?.length, 'the pharmacist is warned too');
  assert.equal((await give([...one(cetirizine, 1), ...one(amoxil, 99)], { allergyConfirmed: true })).status, 409);
  const stockOf = async (medicine) => (await call('GET', '/pharmacy/medicines', as)).medicines.find((item) => item._id === medicine._id);
  assert.equal((await stockOf(cetirizine)).stock, 10, 'a failed sale puts everything back');

  const bill = async () => (await call('GET', `/finance/visits/${id}`, asStaff('cashier'))).visit;
  const repeat = await Promise.all([1, 2].map(() => give(one(amoxil, 6), { allergyConfirmed: true, requestId: 'the-same-click' })));
  assert.deepEqual(repeat.map((r) => r.status).sort(), [201, 409]);
  const after = await stockOf(amoxil);
  assert.deepEqual([after.stock, after.batches.map((b) => b.batchNo)], [8, ['B2']], 'soonest expiry goes first');
  assert.equal((await bill()).billing.fee, 2075);
  const charge = (await bill()).charges[0];
  assert.equal((await call('DELETE', `/finance/visits/${id}/charges/${charge._id}`, asStaff('cashier'))).status, 409, 'only the pharmacy can undo it');

  // Ten people want three each from ten: exactly three get them.
  const race = await Promise.all(Array.from({ length: 10 }, () => give(one(cetirizine, 3))));
  assert.equal(race.filter((r) => r.status === 201).length, 3, JSON.stringify(race.map((r) => r.message)));
  assert.equal((await stockOf(cetirizine)).stock, 1);
  assert.equal((await bill()).billing.fee, 2120);

  const { given } = (await list('done')).find((item) => item._id === id);
  assert.equal(given.length, 4);
  const capsules = given.find((item) => item.items[0].name.startsWith('Amox'));
  const undo = () => call('POST', `/pharmacy/dispenses/${capsules._id}/undo`, as);
  assert.deepEqual((await Promise.all([undo(), undo()])).map((r) => r.status).sort(), [200, 404]);
  assert.equal((await stockOf(amoxil)).stock, 14);
  assert.equal((await bill()).billing.fee, 2045);
  await call('POST', '/finance/shifts', { ...asStaff('cashier'), body: { openingFloat: 0 } });
  assert.equal((await call('POST', `/finance/visits/${id}/collect`, { ...asStaff('cashier'), body: { method: 'card_terminal', amount: 2045, reference: 'SLIP-1', requestId: 'pharmacy-paid-1' } })).status, 201);
  const paid = given.find((item) => item._id !== capsules._id);
  assert.equal((await call('POST', `/pharmacy/dispenses/${paid._id}/undo`, as)).status, 409, 'not after it is paid');
  assert.equal((await stockOf(cetirizine)).stock, 1);

  const batch = (await stockOf(cetirizine)).batches[0];
  const correct = (seen) => call('PATCH', `/pharmacy/medicines/${cetirizine._id}/batches/${batch._id}`, { ...as, body: { quantity: 7, seen, reason: 'Counted again' } });
  assert.equal((await correct(5)).status, 409);
  assert.equal((await correct(1)).medicine.stock, 7);

  // New medicines bring the prescription back; notes alone do not.
  const inTodo = async () => (await list()).some((item) => item._id === id);
  await prescribe({ allergyConfirmed: true, notes: 'Rest' });
  assert.equal(await inTodo(), false);
  await prescribe({ medicines: ['Cetirizine 10mg at night'] });
  assert.equal(await inTodo(), true);
  assert.equal((await call('POST', `/pharmacy/prescriptions/${id}/skip`, as)).status, 200);
  assert.equal(await inTodo(), false);
  await db.collection('users').updateOne({ email: 'ayesha@example.com' }, { $set: { allergies: '' } });
});

test('readings at check-in: nurses and doctors only', { skip }, async () => {
  const id = await seedVisit();
  const body = { systolic: 130, diastolic: 85, temperature: 37.4 };
  const save = (who, data = body, visit = id) => call('POST', `/frontdesk/visits/${visit}/vitals`, { ...asStaff(who), body: data });
  assert.equal((await save('receptionist')).status, 403);
  assert.equal((await save('nurse', { systolic: 130 })).status, 400);
  assert.equal((await save('nurse')).visit.vitals.systolic, 130);
  assert.equal((await save('nurse', body, await seedVisit({ slotDate: dateIn(1) }))).status, 409);
  const seenBy = async (who) => (await call('GET', '/frontdesk/queue', asStaff(who))).visits.find((visit) => visit._id === id);
  assert.equal((await seenBy('nurse')).vitals.temperature, 37.4);
  assert.equal('vitals' in (await seenBy('receptionist')), false);
  assert.equal((await call('GET', '/finance/visits', asStaff('nurse'))).status, 403);
  assert.equal((await call('GET', `/doctor/appointments/${id}/patient`, asDoctor())).visit.vitals.takenByName, 'Test nurse');
  const byDoctor = (who) => call('POST', `/doctor/appointments/${id}/vitals`, { ...asDoctor(who), body: { pulse: 70 } });
  assert.equal((await byDoctor('otherDoctor')).status, 409);
  assert.equal((await byDoctor('doctor')).appointment.vitals.pulse, 70);
});

test('letters can be checked by anyone with the code, and withdrawn', { skip }, async () => {
  const id = await seedVisit();
  let n = 0;
  const write = (body, who) => call('POST', `/doctor/appointments/${id}/letters`, { ...asDoctor(who), body: { requestId: `letter-test-${(n += 1)}`, type: 'sick_leave', fromDate: dateIn(0), toDate: dateIn(2), body: 'Viral fever', ...body } });
  assert.equal((await write({})).status, 409, 'the patient has not been seen');
  await call('PATCH', `/doctor/appointments/${id}/complete`, { ...asDoctor(), body: {} });
  assert.equal((await write({}, 'otherDoctor')).status, 404);
  assert.equal((await write({ toDate: dateIn(-1) })).status, 400);
  assert.equal((await write({ fromDate: '2026-02-31' })).status, 400);
  assert.equal((await write({ type: 'referral', body: 'Please review' })).status, 400);
  const twice = await Promise.all([1, 2].map(() => write({ requestId: 'one-letter-only' })));
  assert.equal(new Set(twice.map((r) => r.letter?.ref)).size, 1);
  const { letter } = twice[0];
  const check = (code) => call('GET', `/verify/${letter.ref}?code=${code}`);
  assert.equal((await check('AAAAAAAA')).status, 404);
  const proof = await check(letter.verificationCode);
  assert.deepEqual([proof.document.status, proof.document.patientInitials, proof.document.toDate], ['valid', 'A.', dateIn(2)]);
  assert.ok(!JSON.stringify(proof).includes('Viral fever'));
  assert.equal((await call('GET', '/user/letters', asPatient())).letters.length, 1);
  assert.equal((await call('GET', '/user/letters', asPatient(stranger))).letters.length, 0);
  const withdraw = (who) => call('POST', `/doctor/letters/${letter._id}/withdraw`, asDoctor(who));
  assert.equal((await withdraw('otherDoctor')).status, 404);
  assert.equal((await withdraw()).status, 200);
  assert.equal((await check(letter.verificationCode)).document.status, 'withdrawn');
});

test('prescription templates are private to each doctor', { skip }, async () => {
  const save = (name, medicines = ['Paracetamol 500mg']) => call('POST', '/doctor/rx-templates', { ...asDoctor(), body: { name, medicines } });
  assert.equal((await save('Fever', [])).status, 400);
  const { template } = await save('Fever');
  assert.equal((await save('FEVER', ['Ibuprofen 400mg'])).template._id, template._id, 'the same name is replaced');
  const { templates } = await call('GET', '/doctor/rx-templates', asDoctor());
  assert.deepEqual(templates.map((row) => row.medicines[0]), ['Ibuprofen 400mg']);
  assert.equal((await call('GET', '/doctor/rx-templates', asDoctor('otherDoctor'))).templates.length, 0);
  assert.equal((await call('DELETE', `/doctor/rx-templates/${template._id}`, asDoctor('otherDoctor'))).status, 404);
  assert.equal((await call('DELETE', `/doctor/rx-templates/${template._id}`, asDoctor())).status, 200);
});

test('expenses reach the income report until they are voided', { skip }, async () => {
  const add = (body, who = 'manager') => call('POST', '/finance/expenses', { ...asStaff(who), body: { date: dateIn(0), category: 'rent', amount: '1500.50', requestId: 'rent-this-month', ...body } });
  assert.equal((await add({}, 'cashier')).status, 403);
  assert.equal((await add({ date: dateIn(1) })).status, 400);
  assert.equal((await add({ amount: -5 })).status, 400);
  await Promise.all([add({}), add({})]);
  await add({ category: 'supplies', amount: 99.5, requestId: 'gloves-and-masks' });
  const report = async () => (await call('GET', `/finance/report?from=${dateIn(0)}&to=${dateIn(0)}`, asStaff('manager'))).report;
  assert.equal((await report()).expenses, 1600);
  const { expenses, amount } = await call('GET', '/finance/expenses', asStaff('manager'));
  assert.deepEqual([expenses.length, amount], [2, 1600]);
  const rent = expenses.find((row) => row.category === 'rent');
  const cancel = (reason) => call('POST', `/finance/expenses/${rent._id}/void`, { ...asStaff('manager'), body: { reason } });
  assert.equal((await cancel('')).status, 400);
  assert.equal((await cancel('Entered twice')).status, 200);
  assert.equal((await cancel('Entered twice')).status, 404);
  assert.deepEqual((await report()).byExpense, [{ category: 'supplies', amount: 99.5 }]);
});
