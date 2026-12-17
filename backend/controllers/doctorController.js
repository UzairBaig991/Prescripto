import { passSecondStep } from '../utils/twoFactor.js';
import bcrypt from 'bcrypt';
import { signRoleToken } from '../utils/tokens.js';
import { sendServerError } from '../utils/httpErrors.js';
import { verifyRoleToken } from '../utils/tokens.js';
import { notifyWaitlistForFreedSlot } from '../utils/waitlist.js';
import mongoose from 'mongoose';
import doctorModel from '../models/doctorModel.js';
import appointmentModel from '../models/appointmentModel.js';
import reviewModel from '../models/reviewModel.js';
import notificationModel from '../models/notificationModel.js';
import announcementModel from '../models/announcementModel.js';
import { validateNewPassword } from '../utils/passwordReset.js';
import { normalizeSchedule, isSlotValidForSchedule } from '../utils/scheduleHelper.js';
import { searchAppointments } from '../utils/appointmentSearch.js';
import { findAllergyClashes } from '../utils/allergy.js';
import { currentAllergies } from '../utils/personDetails.js';
import { callIn } from '../utils/queueService.js';
import { localDateKey } from '../utils/reminderScheduler.js';
import { expireOpenCheckout } from '../utils/paymentService.js';
import { holdSlot, releaseSlot, getActiveLocksForDoctor } from '../utils/slotLockManager.js';
import {
  sendPrescriptionEmail,
  sendAppointmentCancelledEmail,
  sendAppointmentReminderEmail,
} from '../utils/emailConfig.js';
import {
  sendPrescriptionWhatsApp,
  sendAppointmentCancelledWhatsApp,
  sendAppointmentReminderWhatsApp,
} from '../utils/whatsappConfig.js';

// Public API to list all doctors
const doctorList = async (req, res) => {
  try {
    // Public listing: never expose login emails or credentials.
    const doctors = await doctorModel.find().select('-password -email -tokenVersion');
    res.json({ success: true, doctors });
  } catch (error) {
    console.error('Error in doctorList:', error.message);
    sendServerError(res, error);
  }
};

// Optional, best-effort identification of a signed-in patient on public routes.
const viewerIdFromRequest = (req) => {
  const header = String(req.headers.authorization || '');
  if (!header.startsWith('Bearer ')) return '';
  const decoded = verifyRoleToken(header.slice(7).trim(), 'user');
  return decoded ? String(decoded.id) : '';
};

// Public API to get a doctor's booked slots
const getDoctorSlots = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid doctor ID' });
    }
    const doctor = await doctorModel.findById(id).select('slots_booked schedule');
    if (!doctor) {
      return res.status(404).json({ success: false, message: 'Doctor not found' });
    }
    res.json({
      success: true,
      slots_booked: doctor.slots_booked || {},
      locked_slots: getActiveLocksForDoctor(id, viewerIdFromRequest(req)),
      schedule: normalizeSchedule(doctor.schedule),
      serverTime: Date.now(),
    });
  } catch (error) {
    console.error('Error in getDoctorSlots:', error.message);
    sendServerError(res, error);
  }
};

// Temporarily hold a slot for 3 minutes while a patient finishes checkout
const holdDoctorSlot = async (req, res) => {
  try {
    const { id } = req.params;
    const { slotDate, slotTime } = req.body;
    if (!mongoose.Types.ObjectId.isValid(id) || !slotDate || !slotTime) {
      return res.status(400).json({ success: false, message: 'Invalid slot request' });
    }
    const doctor = await doctorModel.findById(id).select('available schedule slots_booked');
    if (!doctor || !doctor.available || !isSlotValidForSchedule(slotDate, slotTime, doctor.schedule)) {
      return res.status(400).json({ success: false, message: 'This time is not available to book' });
    }
    if ((doctor.slots_booked?.[slotDate] || []).includes(slotTime)) {
      return res.status(409).json({ success: false, message: 'This appointment slot is no longer available' });
    }
    const result = holdSlot(id, slotDate, slotTime, req.userId);
    if (!result.acquired) {
      return res.status(409).json({ success: false, message: result.reason });
    }
    res.json({ success: true, expiresAt: result.expiresAt });
  } catch (error) {
    sendServerError(res, error);
  }
};

