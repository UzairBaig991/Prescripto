import waitlistModel from '../models/waitlistModel.js';
import notificationModel from '../models/notificationModel.js';

export const MAX_ACTIVE_WAITLIST_ENTRIES = 5;
export const WAITLIST_WINDOW_DAYS = 30;

/** Which part of the day a HH:MM slot falls in (afternoon starts at 12:00). */
export const periodForTime = (slotTime) => {
  const hour = Number(String(slotTime || '').split(':')[0]);
  return Number.isFinite(hour) && hour < 12 ? 'morning' : 'afternoon';
};

export const matchesPreferredPeriod = (preferredPeriod, slotTime) =>
  !preferredPeriod || preferredPeriod === 'any' || preferredPeriod === periodForTime(slotTime);

const todayKey = (now = new Date()) => {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Validate a waitlist date: a real YYYY-MM-DD between today and the waitlist window. */
export const isWaitlistDateAllowed = (slotDate, now = new Date()) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(slotDate || ''))) return false;
  const [y, m, d] = slotDate.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return false;

  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + WAITLIST_WINDOW_DAYS);
  return date >= start && date <= end;
};

/**
 * Called whenever a booked slot is released (cancellation or reschedule).
 * Every waitlisted patient for that doctor and day whose time preference matches
 * gets an in-app alert. Booking stays first-come, first-served through the normal
 * atomic booking flow, so no slot is ever double-booked.
 * Never throws: a waitlist failure must not break the cancellation itself.
 */
export const notifyWaitlistForFreedSlot = async ({ docId, slotDate, slotTime, docName = '', excludeUserId = '' }) => {
  try {
    if (!docId || !slotDate || !slotTime || slotDate < todayKey()) return 0;

    const entries = await waitlistModel.find({
      docId: String(docId),
      slotDate,
      status: { $in: ['active', 'notified'] },
      userId: { $ne: String(excludeUserId || '') },
    });
    const matching = entries.filter((entry) => matchesPreferredPeriod(entry.preferredPeriod, slotTime));
    if (matching.length === 0) return 0;

    const doctorLabel = docName || matching[0].docName || 'your doctor';
    await notificationModel.insertMany(
      matching.map((entry) => ({
        userId: entry.userId,
        title: 'Waitlist: a slot just opened!',
        message: `${doctorLabel} now has a ${slotTime} opening on ${slotDate}. Book quickly — waitlisted patients are alerted together and the first to book gets it.`,
        type: 'waitlist',
      }))
    );
    await waitlistModel.updateMany(
      { _id: { $in: matching.map((entry) => entry._id) } },
      { status: 'notified', notifiedAt: new Date(), lastOpenedSlot: slotTime }
    );
    return matching.length;
  } catch (error) {
    console.error('Waitlist notification failed:', error.message);
    return 0;
  }
};

/** Once a patient books with the doctor on that day, their waitlist entry is fulfilled. */
export const markWaitlistBooked = async ({ userId, docId, slotDate }) => {
  try {
    await waitlistModel.updateOne(
      { userId: String(userId), docId: String(docId), slotDate, status: { $in: ['active', 'notified'] } },
      { status: 'booked' }
    );
  } catch (error) {
    console.error('Waitlist booking update failed:', error.message);
  }
};
