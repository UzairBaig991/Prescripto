import test from 'node:test';
import assert from 'node:assert/strict';
import { bookableDays, formatDateKey, freeTimes, isDayOpen } from '../slots.js';

const monday = new Date(2026, 2, 9);
const schedule = { workingDays: [1, 2], startHour: 9, endHour: 11, slotDurationMinutes: 20, timeOff: [{ from: '2026-03-10', to: '2026-03-12' }] };
const early = new Date(2026, 2, 9, 6);

test('times follow the doctor, not a fixed timetable', () => {
  assert.deepEqual(freeTimes({ schedule, date: monday, now: early }), ['09:00', '09:20', '09:40', '10:00', '10:20', '10:40']);
});

test('booked, held and past times are left out, but your own hold stays', () => {
  const times = freeTimes({
    schedule,
    date: monday,
    now: new Date(2026, 2, 9, 9, 20),
    booked: { '2026-03-09': ['09:40'] },
    locked: { '2026-03-09': [{ slotTime: '10:00' }, { slotTime: '10:20', heldByYou: true }] },
  });
  assert.deepEqual(times, ['10:20', '10:40']);
});

test('days off and leave have no times', () => {
  assert.equal(isDayOpen(schedule, new Date(2026, 2, 11)), false);
  assert.deepEqual(freeTimes({ schedule, date: new Date(2026, 2, 10), now: early }), [], 'working day, on leave');
  assert.deepEqual(freeTimes({ schedule, date: new Date(2026, 2, 15), now: early }), [], 'not a working day');
});

test('bookable days are seven in a row, across a month end', () => {
  const days = bookableDays(new Date(2026, 0, 29, 23, 50)).map(formatDateKey);
  assert.equal(days.length, 7);
  assert.equal(days[0], '2026-01-29');
  assert.equal(days[6], '2026-02-04');
});
