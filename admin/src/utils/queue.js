// How a visit's place in the day is shown to staff and doctors.

export const VISIT_STATE = {
  booked: { label: 'Not here yet', tone: 'bg-gray-100 text-gray-700' },
  late: { label: 'Late', tone: 'bg-amber-50 text-amber-700' },
  waiting: { label: 'Waiting', tone: 'bg-indigo-50 text-indigo-700' },
  with_doctor: { label: 'With doctor', tone: 'bg-emerald-50 text-emerald-700' },
  done: { label: 'Done', tone: 'bg-green-50 text-green-700' },
  missed: { label: 'Missed', tone: 'bg-red-50 text-red-700' },
};

const hasStarted = (visit, now) => {
  const [year, month, day] = visit.slotDate.split('-').map(Number);
  const [hour, minute] = visit.slotTime.split(':').map(Number);
  return new Date(year, month - 1, day, hour, minute) <= now;
};

export const visitState = (visit, now = new Date()) => {
  if (visit.noShow) return 'missed';
  if (visit.isCompleted) return 'done';
  if (visit.queueStatus) return visit.queueStatus;
  return hasStarted(visit, now) ? 'late' : 'booked';
};

const RANK = { with_doctor: 0, waiting: 1, late: 2, booked: 3, done: 4, missed: 5 };

/** Who needs attention first: in the room, then the line in token order, then those still to come. */
export const sortQueue = (visits, now = new Date()) =>
  [...visits].sort((a, b) => {
    const [first, second] = [visitState(a, now), visitState(b, now)];
    return (
      RANK[first] - RANK[second] ||
      (first === 'waiting' ? (a.tokenNo || 0) - (b.tokenNo || 0) : 0) ||
      a.slotTime.localeCompare(b.slotTime)
    );
  });

export const countStates = (visits, now = new Date()) =>
  visits.reduce((counts, visit) => {
    const state = visitState(visit, now);
    return { ...counts, [state]: (counts[state] || 0) + 1 };
  }, {});

/** Minutes since a moment, for "waiting 12 min". */
export const minutesSince = (value, now = new Date()) => (value ? Math.max(0, Math.round((now - new Date(value)) / 60000)) : 0);

export const appointmentStatus = (appointment) => {
  if (appointment.noShow) return 'Missed';
  if (appointment.cancelled) return 'Cancelled';
  return appointment.isCompleted ? 'Completed' : 'Upcoming';
};

/** For the waiting-room screen: per doctor, the tokens inside and the next few in line. */
export const waitingBoard = (visits, shown = 5) => {
  const doctors = new Map();
  for (const visit of visits) {
    if (!visit.tokenNo || visit.isCompleted || visit.cancelled || !visit.queueStatus) continue;
    const row = doctors.get(visit.docId) || { docId: visit.docId, doctorName: visit.doctorName, serving: [], next: [] };
    (visit.queueStatus === 'with_doctor' ? row.serving : row.next).push(visit.tokenNo);
    doctors.set(visit.docId, row);
  }
  return [...doctors.values()]
    .map((row) => ({ ...row, serving: row.serving.sort((a, b) => a - b), next: row.next.sort((a, b) => a - b).slice(0, shown) }))
    .sort((a, b) => a.doctorName.localeCompare(b.doctorName));
};
