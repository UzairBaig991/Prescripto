import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGoogleCalendarUrl } from '../calendar.js';

test('buildGoogleCalendarUrl handles missing date/time gracefully', () => {
  assert.equal(buildGoogleCalendarUrl({}), '#');
  assert.equal(buildGoogleCalendarUrl({ slotDate: '2026-12-10' }), '#');
});

test('buildGoogleCalendarUrl formats 30-minute window across hour boundaries', () => {
  const url = buildGoogleCalendarUrl({
    docData: { name: 'Dr. Nadia', speciality: 'Pediatrician', address: { line1: 'Suite 4', line2: 'City Hospital' } },
    slotDate: '2026-12-15',
    slotTime: '10:30',
  });
  assert.ok(url.includes('dates=20261215T103000%2F20261215T110000'));
  assert.ok(url.includes('Suite+4%2C+City+Hospital'));
});
