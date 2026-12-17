// Which days and times a doctor can be booked. Booking and rescheduling share
// these rules, which mirror backend/utils/scheduleHelper.js.

export const DEFAULT_SCHEDULE = {
  workingDays: [0, 1, 2, 3, 4, 5, 6],
  startHour: 10,
  endHour: 17,
  slotDurationMinutes: 30,
  timeOff: [],
};

const pad = (value) => String(value).padStart(2, '0');

export const formatDateKey = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** Today and the next six days. */
export const bookableDays = (now = new Date()) =>
  Array.from({ length: 7 }, (_, index) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + index));

export const isOnLeave = (schedule, date) => {
  const key = formatDateKey(date);
  return (schedule?.timeOff || []).some(({ from, to }) => key >= from && key <= to);
};

export const isDayOpen = (schedule, date) =>
  (schedule?.workingDays || DEFAULT_SCHEDULE.workingDays).includes(date.getDay()) && !isOnLeave(schedule, date);

/** Times still free on a day: not booked, not held by someone else, not already started. */
export const freeTimes = ({ schedule, date, booked = {}, locked = {}, now = new Date() }) => {
  if (!date || !isDayOpen(schedule, date)) return [];
  const { startHour, endHour, slotDurationMinutes } = { ...DEFAULT_SCHEDULE, ...schedule };
  const key = formatDateKey(date);
  const taken = new Set([
    ...(booked[key] || []),
    ...(locked[key] || []).filter((lock) => !lock.heldByYou).map((lock) => lock.slotTime),
  ]);
  const times = [];
  for (let minutes = startHour * 60; minutes < endHour * 60; minutes += slotDurationMinutes) {
    const time = `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
    const starts = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, minutes);
    if (!taken.has(time) && starts > now) times.push(time);
  }
  return times;
};