const releaseDoctorSlot = async (req, res) => {
  try {
    const { id } = req.params;
    const { slotDate, slotTime } = req.body;
    releaseSlot(id, slotDate, slotTime, req.userId);
    res.json({ success: true });
  } catch (error) {
    sendServerError(res, error);
  }
};

// Public API to get reviews for a doctor
const getDoctorReviews = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid doctor ID' });
    }
    const reviews = await reviewModel
      .find({ doctorId: id })
      .select('userName rating comment verifiedVisit createdAt')
      .sort({ createdAt: -1 })
      .limit(50);
    res.json({ success: true, reviews });
  } catch (error) {
    console.error('Error in getDoctorReviews:', error.message);
    sendServerError(res, error);
  }
};

// Doctor login
const loginDoctor = async (req, res) => {
  try {
    const [email, password] = ['email', 'password'].map((field) => String(req.body?.[field] ?? ''));
    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required' });
    }

    const doctor = await doctorModel.findOne({ email: email.trim().toLowerCase() });
    if (!doctor) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    const isMatch = await bcrypt.compare(password, doctor.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    if (!(await passSecondStep(req, res, `doctor:${doctor._id}`))) return undefined;
    const token = signRoleToken({ id: String(doctor._id), tv: doctor.tokenVersion || 0 }, 'doctor');

    res.json({ success: true, token });
  } catch (error) {
    console.error('Error in loginDoctor:', error.message);
    sendServerError(res, error);
  }
};

// Doctor dashboard stats
const getDoctorDashboard = async (req, res) => {
  try {
    const docId = req.docId;
    const [doctor, appointments] = await Promise.all([
      doctorModel.findById(docId).select('-password'),
      appointmentModel.find({ docId }).sort({ date: -1 }),
    ]);

    if (!doctor) {
      return res.status(404).json({ success: false, message: 'Doctor not found' });
    }

    let earnings = 0;
    let completed = 0;
    let upcoming = 0;
    let cancelled = 0;
    const uniquePatients = new Set();

    for (const appt of appointments) {
      uniquePatients.add(appt.userId);
      if (appt.cancelled) {
        cancelled += 1;
        if (appt.noShow) earnings += appt.billing.held;
      } else if (appt.isCompleted) {
        completed += 1;
        earnings += appt.billing.net - appt.billing.refunded;
      } else {
        upcoming += 1;
        if (appt.payment) earnings += appt.billing.net - appt.billing.refunded;
      }
    }

    res.json({
      success: true,
      dashboardData: {
        doctorName: doctor.name,
        speciality: doctor.speciality,
        available: doctor.available,
        rating: doctor.rating || 0,
        reviewCount: doctor.reviewCount || 0,
        earnings,
        appointments: appointments.length,
        upcoming,
        completed,
        cancelled,
        patients: uniquePatients.size,
        latestAppointments: appointments.slice(0, 6),
      },
    });
  } catch (error) {
    console.error('Error in getDoctorDashboard:', error.message);
    sendServerError(res, error);
  }
};

