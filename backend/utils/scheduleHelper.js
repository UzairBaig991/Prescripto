export const DEFAULT_SCHEDULE = {
  workingDays: [0, 1, 2, 3, 4, 5, 6],
  startHour: 10,
  endHour: 17,
  slotDurationMinutes: 30,
};

export const normalizeSchedule = (raw) => {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SCHEDULE };
  const validDays = Array.isArray(raw.workingDays)
    ? [...new Set(raw.workingDays.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort()
    : DEFAULT_SCHEDULE.workingDays;
  const startHour = Number.isInteger(Number(raw.startHour))
    ? Math.min(20, Math.max(6, Number(raw.startHour)))
    : DEFAULT_SCHEDULE.startHour;
  const endHour = Number.isInteger(Number(raw.endHour))
    ? Math.min(23, Math.max(startHour + 1, Number(raw.endHour)))
    : Math.max(startHour + 1, DEFAULT_SCHEDULE.endHour);
  const allowedDurations = [15, 20, 30, 60];
  const slotDurationMinutes = allowedDurations.includes(Number(raw.slotDurationMinutes))
    ? Number(raw.slotDurationMinutes)
    : DEFAULT_SCHEDULE.slotDurationMinutes;

  return {
    workingDays: validDays.length ? validDays : DEFAULT_SCHEDULE.workingDays,
    startHour,
    endHour,
    slotDurationMinutes,
  };
};

export const generateDaySlots = (scheduleInput) => {
  const { startHour, endHour, slotDurationMinutes } = normalizeSchedule(scheduleInput);
  const slots = [];
  for (let minutes = startHour * 60; minutes < endHour * 60; minutes += slotDurationMinutes) {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    slots.push(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
  }
  return slots;
};

export const computeDualPhaseTiming = (slotTime, intakeMinutes = 10, doctorMinutes = 20) => {
  if (!/^\d{2}:\d{2}$/.test(slotTime || '')) return null;
  const [h, m] = slotTime.split(':').map(Number);
  const startTotal = h * 60 + m;
  const doctorStartTotal = startTotal + intakeMinutes;
  const endTotal = doctorStartTotal + doctorMinutes;
  const fmt = (total) =>
    `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;

  return {
    intakeStartTime: fmt(startTotal),
    doctorStartTime: fmt(doctorStartTotal),
    endTime: fmt(endTotal),
    intakeMinutes,
    doctorMinutes,
  };
};

export const isSlotValidForSchedule = (slotDate, slotTime, scheduleInput) => {
  const hasDateFormat = /^\d{4}-\d{2}-\d{2}$/.test(slotDate || '');
  const requestedDate = hasDateFormat ? new Date(`${slotDate}T00:00:00.000Z`) : null;
  const dateIsValid =
    requestedDate &&
    !Number.isNaN(requestedDate.getTime()) &&
    requestedDate.toISOString().slice(0, 10) === slotDate;

  if (!dateIsValid) return false;

  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const lastBookableDate = new Date(today);
  lastBookableDate.setUTCDate(lastBookableDate.getUTCDate() + 6);

  if (requestedDate < today || requestedDate > lastBookableDate) return false;

  const schedule = normalizeSchedule(scheduleInput);
  const dayOfWeek = requestedDate.getUTCDay();
  if (!schedule.workingDays.includes(dayOfWeek)) return false;

  const allowedSlots = generateDaySlots(schedule);
  return allowedSlots.includes(slotTime);
};
