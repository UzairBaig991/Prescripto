import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizePerformance } from '../performance.js';

const at = (minutes) => new Date(Date.UTC(2026, 2, 9, 9, minutes));
const visit = (fields) => ({ docId: 'a', docData: { name: 'Dr. A' }, slotDate: '2026-03-09', slotTime: '10:00', source: 'online', ...fields });

test('waits, missed share and busy hours', () => {
  const report = summarizePerformance([
    visit({ isCompleted: true, checkedInAt: at(0), calledAt: at(10), completedAt: at(25) }),
    visit({ isCompleted: true, checkedInAt: at(0), calledAt: at(20), completedAt: at(45), slotTime: '12:00' }),
    visit({ cancelled: true, noShow: true, docId: 'b', docData: { name: 'Dr. B' }, source: undefined }),
    visit({ cancelled: true, source: 'phone', slotTime: '18:00' }),
  ]);
  assert.equal(report.booked, 4);
  assert.deepEqual([report.completed, report.missed, report.cancelled], [2, 1, 1]);
  assert.equal(report.missedRate, 33.3);
  assert.equal(report.averageWait, 15);
  assert.equal(report.averageConsult, 20);
  assert.deepEqual(report.byHour, [{ hour: 10, visits: 2 }, { hour: 11, visits: 0 }, { hour: 12, visits: 1 }]);
  assert.equal(report.byWeekday[1], 3);
  assert.deepEqual(report.sources, { online: 3, walk_in: 0, phone: 1 });
  assert.equal(report.byDoctor[0].name, 'Dr. A');
});

test('nothing to report is not a division by zero, and forgotten buttons are ignored', () => {
  const empty = summarizePerformance([]);
  assert.equal(empty.missedRate, null);
  assert.equal(empty.averageWait, null);
  assert.deepEqual(empty.byHour, []);
  assert.equal(summarizePerformance([visit({ checkedInAt: at(0), calledAt: at(60 * 20) })]).averageWait, null);
});