// Doctor's income by month: what was charged, received and is still owed
const getDoctorEarnings = async (req, res) => {
  try {
    const visits = await appointmentModel.find({ docId: req.docId }).sort({ slotDate: -1, slotTime: -1 });
    const months = new Map();
    const totals = { received: 0, owed: 0, refunded: 0, paidVisits: 0 };
    const rows = [];
    for (const visit of visits) {
      const { net, held, refunded, balance, status } = visit.billing;
      // Unpaid future visits and cancelled ones without money aren't income yet.
      const owed = visit.isCompleted ? balance : 0;
      if (held === 0 && refunded === 0 && owed === 0) continue;
      const key = String(visit.slotDate).slice(0, 7);
      const month = months.get(key) || { month: key, received: 0, owed: 0, visits: 0 };
      // Money held on a cancelled visit is going back to the patient.
      const received = visit.cancelled && !visit.noShow ? 0 : held;
      month.received += received;
      month.owed += owed;
      month.visits += visit.cancelled ? 0 : 1;
      months.set(key, month);
      totals.received += received;
      totals.owed += owed;
      totals.refunded += refunded;
      totals.paidVisits += !visit.cancelled && balance === 0 ? 1 : 0;
      rows.push({
        _id: visit._id,
        bookingRef: visit.bookingRef,
        patientName: visit.userData?.name || 'Patient',
        slotDate: visit.slotDate,
        net,
        received,
        owed,
        status,
      });
    }
    res.json({
      success: true,
      earnings: { totals, months: [...months.values()].slice(0, 12), visits: rows.slice(0, 100) },
    });
  } catch (error) {
    console.error('Error in getDoctorEarnings:', error.message);
    sendServerError(res, error);
  }
};

// Doctor's appointments list
const getDoctorAppointments = async (req, res) => {
  try {
    res.json({ success: true, ...(await searchAppointments(req.query, { docId: req.docId })) });
  } catch (error) {
    console.error('Error in getDoctorAppointments:', error.message);
    sendServerError(res, error);
  }
};

// Doctor completes appointment and optionally issues a digital prescription
const completeDoctorAppointment = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid appointment ID' });
    }

    const { medicines = [] } = req.body || {};
    const [diagnosis, notes, followUpDate] = ['diagnosis', 'notes', 'followUpDate'].map((field) =>
      String(req.body?.[field] ?? '').slice(0, 2000)
    );
    if (followUpDate.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(followUpDate.trim())) {
      return res.status(400).json({ success: false, message: 'Follow-up date must be a valid date' });
    }
    const cleanedMedicines = Array.isArray(medicines)
      ? medicines.map((m) => String(m).trim()).filter(Boolean)
      : String(medicines)
          .split('\n')
          .map((m) => m.trim())
          .filter(Boolean);

    const before = await appointmentModel
      .findOne({ _id: id, docId: req.docId, cancelled: false })
      .select('userId memberId userData.allergies prescription.medicines')
      .lean();
    const clashes = before && cleanedMedicines.length ? findAllergyClashes(await currentAllergies(before), cleanedMedicines) : [];
    if (clashes.length && req.body?.allergyConfirmed !== true) {
      return res.status(409).json({ success: false, message: 'This may clash with an allergy on file', clashes });
    }

    const update = { isCompleted: true };
    if (diagnosis.trim() || cleanedMedicines.length > 0 || notes.trim() || followUpDate.trim()) {
      update.prescription = {
        diagnosis: diagnosis.trim(),
        medicines: cleanedMedicines.slice(0, 60).map((line) => line.slice(0, 300)),
        notes: notes.trim(),
        followUpDate: followUpDate.trim(),
        issuedAt: new Date(),
        allergyConfirmed: clashes.length > 0,
      };
      // Changed medicines go back on the pharmacy's list.
      if (JSON.stringify(update.prescription.medicines) !== JSON.stringify(before?.prescription?.medicines || [])) update.pharmacyStatus = '';
      update.followUpRemindedAt = null;
    }

    // Only the first time: editing a prescription later must not change when the visit ended.
    await appointmentModel.updateOne({ _id: id, docId: req.docId, cancelled: false, isCompleted: false }, { completedAt: new Date() });
    // One step, so a visit cancelled at this very moment can't end up completed too.
    const appointment = await appointmentModel.findOneAndUpdate(
      { _id: id, docId: req.docId, cancelled: false },
      { $set: update },
      { returnDocument: 'after' }
    );
    if (!appointment) {
      const exists = await appointmentModel.exists({ _id: id, docId: req.docId });
      return exists
        ? res.status(409).json({ success: false, message: 'Cancelled appointments cannot be completed' })
        : res.status(404).json({ success: false, message: 'Appointment not found' });
    }

    const hasPrescription = Boolean(
      appointment.prescription?.diagnosis ||
        appointment.prescription?.medicines?.length ||
        appointment.prescription?.notes ||
        appointment.prescription?.followUpDate
    );
    if (hasPrescription) {
      sendPrescriptionEmail(appointment).catch(() => {});
      sendPrescriptionWhatsApp(appointment).catch(() => {});
    }
    notificationModel
      .create({
        userId: String(appointment.userId),
        title: hasPrescription ? 'Prescription Issued' : 'Visit Completed',
        message: hasPrescription
          ? `${appointment.docData?.name || 'Your doctor'} issued a digital prescription for your ${appointment.slotDate} visit.`
          : `Your appointment with ${appointment.docData?.name || 'your doctor'} on ${appointment.slotDate} is marked completed.`,
        type: 'prescription',
      })
      .catch(() => {});

    res.json({
      success: true,
      message: 'Appointment completed',
      appointment,
    });
  } catch (error) {
    console.error('Error in completeDoctorAppointment:', error.message);
    sendServerError(res, error);
  }
};

