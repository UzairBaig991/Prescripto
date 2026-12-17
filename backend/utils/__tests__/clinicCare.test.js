import test from 'node:test';
import assert from 'node:assert/strict';
import { findAllergyClashes } from '../allergy.js';
import { planTake, stockAlerts, usableStock } from '../stock.js';
import { readVitals } from '../vitals.js';

const names = (allergies, ...medicines) => findAllergyClashes(allergies, medicines).map((row) => row.medicine);

test('allergy warnings cover drug families and direct names', () => {
  assert.deepEqual(names('Penicillin', 'Amoxicillin 500mg, twice a day', 'Paracetamol 500mg'), ['Amoxicillin 500mg, twice a day']);
  assert.equal(names('allergic to penicillin (severe rash)', 'Co-amoxiclav 625mg', 'Augmentin 1g').length, 2);
  assert.equal(names('Sulfa drugs', 'Co-trimoxazole 960mg').length, 1);
  assert.equal(names('Brufen', 'Diclofenac 50mg after food').length, 1);
  assert.equal(names('metformin', 'METFORMIN 500mg').length, 1);
});

test('allergy warnings stay quiet when there is nothing to warn about', () => {
  assert.deepEqual(names('', 'Amoxicillin'), []);
  assert.deepEqual(names('No known allergies', 'Amoxicillin 500mg'), []);
  assert.deepEqual(names('Peanuts, milk, skin cream', 'Hydrocortisone cream on the skin, with milk'), []);
  assert.deepEqual(names('Penicillin', 'Azithromycin 500mg'), []);
});

const batch = (_id, expiry, quantity) => ({ _id, expiry, quantity });

test('stock is taken from the batch that expires first, never an expired one', () => {
  const batches = [batch('late', '2027-05-01', 50), batch('old', '2026-01-01', 99), batch('soon', '2026-12-20', 10)];
  assert.equal(usableStock(batches, '2026-12-17'), 60);
  assert.deepEqual(planTake(batches, 15, '2026-12-17'), [{ batchId: 'soon', quantity: 10 }, { batchId: 'late', quantity: 5 }]);
  assert.equal(planTake(batches, 61, '2026-12-17'), null);
  assert.equal(usableStock([batch('a', '2026-12-17', 3)], '2026-12-17'), 3, 'good on its last day');
  assert.deepEqual(stockAlerts({ batches, reorderLevel: 60 }, '2026-12-17', '2027-02-15'), { stock: 60, low: true, expired: 99, expiring: 10 });
});

test('impossible readings are refused', () => {
  const vitals = readVitals({ systolic: '120', diastolic: 80, temperature: '37.26' });
  assert.deepEqual([vitals.systolic, vitals.diastolic, vitals.temperature, vitals.pulse], [120, 80, 37.3, null]);
  for (const body of [{}, { systolic: 120 }, { systolic: 80, diastolic: 120 }, { temperature: 98.6 }, { pulse: 'abc' }, { oxygen: 101 }]) {
    assert.throws(() => readVitals(body), { status: 400 }, JSON.stringify(body));
  }
});
