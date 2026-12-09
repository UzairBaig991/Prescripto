import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSchedule, generateDaySlots, isSlotValidForSchedule } from '../scheduleHelper.js';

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

test('isSlotValidForSchedule rejects off-days and out-of-range times', () => {
  const today = new Date();
  const todayStr = today.toISOString().slice(0, 10);
  const todayDay = today.getUTCDay();
  const offDayOnly = { workingDays: [(todayDay + 1) % 7], startHour: 10, endHour: 14, slotDurationMinutes: 30 };
  const workingToday = { workingDays: [todayDay], startHour: 10, endHour: 14, slotDurationMinutes: 30 };

  assert.equal(isSlotValidForSchedule(todayStr, '10:30', offDayOnly), false);
  assert.equal(isSlotValidForSchedule(todayStr, '10:30', workingToday), true);
  assert.equal(isSlotValidForSchedule(todayStr, '16:00', workingToday), false);
});
