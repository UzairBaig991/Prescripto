/** "BP 120/80 · Pulse 72 · 37.1 °C". Empty when nothing was measured. */
const vitalsText = (vitals) =>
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

export default vitalsText;
