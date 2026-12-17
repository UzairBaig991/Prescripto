import { RequestError } from './httpErrors.js';

// field: [label, lowest and highest believable value, decimals]
const LIMITS = {
  systolic: ['upper blood pressure', 50, 280, 0],
  diastolic: ['lower blood pressure', 20, 180, 0],
  pulse: ['pulse', 20, 260, 0],
  temperature: ['temperature', 30, 45, 1],
  oxygen: ['oxygen', 40, 100, 0],
  weightKg: ['weight', 0.5, 400, 1],
  heightCm: ['height', 30, 250, 1],
};

/** Readings typed at check-in. Anything impossible is refused rather than stored. */
export const readVitals = (body) => {
  const vitals = {};
  for (const [field, [label, min, max, decimals]] of Object.entries(LIMITS)) {
    const text = String(body?.[field] ?? '').trim();
    if (!text) {
      vitals[field] = null;
      continue;
    }
    const value = Number(text);
    if (!Number.isFinite(value) || value < min || value > max) {
      throw new RequestError(`Please check the ${label}: it should be between ${min} and ${max}`, 400);
    }
    vitals[field] = Number(value.toFixed(decimals));
  }
  if (Object.values(vitals).every((value) => value === null)) throw new RequestError('Please enter at least one reading', 400);
  if ((vitals.systolic === null) !== (vitals.diastolic === null)) throw new RequestError('Please enter both blood pressure numbers', 400);
  if (vitals.systolic !== null && vitals.systolic <= vitals.diastolic) {
    throw new RequestError('The upper blood pressure must be higher than the lower one', 400);
  }
  return vitals;
};
