import test from 'node:test';
import assert from 'node:assert/strict';
import { holdSlot, releaseSlot, isSlotLockedByOther, getActiveLocksForDoctor } from '../slotLockManager.js';
import { calculateTriageAssessment } from '../triageEngine.js';
import { computeDualPhaseTiming } from '../scheduleHelper.js';

test('slotLockManager locks slots for active user and blocks other users until released', () => {
  const docId = 'doc_test_1';
  const r1 = holdSlot(docId, '2026-12-15', '10:00', 'user_A', 60_000);
  assert.equal(r1.acquired, true);
  assert.equal(isSlotLockedByOther(docId, '2026-12-15', '10:00', 'user_B'), true);
  assert.equal(isSlotLockedByOther(docId, '2026-12-15', '10:00', 'user_A'), false);

  const r2 = holdSlot(docId, '2026-12-15', '10:00', 'user_B', 60_000);
  assert.equal(r2.acquired, false);

  const active = getActiveLocksForDoctor(docId);
  assert.equal(active['2026-12-15'].length, 1);

  releaseSlot(docId, '2026-12-15', '10:00', 'user_A');
  assert.equal(isSlotLockedByOther(docId, '2026-12-15', '10:00', 'user_B'), false);
});

test('calculateTriageAssessment bumps severe red-flag symptoms into urgent priority', () => {
  const urgent = calculateTriageAssessment({
    symptoms: ['Chest tightness or pain', 'Shortness of breath'],
    severity: 'Severe',
    duration: 'Today',
  });
  assert.equal(urgent.priorityLevel, 'urgent');
  assert.ok(urgent.score >= 80);

  const routine = calculateTriageAssessment({
    symptoms: ['Routine screening'],
    severity: 'Mild',
    duration: 'Today',
  });
  assert.equal(routine.priorityLevel, 'routine');
});

test('computeDualPhaseTiming splits visit into intake phase and doctor consultation phase', () => {
  const timing = computeDualPhaseTiming('10:00', 10, 20);
  assert.deepEqual(timing, {
    intakeStartTime: '10:00',
    doctorStartTime: '10:10',
    endTime: '10:30',
    intakeMinutes: 10,
    doctorMinutes: 20,
  });
});

test('choosing another time releases the slot a patient was holding', () => {
  const docId = 'doc_single_hold';
  holdSlot(docId, '2026-12-15', '10:00', 'user_A', 60_000);
  holdSlot(docId, '2026-12-15', '10:30', 'user_A', 60_000);
  assert.equal(isSlotLockedByOther(docId, '2026-12-15', '10:00', 'user_B'), false);
  assert.equal(isSlotLockedByOther(docId, '2026-12-15', '10:30', 'user_B'), true);
  releaseSlot(docId, '2026-12-15', '10:30', 'user_A');
});