// Doctor cancels an appointment and frees the slot
const cancelDoctorAppointment = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid appointment ID' });
    }

    const appointment = await appointmentModel.findOneAndUpdate(
      { _id: id, docId: req.docId, cancelled: false, isCompleted: false },
      { cancelled: true },
      { returnDocument: 'after' }
    );

    if (!appointment) {
      return res.status(404).json({ success: false, message: 'Upcoming appointment not found' });
    }

    const slotField = `slots_booked.${appointment.slotDate}`;
    await doctorModel.updateOne(
      { _id: req.docId },
      { $pull: { [slotField]: appointment.slotTime } }
    );

    notifyWaitlistForFreedSlot({
      docId: appointment.docId,
      slotDate: appointment.slotDate,
      slotTime: appointment.slotTime,
      docName: appointment.docData?.name,
      excludeUserId: appointment.userId,
    });
    expireOpenCheckout(appointment._id);
    sendAppointmentCancelledEmail(appointment, 'cancelled by doctor').catch(() => {});
    sendAppointmentCancelledWhatsApp(appointment, 'cancelled by doctor').catch(() => {});
    notificationModel
      .create({
        userId: String(appointment.userId),
        title: 'Appointment Cancelled by Doctor',
        message: `${appointment.docData?.name || 'Your doctor'} had to cancel your ${appointment.slotDate} (${appointment.slotTime}) slot.`,
        type: 'cancel',
      })
      .catch(() => {});

    res.json({ success: true, message: 'Appointment cancelled' });
  } catch (error) {
    console.error('Error in cancelDoctorAppointment:', error.message);
    sendServerError(res, error);
  }
};

// Doctor profile get
const getDoctorProfile = async (req, res) => {
  try {
    const profileData = await doctorModel.findById(req.docId).select('-password');
    if (!profileData) {
      return res.status(404).json({ success: false, message: 'Doctor not found' });
    }
    res.json({ success: true, profileData });
  } catch (error) {
    console.error('Error in getDoctorProfile:', error.message);
    sendServerError(res, error);
  }
};

/** Booked visits that fall on leave days, so someone can move or cover them. */
export const countVisitsDuringLeave = (docId, timeOff) => {
  const today = localDateKey(new Date());
  const ranges = timeOff.filter(({ to }) => to >= today).map(({ from, to }) => ({ slotDate: { $gte: from > today ? from : today, $lte: to } }));
  return ranges.length
    ? appointmentModel.countDocuments({ docId: String(docId), cancelled: false, isCompleted: false, $or: ranges })
    : 0;
};

