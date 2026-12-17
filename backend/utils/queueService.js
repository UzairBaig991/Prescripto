import appointmentModel from '../models/appointmentModel.js';
import { nextInSeries } from '../models/counterModel.js';
import notificationModel from '../models/notificationModel.js';
import { RequestError } from './httpErrors.js';
import { localDateKey, slotStartTime } from './reminderScheduler.js';

/**
 * The day's waiting line. A visit moves from booked, to waiting (checked in, with
 * a token), to with the doctor, to completed. Each step is one atomic update, so
 * two people clicking at once can't hand out two tokens or call someone twice.
 */

const OPEN = { cancelled: false, isCompleted: false };

const notify = (userId, title, message) =>
  notificationModel
    .create({ userId: String(userId), title, message, type: 'reminder' })
    .catch((error) => console.error('Queue notification failed:', error.message));

export const nextToken = (docId, date) => nextInSeries(`QUEUE-${docId}-${date}`);

const explainMiss = async (id, scope) => {
  const visit = await appointmentModel.findOne({ _id: id, ...scope });
  if (!visit) throw new RequestError('Visit not found', 404);
  if (visit.noShow) throw new RequestError('This visit is marked as missed', 409);
  if (visit.cancelled) throw new RequestError('This visit is cancelled', 409);
  if (visit.isCompleted) throw new RequestError('This visit is already completed', 409);
  return visit;
};

export const checkIn = async (id) => {
  const today = localDateKey(new Date());
  const claimed = await appointmentModel.findOneAndUpdate(
    { _id: id, ...OPEN, slotDate: today, queueStatus: { $in: ['', null] } },
    { queueStatus: 'waiting', checkedInAt: new Date() },
    { returnDocument: 'after' }
  );
  if (!claimed) {
    const visit = await explainMiss(id, {});
    if (visit.slotDate !== today) throw new RequestError('Only visits booked for today can be checked in', 409);
    throw new RequestError(`Already checked in with token ${visit.tokenNo}`, 409);
  }
  try {
    const tokenNo = await nextToken(claimed.docId, today);
    const visit = await appointmentModel.findByIdAndUpdate(claimed._id, { tokenNo }, { returnDocument: 'after' });
    notify(visit.userId, `You're checked in: token ${tokenNo}`, `${visit.docData?.name || 'Your doctor'} will see you soon. Follow the line in My Appointments.`);
    return visit;
  } catch (error) {
    await appointmentModel.updateOne({ _id: claimed._id, tokenNo: null }, { queueStatus: '', checkedInAt: null });
    throw error;
  }
};

/** Call a waiting patient in. `scope` limits doctors to their own visits. */
export const callIn = async (id, scope = {}) => {
  const visit = await appointmentModel.findOneAndUpdate(
    { _id: id, ...scope, ...OPEN, slotDate: localDateKey(new Date()), queueStatus: 'waiting' },
    { queueStatus: 'with_doctor', calledAt: new Date() },
    { returnDocument: 'after' }
  );
  if (!visit) {
    const current = await explainMiss(id, scope);
    throw new RequestError(
      current.queueStatus === 'with_doctor' ? 'This patient has already been called in' : 'Check the patient in first',
      409
    );
  }
  notify(visit.userId, "It's your turn", `${visit.docData?.name || 'Your doctor'} is ready for you (token ${visit.tokenNo}).`);
  return visit;
};

/** A patient who never came. Closes the visit without treating it as a cancellation by anyone. */
export const markNoShow = async (id) => {
  const visit = await explainMiss(id, {});
  const start = slotStartTime(visit.slotDate, visit.slotTime);
  if (!start || start > new Date()) throw new RequestError('This visit has not started yet', 409);
  const missed = await appointmentModel.findOneAndUpdate(
    { _id: id, ...OPEN, queueStatus: { $in: ['', null] } },
    { cancelled: true, noShow: true },
    { returnDocument: 'after' }
  );
  if (!missed) throw new RequestError('This patient has checked in, so the visit cannot be marked as missed', 409);
  notify(missed.userId, 'You missed your visit', `We didn't see you for your ${missed.slotDate} (${missed.slotTime}) visit with ${missed.docData?.name || 'your doctor'}. You can book a new time whenever you're ready.`);
  return missed;
};

/** Where a patient stands in line right now. */
export const queuePosition = async (visit) => {
  if (visit.cancelled || visit.isCompleted || !visit.queueStatus) {
    return { status: visit.isCompleted ? 'done' : 'not_checked_in', tokenNo: null, ahead: 0 };
  }
  const ahead =
    visit.queueStatus === 'waiting' && visit.tokenNo
      ? await appointmentModel.countDocuments({
          docId: visit.docId,
          slotDate: visit.slotDate,
          ...OPEN,
          queueStatus: 'waiting',
          tokenNo: { $lt: visit.tokenNo },
        })
      : 0;
  return { status: visit.queueStatus, tokenNo: visit.tokenNo, ahead };
};
