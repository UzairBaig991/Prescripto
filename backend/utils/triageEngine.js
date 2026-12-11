const RED_FLAG_KEYWORDS = [
  'chest tightness',
  'chest pain',
  'shortness of breath',
  'irregular heartbeat',
  'severe migraine',
  'numbness',
  'high blood pressure',
];

export const calculateTriageAssessment = ({
  symptoms = [],
  severity = 'Moderate',
  duration = '2–5 days',
} = {}) => {
  let score = 20;

  // Severity weight
  if (severity === 'Severe') score += 45;
  else if (severity === 'Moderate') score += 25;
  else score += 10;

  // Duration weight
  if (duration === '1+ week') score += 15;
  else if (duration === '2–5 days') score += 8;
  else score += 5;

  // Symptom count & red-flag check
  const normalized = (Array.isArray(symptoms) ? symptoms : []).map((s) => String(s).toLowerCase());
  score += Math.min(15, normalized.length * 4);

  const hasRedFlag = normalized.some((sym) =>
    RED_FLAG_KEYWORDS.some((kw) => sym.includes(kw))
  );
  if (hasRedFlag) score += 20;

  score = Math.min(100, Math.max(10, score));

  if (score >= 80) {
    return {
      score,
      priorityLevel: 'urgent',
      label: 'Urgent — Same-Day / Emergency Priority',
      estimatedWaitMinutes: 5,
    };
  }
  if (score >= 55) {
    return {
      score,
      priorityLevel: 'priority',
      label: 'Priority — Same-Day / 24h Slot Recommended',
      estimatedWaitMinutes: 15,
    };
  }
  return {
    score,
    priorityLevel: 'routine',
    label: 'Routine — Standard Scheduled Visit',
    estimatedWaitMinutes: 25,
  };
};
