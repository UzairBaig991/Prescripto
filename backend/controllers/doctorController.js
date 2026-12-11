import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import doctorModel from '../models/doctorModel.js';
import appointmentModel from '../models/appointmentModel.js';
import reviewModel from '../models/reviewModel.js';
import notificationModel from '../models/notificationModel.js';
import announcementModel from '../models/announcementModel.js';
import { normalizeSchedule } from '../utils/scheduleHelper.js';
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
    const doctors = await doctorModel.find().select('-password');
    res.json({ success: true, doctors });
  } catch (error) {
    console.error('Error in doctorList:', error.message);
    res.status(500).json({ success: false, message: error.message });
  }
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
      locked_slots: getActiveLocksForDoctor(id),
      schedule: normalizeSchedule(doctor.schedule),
      serverTime: Date.now(),
    });
  } catch (error) {
    console.error('Error in getDoctorSlots:', error.message);
    res.status(500).json({ success: false, message: error.message });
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
    const result = holdSlot(id, slotDate, slotTime, req.userId);
    if (!result.acquired) {
      return res.status(409).json({ success: false, message: result.reason });
    }
    res.json({ success: true, expiresAt: result.expiresAt });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const releaseDoctorSlot = async (req, res) => {
  try {
    const { id } = req.params;
    const { slotDate, slotTime } = req.body;
    releaseSlot(id, slotDate, slotTime, req.userId);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Public API to get reviews for a doctor
const getDoctorReviews = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid doctor ID' });
    }
    const reviews = await reviewModel.find({ doctorId: id }).sort({ createdAt: -1 }).limit(50);
    res.json({ success: true, reviews });
  } catch (error) {
    console.error('Error in getDoctorReviews:', error.message);
    res.status(500).json({ success: false, message: error.message });
  }
};

// Doctor login
const loginDoctor = async (req, res) => {
  try {
    const { email, password } = req.body;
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

    const token = jwt.sign(
      { id: doctor._id, role: 'doctor' },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({ success: true, token });
  } catch (error) {
    console.error('Error in loginDoctor:', error.message);
    res.status(500).json({ success: false, message: error.message });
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
      } else if (appt.isCompleted) {
        completed += 1;
        earnings += Number(appt.amount) || 0;
      } else {
        upcoming += 1;
        if (appt.payment) earnings += Number(appt.amount) || 0;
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
    res.status(500).json({ success: false, message: error.message });
  }
};

// Doctor's appointments list
const getDoctorAppointments = async (req, res) => {
  try {
    const appointments = await appointmentModel.find({ docId: req.docId }).sort({ date: -1 }).limit(150);
    res.json({ success: true, appointments });
  } catch (error) {
    console.error('Error in getDoctorAppointments:', error.message);
    res.status(500).json({ success: false, message: error.message });
  }
};

// Doctor completes appointment and optionally issues a digital prescription
const completeDoctorAppointment = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid appointment ID' });
    }

    const appointment = await appointmentModel.findOne({ _id: id, docId: req.docId });
    if (!appointment) {
      return res.status(404).json({ success: false, message: 'Appointment not found' });
    }
    if (appointment.cancelled) {
      return res.status(409).json({ success: false, message: 'Cancelled appointments cannot be completed' });
    }

    const { diagnosis = '', medicines = [], notes = '', followUpDate = '' } = req.body || {};
    const cleanedMedicines = Array.isArray(medicines)
      ? medicines.map((m) => String(m).trim()).filter(Boolean)
      : String(medicines)
          .split('\n')
          .map((m) => m.trim())
          .filter(Boolean);

    appointment.isCompleted = true;
    if (diagnosis.trim() || cleanedMedicines.length > 0 || notes.trim() || followUpDate.trim()) {
      appointment.prescription = {
        diagnosis: diagnosis.trim(),
        medicines: cleanedMedicines,
        notes: notes.trim(),
        followUpDate: followUpDate.trim(),
        issuedAt: new Date(),
      };
    }

    await appointment.save();

    const hasPrescription = Boolean(
      appointment.prescription?.diagnosis ||
        appointment.prescription?.medicines?.length ||
        appointment.prescription?.notes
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
    res.status(500).json({ success: false, message: error.message });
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
      { new: true }
    );

    if (!appointment) {
      return res.status(404).json({ success: false, message: 'Upcoming appointment not found' });
    }

    const slotField = `slots_booked.${appointment.slotDate}`;
    await doctorModel.updateOne(
      { _id: req.docId },
      { $pull: { [slotField]: appointment.slotTime } }
    );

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
    res.status(500).json({ success: false, message: error.message });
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
    res.status(500).json({ success: false, message: error.message });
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
      updates.schedule = normalizeSchedule(schedule);
    }

    const profileData = await doctorModel
      .findByIdAndUpdate(req.docId, updates, { new: true })
      .select('-password');

    if (!profileData) {
      return res.status(404).json({ success: false, message: 'Doctor not found' });
    }

    res.json({ success: true, message: 'Profile updated', profileData });
  } catch (error) {
    console.error('Error in updateDoctorProfile:', error.message);
    res.status(500).json({ success: false, message: error.message });
  }
};

// Doctor password change
const changeDoctorPassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, message: 'Current and new password are required' });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({ success: false, message: 'New password must be at least 8 characters' });
    }

    const doctor = await doctorModel.findById(req.docId);
    if (!doctor) {
      return res.status(404).json({ success: false, message: 'Doctor not found' });
    }

    const isMatch = await bcrypt.compare(currentPassword, doctor.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Current password is incorrect' });
    }

    const salt = await bcrypt.genSalt(10);
    doctor.password = await bcrypt.hash(newPassword, salt);
    await doctor.save();

    res.json({ success: true, message: 'Password updated successfully' });
  } catch (error) {
    console.error('Error in changeDoctorPassword:', error.message);
    res.status(500).json({ success: false, message: error.message });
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
    res.status(500).json({ success: false, message: error.message });
  }
};

// Public API to fetch active clinic announcements
const getActiveAnnouncements = async (req, res) => {
  try {
    const announcements = await announcementModel.find({ active: true }).sort({ createdAt: -1 }).limit(5);
    res.json({ success: true, announcements });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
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
    res.status(500).json({ success: false, message: error.message });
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
      : 4.9;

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
    res.status(500).json({ success: false, message: error.message });
  }
};

export {
  doctorList,
  getClinicStats,
  getDoctorSlots,
  holdDoctorSlot,
  releaseDoctorSlot,
  getDoctorReviews,
  getActiveAnnouncements,
  loginDoctor,
  getDoctorDashboard,
  getDoctorAppointments,
  completeDoctorAppointment,
  cancelDoctorAppointment,
  getDoctorProfile,
  updateDoctorProfile,
  changeDoctorPassword,
  sendDoctorAppointmentReminder,
  addDoctorFollowUpMessage,
};
