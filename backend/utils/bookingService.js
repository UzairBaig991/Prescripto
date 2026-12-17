import crypto from 'crypto';
import appointmentModel from '../models/appointmentModel.js';
import doctorModel from '../models/doctorModel.js';
import { RequestError } from './httpErrors.js';
import { isSlotLockedByOther, releaseSlot } from './slotLockManager.js';
import { computeDualPhaseTiming, isOnLeave, isSlotValidForSchedule, normalizeSchedule } from './scheduleHelper.js';

const SAME_TIME_MESSAGE = 'You already have an appointment at this date and time. Please choose another time.';
export const HELD_MESSAGE =
  'Another patient is currently completing a booking for this slot. Please choose another time.';

/** One person can't be in two consultations at once, though two members of a family can. */
export const assertNoVisitAtSameTime = async (userId, slotDate, slotTime, { excludeId = null, memberId = '', message = SAME_TIME_MESSAGE } = {}) => {
  const clash = await appointmentModel.exists({
    userId: String(userId),
    memberId: memberId ? String(memberId) : { $in: ['', null] },
    slotDate,
    slotTime,
    cancelled: false,
    isCompleted: false,
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
  });
  if (clash) throw new RequestError(message, 409);
};

/** Split a slot into the nurse-intake and doctor phases shown on receipts. */
export const visitTimingFor = (slotTime, schedule) => {
  const { slotDurationMinutes } = normalizeSchedule(schedule);
  const intakeMinutes = Math.min(10, Math.floor(slotDurationMinutes / 3));
  const doctorMinutes = Math.max(10, slotDurationMinutes - intakeMinutes);
  return (
    computeDualPhaseTiming(slotTime, intakeMinutes, doctorMinutes) || {
      intakeStartTime: slotTime,
      doctorStartTime: slotTime,
      endTime: slotTime,
      intakeMinutes,
      doctorMinutes,
    }
  );
};

/** Booking references are short, so make sure a new one isn't already taken. */
const createBookingRef = async (slotDate) => {
  const prefix = `PRS-${slotDate.replace(/-/g, '')}-`;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const ref = prefix + crypto.randomBytes(2).toString('hex').toUpperCase();
    if (!(await appointmentModel.exists({ bookingRef: ref }))) return ref;
  }
  return prefix + crypto.randomBytes(4).toString('hex').toUpperCase();
};

export const newMeetingLink = () => `https://meet.jit.si/Prescripto-${crypto.randomBytes(6).toString('hex')}`;

/**
 * Reserve a slot and create the visit. Every way of booking goes through here,
 * so the web app and the front desk can never double-book each other.
 *
 * `graceMinutes` lets the desk seat a walk-in in a slot that has just started.
 */
export const createVisit = async ({ docId, slotDate, slotTime, userId, patient, graceMinutes = 0, clashMessage, visit = {} }) => {
  const doctor = await doctorModel.findById(docId).select('available schedule');
  if (!doctor) throw new RequestError('Doctor not found', 404);
  if (isOnLeave(slotDate, doctor.schedule)) throw new RequestError('The doctor is on leave on this date', 409);
  const now = new Date(Date.now() - graceMinutes * 60 * 1000);
  if (!isSlotValidForSchedule(slotDate, slotTime, doctor.schedule, now)) {
    throw new RequestError('Please select a valid appointment slot', 400);
  }
  if (isSlotLockedByOther(docId, slotDate, slotTime, userId)) throw new RequestError(HELD_MESSAGE, 409);
  await assertNoVisitAtSameTime(userId, slotDate, slotTime, { memberId: visit.memberId, message: clashMessage });

  const slotField = `slots_booked.${slotDate}`;
  const claimed = await doctorModel
    .findOneAndUpdate(
      { _id: docId, available: true, [slotField]: { $ne: slotTime } },
      { $addToSet: { [slotField]: slotTime } },
      { returnDocument: 'after' }
    )
    .select('-password');
  if (!claimed) {
    throw new RequestError(
      doctor.available ? 'This appointment slot is no longer available' : 'Doctor not available',
      409
    );
  }

  const docData = claimed.toObject();
  delete docData.slots_booked;
  delete docData.tokenVersion;

  try {
    const appointment = await appointmentModel.create({
      ...visit,
      bookingRef: await createBookingRef(slotDate),
      userId: String(userId),
      docId: String(docId),
      userData: patient,
      docData,
      amount: claimed.fees,
      payment: false,
      slotDate,
      slotTime,
      visitTiming: visitTimingFor(slotTime, doctor.schedule),
      meetingLink: visit.consultationType === 'video' ? newMeetingLink() : '',
      date: Date.now(),
    });
    releaseSlot(docId, slotDate, slotTime, userId);
    return appointment;
  } catch (error) {
    await doctorModel.updateOne({ _id: docId }, { $pull: { [slotField]: slotTime } });
    throw error;
  }
};
