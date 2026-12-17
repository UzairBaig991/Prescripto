import test from 'node:test';
import assert from 'node:assert/strict';
import { appointmentStatus, countStates, minutesSince, sortQueue, visitState, waitingBoard } from '../queue.js';

const now = new Date(2026, 2, 9, 10, 0);
const visit = (slotTime, fields = {}) => ({ slotDate: '2026-03-09', slotTime, queueStatus: '', ...fields });

test('a visit moves from expected, to late, to waiting, to done', () => {
  assert.equal(visitState(visit('10:30'), now), 'booked');
  assert.equal(visitState(visit('09:30'), now), 'late');
  assert.equal(visitState(visit('09:30', { queueStatus: 'waiting' }), now), 'waiting');
  assert.equal(visitState(visit('09:30', { queueStatus: 'with_doctor', isCompleted: true }), now), 'done');
  assert.equal(visitState(visit('09:30', { cancelled: true, noShow: true }), now), 'missed');
});

test('the line is in token order, after whoever is with the doctor', () => {
  const list = [
    visit('12:00'),
    visit('09:00', { queueStatus: 'waiting', tokenNo: 10 }),
    visit('11:00', { queueStatus: 'waiting', tokenNo: 2 }),
    visit('08:00', { isCompleted: true }),
    visit('10:00', { queueStatus: 'with_doctor', tokenNo: 1 }),
    visit('09:30'),
  ];
  assert.deepEqual(sortQueue(list, now).map((row) => row.slotTime), ['10:00', '11:00', '09:00', '09:30', '12:00', '08:00']);
  assert.deepEqual(countStates(list, now), { booked: 1, waiting: 2, done: 1, with_doctor: 1, late: 1 });
});

test('missed is reported before cancelled', () => {
  assert.equal(appointmentStatus({ cancelled: true, noShow: true }), 'Missed');
  assert.equal(appointmentStatus({ cancelled: true }), 'Cancelled');
  assert.equal(minutesSince(new Date(2026, 2, 9, 9, 48), now), 12);
});

test('the waiting-room screen shows tokens by doctor and nobody who is done', () => {
  const row = (docId, tokenNo, queueStatus, fields = {}) => ({ docId, doctorName: docId, tokenNo, queueStatus, patientName: 'Private', ...fields });
  const board = waitingBoard([row('B', 2, 'waiting'), row('A', 10, 'waiting'), row('A', 9, 'waiting'), row('A', 3, 'with_doctor'), row('A', 1, 'with_doctor', { isCompleted: true }), row('C', null, '')]);
  assert.deepEqual(board, [
    { docId: 'A', doctorName: 'A', serving: [3], next: [9, 10] },
    { docId: 'B', doctorName: 'B', serving: [], next: [2] },
  ]);
});
