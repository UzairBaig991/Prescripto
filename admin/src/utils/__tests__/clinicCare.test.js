import test from 'node:test';
import assert from 'node:assert/strict';
import { suggestMedicine, vitalsAlerts, vitalsText } from '../clinicCare.js';

test('readings as one line, with nothing for missing ones', () => {
  assert.equal(vitalsText({ systolic: 120, diastolic: 80, pulse: null, temperature: 37.1 }), 'BP 120/80 · 37.1 °C');
  assert.equal(vitalsText(undefined), '');
});

test('alerts use adult limits only for adults', () => {
  const now = new Date('2026-12-17T10:00:00');
  assert.deepEqual(vitalsAlerts({ systolic: 120, diastolic: 80, pulse: 72, temperature: 37, oxygen: 98 }, '', now), []);
  assert.deepEqual(vitalsAlerts({ pulse: 135, temperature: 39.2 }, '2023-01-01', now), ['High fever']);
  assert.deepEqual(vitalsAlerts({ systolic: 185, diastolic: 100, oxygen: 90 }, '1970-01-01', now), ['Very high blood pressure', 'Low oxygen']);
});

test('medicines on the shelf are matched by name and strength', () => {
  const shelf = [{ name: 'Amoxicillin 250mg' }, { name: 'Amoxicillin 500mg' }, { name: 'Paracetamol' }];
  assert.equal(suggestMedicine('Amoxicillin 500mg, 1 capsule 3 times a day', shelf)?.name, 'Amoxicillin 500mg');
  assert.equal(suggestMedicine('amoxicillin 1 g twice a day', shelf), null);
  assert.equal(suggestMedicine('Paracetamol 500mg as needed', shelf)?.name, 'Paracetamol');
  assert.equal(suggestMedicine('Cetirizine 10mg', shelf), null);
});