// The doctor's own line for today
const getDoctorQueue = async (req, res) => {
  try {
    const today = localDateKey(new Date());
    const appointments = await appointmentModel
      .find({ docId: req.docId, slotDate: today, $or: [{ cancelled: false }, { noShow: true }] })
      .sort({ slotTime: 1 })
      .limit(200);
    res.json({ success: true, date: today, appointments });
  } catch (error) {
    sendServerError(res, error);
  }
};

const callPatient = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid appointment ID' });
    }
    const appointment = await callIn(req.params.id, { docId: req.docId });
    res.json({ success: true, message: `Token ${appointment.tokenNo} called in`, appointment });
  } catch (error) {
    sendServerError(res, error);
  }
};

// Doctor profile update
const updateDoctorProfile = async (req, res) => {
  try {
    const { fees, address, available, about, schedule } = req.body;
    const updates = {};
    if (fees !== undefined && !Number.isNaN(Number(fees)) && Number(fees) >= 0) {
      updates.fees = Number(fees);
    }
    if (address && typeof address === 'object') {
      updates.address = address;
    }
    if (typeof available === 'boolean') {
      updates.available = available;
    }
    if (typeof about === 'string' && about.trim()) {
      updates.about = about.trim();
    }
    if (schedule && typeof schedule === 'object') {
      const current = await doctorModel.findById(req.docId).select('schedule').lean();
      // Leave is kept unless it was sent too.
      updates.schedule = normalizeSchedule({ timeOff: current?.schedule?.timeOff, ...schedule });
    }

    const profileData = await doctorModel
      .findByIdAndUpdate(req.docId, updates, { returnDocument: 'after' })
      .select('-password');

    if (!profileData) {
      return res.status(404).json({ success: false, message: 'Doctor not found' });
    }

    const affected = schedule?.timeOff ? await countVisitsDuringLeave(req.docId, updates.schedule.timeOff) : 0;
    res.json({ success: true, message: 'Profile updated', profileData, visitsDuringLeave: affected });
  } catch (error) {
    console.error('Error in updateDoctorProfile:', error.message);
    sendServerError(res, error);
  }
};

// Doctor password change
const changeDoctorPassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, message: 'Current and new password are required' });
    }
    const doctor = await doctorModel.findById(req.docId);
    if (!doctor) {
      return res.status(404).json({ success: false, message: 'Doctor not found' });
    }

    const passwordProblem = validateNewPassword(newPassword, { email: doctor.email, name: doctor.name });
    if (passwordProblem) {
      return res.status(400).json({ success: false, message: passwordProblem });
    }

    const isMatch = await bcrypt.compare(String(currentPassword), doctor.password);
    if (!isMatch) {
      return res.status(400).json({ success: false, message: 'Current password is incorrect' });
    }

    const salt = await bcrypt.genSalt(10);
    doctor.password = await bcrypt.hash(String(newPassword), salt);
    // Sign out every other session; this device gets a fresh token below.
    doctor.tokenVersion = (doctor.tokenVersion || 0) + 1;
    await doctor.save();

    res.json({
      success: true,
      message: 'Password updated. Other devices have been signed out.',
      token: signRoleToken({ id: String(doctor._id), tv: doctor.tokenVersion }, 'doctor'),
    });
  } catch (error) {
    console.error('Error in changeDoctorPassword:', error.message);
    sendServerError(res, error);
  }
};

