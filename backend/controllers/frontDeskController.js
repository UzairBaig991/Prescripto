import crypto from 'crypto';
import mongoose from 'mongoose';
import appointmentModel from '../models/appointmentModel.js';
import doctorModel from '../models/doctorModel.js';
import userModel from '../models/userModel.js';
import notificationModel from '../models/notificationModel.js';
import { logAudit } from '../utils/auditLog.js';
import { escapeRegex } from '../utils/appointmentSearch.js';
import { createVisit } from '../utils/bookingService.js';
import { sendAppointmentConfirmationEmail } from '../utils/emailConfig.js';
import { sendAppointmentConfirmationWhatsApp } from '../utils/whatsappConfig.js';
import familyMemberModel from '../models/familyMemberModel.js';
import { memberSnapshot, requireMember } from './familyController.js';
import { RequestError, route } from '../utils/httpErrors.js';
import { can } from '../middlewares/authStaff.js';
import { recordVitals } from './rxController.js';
import { callIn, checkIn, markNoShow } from '../utils/queueService.js';
import { localDateKey } from '../utils/reminderScheduler.js';
import { generateDaySlots, isSlotValidForSchedule, normalizeSchedule } from '../utils/scheduleHelper.js';
import { isSlotLockedByOther } from '../utils/slotLockManager.js';

const requireId = (id) => {
  if (!mongoose.Types.ObjectId.isValid(id)) throw new RequestError('Invalid ID', 400);
  return id;
};

/** Reception sees who is coming and when, never the reason or any medical details. Nurses also see the readings. */
const queueVisit = (visit, actor) => ({
  ...(can(actor, 'care') ? { vitals: visit.vitals } : {}),
  _id: visit._id,
  bookingRef: visit.bookingRef,
  patientName: visit.userData?.name || 'Patient',
  patientPhone: visit.userData?.phone || '',
  docId: visit.docId,
  doctorName: visit.docData?.name || 'Doctor',
  slotDate: visit.slotDate,
  slotTime: visit.slotTime,
  consultationType: visit.consultationType,
  priorityLevel: visit.priorityLevel,
  source: visit.source,
  queueStatus: visit.queueStatus || '',
  tokenNo: visit.tokenNo,
  checkedInAt: visit.checkedInAt,
  calledAt: visit.calledAt,
  isCompleted: visit.isCompleted,
  cancelled: visit.cancelled,
  noShow: visit.noShow,
  billing: visit.billing,
});

/** Walk-ins can be seated in a slot that has started but not finished. */
const graceFor = (schedule) => normalizeSchedule(schedule).slotDurationMinutes - 1;

export const getDeskDoctors = route(async (req, res) => {
  const doctors = await doctorModel.find().select('name speciality fees available').sort({ name: 1 });
  res.json({ success: true, doctors });
});

export const getDeskSlots = route(async (req, res) => {
  const doctor = await doctorModel.findById(requireId(req.params.id)).select('schedule slots_booked available');
  if (!doctor) throw new RequestError('Doctor not found', 404);
  const date = String(req.query.date || localDateKey(new Date()));
  const booked = new Set(doctor.slots_booked?.[date] || []);
  const now = new Date(Date.now() - graceFor(doctor.schedule) * 60 * 1000);
  const slots = doctor.available
    ? generateDaySlots(doctor.schedule).filter(
        (time) =>
          !booked.has(time) &&
          !isSlotLockedByOther(String(doctor._id), date, time, '') &&
          isSlotValidForSchedule(date, time, doctor.schedule, now)
      )
    : [];
  res.json({ success: true, slots });
});

export const findPatients = route(async (req, res) => {
  const query = String(req.query.q || '').trim().slice(0, 60);
  if (query.length < 3) return res.json({ success: true, patients: [] });
  const pattern = { $regex: escapeRegex(query), $options: 'i' };
  const patients = await userModel
    .find({ $or: [{ name: pattern }, { phone: pattern }, { email: pattern }] })
    .select('name phone email')
    .sort({ name: 1 })
    .limit(8)
    .lean();
  const family = await familyMemberModel
    .find({ userId: { $in: patients.map((person) => String(person._id)) }, active: true })
    .select('userId name relation')
    .lean();
  return res.json({
    success: true,
    patients: patients.map((person) => ({
      ...person,
      family: family
        .filter((member) => member.userId === String(person._id))
        .map(({ _id, name, relation }) => ({ _id, name, relation })),
    })),
  });
});

/**
 * Patients without an account get an ID made from their name and phone, so their
 * next walk-in lands in the same history. It can never match a login account.
 */
export const guestIdFor = (name, phone) => {
  const digits = phone.replace(/\D/g, '').slice(-10);
  const person = name.toLowerCase().replace(/\s+/g, ' ');
  return `guest-${crypto.createHash('sha256').update(`${digits}|${person}`).digest('hex').slice(0, 24)}`;
};

