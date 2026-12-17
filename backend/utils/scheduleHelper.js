export const DEFAULT_SCHEDULE = {
  workingDays: [0, 1, 2, 3, 4, 5, 6],
  startHour: 10,
  endHour: 17,
  slotDurationMinutes: 30,
};

const isRealDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
};

/** Leave periods as inclusive dates, in order. Anything malformed is dropped. */
export const normalizeTimeOff = (raw) =>
  (Array.isArray(raw) ? raw : [])
    .map((leave) => ({ from: String(leave?.from || ''), to: String(leave?.to || leave?.from || '') }))
    .filter(({ from, to }) => isRealDate(from) && isRealDate(to) && from <= to)
    .sort((a, b) => a.from.localeCompare(b.from))
    .slice(-40);

export const isOnLeave = (slotDate, schedule) =>
  normalizeTimeOff(schedule?.timeOff).some(({ from, to }) => slotDate >= from && slotDate <= to);

export const normalizeSchedule = (raw) => {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SCHEDULE, timeOff: [] };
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
    timeOff: normalizeTimeOff(raw.timeOff),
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

/** Local (clinic) start of a slot; null when the date or time is malformed. */
const localSlotStart = (slotDate, slotTime) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(slotDate || '') || !/^\d{2}:\d{2}$/.test(slotTime || '')) return null;
  const [y, mo, d] = slotDate.split('-').map(Number);
  const [h, mi] = slotTime.split(':').map(Number);
  return new Date(y, mo - 1, d, h, mi, 0, 0);
};

/** Is a doctor's weekly schedule open at this date and time and not on leave (ignores the booking window)? */
export const isWithinWorkingHours = (slotDate, slotTime, scheduleInput) => {
  const start = localSlotStart(slotDate, slotTime);
  if (!start) return false;
  const schedule = normalizeSchedule(scheduleInput);
  if (isOnLeave(slotDate, schedule)) return false;
  return schedule.workingDays.includes(start.getDay()) && generateDaySlots(schedule).includes(slotTime);
};

export const isSlotValidForSchedule = (slotDate, slotTime, scheduleInput, now = new Date()) => {
  const hasDateFormat = /^\d{4}-\d{2}-\d{2}$/.test(slotDate || '');
  const requestedDate = hasDateFormat ? new Date(`${slotDate}T00:00:00.000Z`) : null;
  const dateIsValid =
    requestedDate &&
    !Number.isNaN(requestedDate.getTime()) &&
    requestedDate.toISOString().slice(0, 10) === slotDate;

  if (!dateIsValid) return false;

  // A slot that has already started can't be booked. Slot times are the clinic's
  // wall-clock time, read in the server's timezone (see TZ in .env.example).
  const start = localSlotStart(slotDate, slotTime);
  if (!start || start <= now) return false;

  // Today plus the next 6 days.
  const windowEnd = new Date(now);
  windowEnd.setHours(0, 0, 0, 0);
  windowEnd.setDate(windowEnd.getDate() + 7);
  if (start >= windowEnd) return false;

  return isWithinWorkingHours(slotDate, slotTime, scheduleInput);
};