// Doctor sends an email reminder for an upcoming appointment
const sendDoctorAppointmentReminder = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid appointment ID' });
    }
    const appointment = await appointmentModel.findOne({ _id: id, docId: req.docId });
    if (!appointment || appointment.cancelled || appointment.isCompleted) {
      return res.status(404).json({ success: false, message: 'Upcoming appointment not found' });
    }

    const [emailResult] = await Promise.all([
      sendAppointmentReminderEmail(appointment),
      sendAppointmentReminderWhatsApp(appointment).catch(() => ({ sent: false })),
    ]);
    notificationModel
      .create({
        userId: String(appointment.userId),
        title: 'Appointment Reminder',
        message: `Reminder: Your appointment with ${appointment.docData?.name || 'your doctor'} is on ${appointment.slotDate} at ${appointment.slotTime}.`,
        type: 'reminder',
      })
      .catch(() => {});

    if (emailResult.sent) {
      return res.json({ success: true, message: 'Email reminder sent to patient' });
    }
    return res.json({
      success: true,
      message: emailResult.skipped
        ? 'In-app reminder sent (configure SMTP in backend/.env to also send emails)'
        : `In-app reminder sent (email error: ${emailResult.reason})`,
    });
  } catch (error) {
    console.error('Error in sendDoctorAppointmentReminder:', error.message);
    sendServerError(res, error);
  }
};

// Public API to fetch active clinic announcements
const getActiveAnnouncements = async (req, res) => {
  try {
    const announcements = await announcementModel.find({ active: true }).sort({ createdAt: -1 }).limit(5);
    res.json({ success: true, announcements });
  } catch (error) {
    sendServerError(res, error);
  }
};

// Doctor sends a follow-up care handoff message on an appointment
const addDoctorFollowUpMessage = async (req, res) => {
  try {
    const { id } = req.params;
    const text = String(req.body?.text || '').trim().slice(0, 600);
    if (!mongoose.Types.ObjectId.isValid(id) || !text) {
      return res.status(400).json({ success: false, message: 'Message text is required' });
    }
    const appointment = await appointmentModel.findOne({ _id: id, docId: req.docId });
    if (!appointment) {
      return res.status(404).json({ success: false, message: 'Appointment not found' });
    }
    const entry = {
      senderRole: 'doctor',
      senderName: appointment.docData?.name || 'Doctor',
      text,
      createdAt: new Date(),
    };
    appointment.followUpMessages.push(entry);
    await appointment.save();

    notificationModel
      .create({
        userId: String(appointment.userId),
        title: `New message from ${entry.senderName}`,
        message: text.slice(0, 180),
        type: 'info',
      })
      .catch(() => {});

    res.status(201).json({ success: true, message: 'Message sent', followUpMessages: appointment.followUpMessages });
  } catch (error) {
    sendServerError(res, error);
  }
};

// Public API to fetch live clinic statistics for homepage / about trust strip
const getClinicStats = async (req, res) => {
  try {
    const [doctors, completedAppointments, totalReviews] = await Promise.all([
      doctorModel.find().select('available speciality rating'),
      appointmentModel.countDocuments({ isCompleted: true }),
      reviewModel.countDocuments(),
    ]);
    const availableDoctors = doctors.filter((d) => d.available).length;
    const specialities = new Set(doctors.map((d) => String(d.speciality || '').trim()).filter(Boolean));
    const rated = doctors.filter((d) => Number(d.rating) > 0);
    const averageRating = rated.length
      ? Number((rated.reduce((sum, d) => sum + Number(d.rating), 0) / rated.length).toFixed(1))
      : null;

    res.json({
      success: true,
      stats: {
        totalDoctors: doctors.length,
        availableDoctors,
        specialityCount: specialities.size,
        completedAppointments,
        totalReviews,
        averageRating,
      },
    });
  } catch (error) {
    console.error('Error in getClinicStats:', error.message);
    sendServerError(res, error);
  }
};

export {
  getDoctorQueue,
  callPatient,
  doctorList,
  getClinicStats,
  getDoctorSlots,
  holdDoctorSlot,
  releaseDoctorSlot,
  getDoctorReviews,
  getActiveAnnouncements,
  loginDoctor,
  getDoctorDashboard,
  getDoctorEarnings,
  getDoctorAppointments,
  completeDoctorAppointment,
  cancelDoctorAppointment,
  getDoctorProfile,
  updateDoctorProfile,
  changeDoctorPassword,
  sendDoctorAppointmentReminder,
  addDoctorFollowUpMessage,
};