export const createDeskBooking = route(async (req, res) => {
  const { docId, slotDate, slotTime, patientId } = req.body || {};
  requireId(docId);
  let userId;
  let patient;
  let memberId = '';
  if (patientId) {
    const account = await userModel
      .findById(requireId(patientId))
      .select('name email phone image address gender dob bloodGroup allergies chronicConditions emergencyContact')
      .lean();
    if (!account) throw new RequestError('Patient not found', 404);
    userId = String(account._id);
    patient = account;
    if (req.body.memberId) {
      const member = await requireMember(req.body.memberId, userId);
      memberId = String(member._id);
      patient = memberSnapshot(account, member);
    }
  } else {
    const name = String(req.body?.name || '').trim().replace(/\s+/g, ' ').slice(0, 100);
    const phone = String(req.body?.phone || '').trim().slice(0, 30);
    if (name.length < 2) throw new RequestError("Please enter the patient's name", 400);
    if (!/^\+?[\d\s()-]+$/.test(phone) || phone.replace(/\D/g, '').length < 10) {
      throw new RequestError('Please enter a valid phone number', 400);
    }
    userId = guestIdFor(name, phone);
    patient = { name, phone, email: '' };
  }

  const doctor = await doctorModel.findById(docId).select('schedule');
  const source = req.body?.source === 'phone' ? 'phone' : 'walk_in';
  let visit = await createVisit({
    docId,
    slotDate: String(slotDate || ''),
    slotTime: String(slotTime || ''),
    userId,
    patient,
    graceMinutes: graceFor(doctor?.schedule),
    clashMessage: 'This patient already has a visit at that time',
    visit: {
      memberId,
      source,
      bookedByName: req.actor.name,
      reason: String(req.body?.reason || '').trim().slice(0, 500),
    },
  });

  let checkInProblem = '';
  if (req.body?.checkIn === true && visit.slotDate === localDateKey(new Date())) {
    // The booking already stands, so a check-in hiccup must not look like a failed booking.
    visit = await checkIn(visit._id).catch((error) => {
      checkInProblem = ' Check them in from the list.';
      console.error('Check-in after booking failed:', error.message);
      return visit;
    });
  }
  await logAudit(req.actor, 'visit.booked', `Booked ${visit.userData.name} with ${visit.docData.name} on ${visit.slotDate} at ${visit.slotTime} (${visit.bookingRef})`, visit._id);
  sendAppointmentConfirmationEmail(visit).catch(() => {});
  sendAppointmentConfirmationWhatsApp(visit).catch(() => {});
  if (patientId) {
    notificationModel
      .create({ userId, title: `Appointment Booked (${visit.bookingRef})`, message: `The clinic booked you with ${visit.docData.name} on ${visit.slotDate} at ${visit.slotTime}.`, type: 'booking' })
      .catch(() => {});
  }
  res.status(201).json({
    success: true,
    message: (visit.tokenNo ? `Booked and checked in. Token ${visit.tokenNo}` : `Booked for ${visit.slotDate} at ${visit.slotTime}.`) + checkInProblem,
    visit: queueVisit(visit, req.actor),
  });
});

export const getDeskQueue = route(async (req, res) => {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.date)) ? req.query.date : localDateKey(new Date());
  const filter = { slotDate: date, $or: [{ cancelled: false }, { noShow: true }] };
  if (req.query.docId) filter.docId = String(req.query.docId);
  const visits = await appointmentModel.find(filter).sort({ slotTime: 1 }).limit(500);
  res.json({ success: true, date, today: localDateKey(new Date()), visits: visits.map((visit) => queueVisit(visit, req.actor)) });
});

export const checkInVisit = route(async (req, res) => {
  const visit = await checkIn(requireId(req.params.id));
  await logAudit(req.actor, 'visit.checked_in', `Checked in ${visit.userData?.name} for ${visit.docData?.name}, token ${visit.tokenNo}`, visit._id);
  res.json({ success: true, message: `Checked in. Token ${visit.tokenNo}`, visit: queueVisit(visit, req.actor) });
});

export const callVisit = route(async (req, res) => {
  const visit = await callIn(requireId(req.params.id));
  res.json({ success: true, message: `Token ${visit.tokenNo} called in`, visit: queueVisit(visit, req.actor) });
});

export const saveVisitVitals = route(async (req, res) => {
  const visit = await recordVitals(requireId(req.params.id), req.body, req.actor.name);
  await logAudit(req.actor, 'visit.readings', `Saved readings for ${visit.userData?.name} (${visit.bookingRef})`, visit._id);
  res.json({ success: true, message: 'Readings saved', visit: queueVisit(visit, req.actor) });
});

export const missVisit = route(async (req, res) => {
  const visit = await markNoShow(requireId(req.params.id));
  await logAudit(req.actor, 'visit.missed', `Marked ${visit.userData?.name} as missed for ${visit.docData?.name} at ${visit.slotTime}`, visit._id);
  res.json({ success: true, message: 'Marked as missed', visit: queueVisit(visit, req.actor) });
});
