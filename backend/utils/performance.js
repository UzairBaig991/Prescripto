// How well the clinic day runs, worked out from its visits. Pure, so it is easy to test.

// Longer than this and someone forgot to press a button, so it isn't a real wait.
const LONGEST_MINUTES = 6 * 60;
const minutesBetween = (from, to) => {
  if (!from || !to) return null;
  const minutes = (new Date(to) - new Date(from)) / 60000;
  return minutes >= 0 && minutes <= LONGEST_MINUTES ? minutes : null;
};
const average = (list) => (list.length ? Math.round(list.reduce((sum, value) => sum + value, 0) / list.length) : null);
const share = (part, whole) => (whole ? Math.round((part / whole) * 1000) / 10 : null);

const blank = () => ({ booked: 0, completed: 0, missed: 0, cancelled: 0, waits: [], consults: [] });
const add = (tally, visit) => {
  tally.booked += 1;
  if (visit.noShow) tally.missed += 1;
  else if (visit.cancelled) tally.cancelled += 1;
  else if (visit.isCompleted) tally.completed += 1;
  const wait = minutesBetween(visit.checkedInAt, visit.calledAt);
  if (wait !== null) tally.waits.push(wait);
  const consult = minutesBetween(visit.calledAt, visit.completedAt);
  if (consult !== null) tally.consults.push(consult);
};
const finish = ({ waits, consults, ...counts }) => ({
  ...counts,
  // Of the people who were expected, not of every booking: cancelling in advance is fine.
  missedRate: share(counts.missed, counts.missed + counts.completed),
  averageWait: average(waits),
  averageConsult: average(consults),
});

export const summarizePerformance = (visits) => {
  const total = blank();
  const doctors = new Map();
  const hours = new Map();
  const weekdays = Array(7).fill(0);
  const sources = { online: 0, walk_in: 0, phone: 0 };
  for (const visit of visits) {
    add(total, visit);
    if (!doctors.has(visit.docId)) doctors.set(visit.docId, { name: visit.docData?.name || 'Doctor', tally: blank() });
    add(doctors.get(visit.docId).tally, visit);
    // Visits from before the front desk existed were all booked online.
    sources[Object.hasOwn(sources, String(visit.source)) ? visit.source : 'online'] += 1;
    if (visit.cancelled && !visit.noShow) continue;
    const hour = Number(String(visit.slotTime).slice(0, 2));
    hours.set(hour, (hours.get(hour) || 0) + 1);
    const [year, month, day] = String(visit.slotDate).split('-').map(Number);
    weekdays[new Date(year, month - 1, day).getDay()] += 1;
  }
  const used = [...hours.keys()];
  const first = Math.min(...used);
  return {
    ...finish(total),
    sources,
    byHour: used.length
      ? Array.from({ length: Math.max(...used) - first + 1 }, (_, index) => ({ hour: first + index, visits: hours.get(first + index) || 0 }))
      : [],
    byWeekday: weekdays,
    byDoctor: [...doctors]
      .map(([docId, { name, tally }]) => ({ docId, name, ...finish(tally) }))
      .sort((a, b) => b.booked - a.booked),
  };
};
