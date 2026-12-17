/** "BP 120/80 · Pulse 72 · 37.1 °C". Empty when nothing was measured. */
export const vitalsText = (vitals) =>
  vitals
    ? [
        vitals.systolic && `BP ${vitals.systolic}/${vitals.diastolic}`,
        vitals.pulse && `Pulse ${vitals.pulse}`,
        vitals.temperature && `${vitals.temperature} °C`,
        vitals.oxygen && `Oxygen ${vitals.oxygen}%`,
        vitals.weightKg && `${vitals.weightKg} kg`,
        vitals.heightCm && `${vitals.heightCm} cm`,
      ].filter(Boolean).join(' · ')
    : '';

const ageOn = (dob, now) => {
  const born = /^\d{4}-\d{2}-\d{2}$/.test(dob || '') ? new Date(`${dob}T00:00:00`) : null;
  return born ? (now - born) / 31557600000 : null;
};

/** Readings that need attention now. Blood pressure and pulse limits are for adults, so children are left out. */
export const vitalsAlerts = (vitals, dob, now = new Date()) => {
  if (!vitals) return [];
  const age = ageOn(dob, now);
  const adult = age === null || age >= 18;
  return [
    adult && vitals.systolic && (vitals.systolic >= 180 || vitals.diastolic >= 120) && 'Very high blood pressure',
    adult && vitals.systolic && vitals.systolic < 90 && 'Low blood pressure',
    adult && vitals.pulse && vitals.pulse > 120 && 'Fast pulse',
    adult && vitals.pulse && vitals.pulse < 45 && 'Slow pulse',
    vitals.temperature && vitals.temperature >= 39 && 'High fever',
    vitals.temperature && vitals.temperature < 35 && 'Low temperature',
    vitals.oxygen && vitals.oxygen < 92 && 'Low oxygen',
  ].filter(Boolean);
};

const words = (text) => String(text || '').toLowerCase().match(/[a-z]+|\d+(?:\.\d+)?/g) || [];

/**
 * The medicine on the shelf that a prescription line most likely means. The name has to match;
 * the strength decides between several. Only a suggestion: the pharmacist checks it.
 */
export const suggestMedicine = (line, medicines) => {
  const asked = new Set(words(line));
  let best = null;
  let bestScore = 0;
  for (const medicine of medicines) {
    const [first, ...rest] = words(medicine.name);
    if (!first || first.length < 4 || !asked.has(first)) continue;
    const strengths = rest.filter((word) => /^\d/.test(word));
    const askedStrength = /\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|%)/i.test(line);
    // A different strength is a different medicine.
    if (askedStrength && strengths.length && !strengths.every((word) => asked.has(word))) continue;
    const score = 1 + rest.filter((word) => asked.has(word)).length;
    if (score > bestScore) [best, bestScore] = [medicine, score];
  }
  return best;
};
