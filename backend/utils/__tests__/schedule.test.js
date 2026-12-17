import test from 'node:test';
import assert from 'node:assert/strict';
import { isOnLeave, normalizeTimeOff, normalizeSchedule, generateDaySlots, isSlotValidForSchedule, isWithinWorkingHours } from '../scheduleHelper.js';

test('normalizeSchedule clamps hours and falls back cleanly', () => {
  const s = normalizeSchedule({ workingDays: [1, 3, 5], startHour: 9, endHour: 12, slotDurationMinutes: 60 });
  assert.deepEqual(s.workingDays, [1, 3, 5]);
  assert.equal(s.startHour, 9);
  assert.equal(s.endHour, 12);
  assert.equal(s.slotDurationMinutes, 60);
});

test('generateDaySlots produces exact intervals for 30-min and 60-min schedules', () => {
  assert.deepEqual(
    generateDaySlots({ startHour: 10, endHour: 12, slotDurationMinutes: 60 }),
    ['10:00', '11:00']
  );
  assert.deepEqual(
    generateDaySlots({ startHour: 10, endHour: 11, slotDurationMinutes: 30 }),
    ['10:00', '10:30']
  );
});

// Wednesday 16 Dec 2026, 11:15 local time
const NOW = new Date(2026, 11, 16, 11, 15);
const ALL_WEEK = { workingDays: [0, 1, 2, 3, 4, 5, 6], startHour: 10, endHour: 14, slotDurationMinutes: 30 };

test('isSlotValidForSchedule rejects off-days and out-of-range times', () => {
  const thursdayOnly = { ...ALL_WEEK, workingDays: [4] };
  assert.equal(isSlotValidForSchedule('2026-12-16', '12:30', thursdayOnly, NOW), false);
  assert.equal(isSlotValidForSchedule('2026-12-17', '12:30', thursdayOnly, NOW), true);
  assert.equal(isSlotValidForSchedule('2026-12-17', '16:00', thursdayOnly, NOW), false);
});

test('isSlotValidForSchedule rejects times that have already started today', () => {
  assert.equal(isSlotValidForSchedule('2026-12-16', '10:00', ALL_WEEK, NOW), false);
  assert.equal(isSlotValidForSchedule('2026-12-16', '11:00', ALL_WEEK, NOW), false);
  assert.equal(isSlotValidForSchedule('2026-12-16', '11:30', ALL_WEEK, NOW), true);
  assert.equal(isSlotValidForSchedule('2026-12-15', '11:30', ALL_WEEK, NOW), false);
});

test('isSlotValidForSchedule allows exactly a 7-day window and rejects malformed input', () => {
  assert.equal(isSlotValidForSchedule('2026-12-22', '10:00', ALL_WEEK, NOW), true);
  assert.equal(isSlotValidForSchedule('2026-12-23', '10:00', ALL_WEEK, NOW), false);
  assert.equal(isSlotValidForSchedule('2026-02-30', '10:00', ALL_WEEK, NOW), false);
  assert.equal(isSlotValidForSchedule('2026-12-17', undefined, ALL_WEEK, NOW), false);
});

test('isWithinWorkingHours checks day and hour without the booking window', () => {
  assert.equal(isWithinWorkingHours('2027-03-01', '10:30', { ...ALL_WEEK, workingDays: [1] }), true);
  assert.equal(isWithinWorkingHours('2027-03-02', '10:30', { ...ALL_WEEK, workingDays: [1] }), false);
  assert.equal(isWithinWorkingHours('2027-03-01', '15:00', { ...ALL_WEEK, workingDays: [1] }), false);
});

test('leave closes whole days, both ends included', () => {
  const schedule = { timeOff: [{ from: '2026-03-10', to: '2026-03-12' }, { from: '2026-02-30', to: '2026-03-01' }, { from: '2026-03-09', to: '2026-03-01' }] };
  assert.equal(normalizeTimeOff(schedule.timeOff).length, 1);
  assert.equal(isOnLeave('2026-03-09', schedule), false);
  assert.equal(isOnLeave('2026-03-10', schedule), true);
  assert.equal(isOnLeave('2026-03-12', schedule), true);
  assert.equal(isOnLeave('2026-03-13', schedule), false);
  assert.equal(isWithinWorkingHours('2026-03-11', '10:00', schedule), false);
  assert.equal(isWithinWorkingHours('2026-03-13', '10:00', schedule), true);
  assert.deepEqual(normalizeTimeOff([{ from: '2026-03-10' }]), [{ from: '2026-03-10', to: '2026-03-10' }]);
  assert.deepEqual(normalizeTimeOff('nonsense'), []);
});
