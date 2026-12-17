import validator from 'validator';
import bcrypt from 'bcrypt';
import { signAdminToken, safeEqual } from '../utils/tokens.js';
import { sendServerError } from '../utils/httpErrors.js';
import { notifyWaitlistForFreedSlot } from '../utils/waitlist.js';
import { validateNewPassword } from '../utils/passwordReset.js';
import { localDateKey } from '../utils/reminderScheduler.js';
import { isWithinWorkingHours, normalizeTimeOff } from '../utils/scheduleHelper.js';
import { escapeRegex, readPaging, searchAppointments } from '../utils/appointmentSearch.js';
import { nextToken } from '../utils/queueService.js';
import { countVisitsDuringLeave } from './doctorController.js';
import { expireOpenCheckout } from '../utils/paymentService.js';
import { passSecondStep } from '../utils/twoFactor.js';
import { signInStaff, staffSignedIn } from './staffController.js';
import waitlistModel from '../models/waitlistModel.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import doctorModel from '../models/doctorModel.js';
import appointmentModel from '../models/appointmentModel.js';
import userModel from '../models/userModel.js';
import contactModel from '../models/contactModel.js';
import notificationModel from '../models/notificationModel.js';
import announcementModel from '../models/announcementModel.js';
import {
  sendDoctorWelcomeEmail,
  sendAppointmentCancelledEmail,
  sendAppointmentReminderEmail,
  sendEmail,
  verifyEmailConnection,
} from '../utils/emailConfig.js';
import {
  isWhatsAppCloudConfigured,
  isTwilioWhatsAppConfigured,
  getWhatsAppProviderMode,
  sendWhatsAppMessage,
  sendAppointmentCancelledWhatsApp,
  sendAppointmentReminderWhatsApp,
} from '../utils/whatsappConfig.js';

/** Parse an address sent as JSON text or an object; null when it isn't valid. */
const parseAddress = (address) => {
  try {
    const value = typeof address === 'string' ? JSON.parse(address) : address;
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
};

const isValidFee = (fees) => Number.isFinite(Number(fees)) && Number(fees) > 0;

const validDegrees = ['MBBS', 'MD', 'DO', 'BDS', 'MS', 'DNB', 'FCPS', 'PhD', 'DM'];
const uploadsDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../uploads');

const getUploadedImagePath = (image) => {
  if (!image) return null;
  const normalizedPath = image.replace(/\\/g, '/');
  if (!normalizedPath.toLowerCase().includes('/uploads/') && !normalizedPath.toLowerCase().startsWith('uploads/')) {
    return null;
  }
  return path.join(uploadsDirectory, path.basename(normalizedPath));
};

// API for adding doctor
const addDoctor = async (req, res) => {
  try {
    const { name, email, password, speciality, degree, experience, about, fees, address } = req.body;
    const imageFile = req.file;

    if (!name || !email || !password || !speciality || !degree || !experience || !about || !fees || !address || !imageFile) {
      return res.status(400).json({ success: false, message: 'Missing Details' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (!validator.isEmail(normalizedEmail)) {
      return res.status(400).json({ success: false, message: 'Please enter a valid email' });
    }

    if (password.length < 8) {
      return res.status(400).json({ success: false, message: 'Password must be at least 8 characters' });
    }

    if (!validDegrees.includes(degree)) {
      return res.status(400).json({ success: false, message: 'Invalid degree selected' });
    }

    const parsedAddress = parseAddress(address);
    if (!parsedAddress) {
      return res.status(400).json({ success: false, message: 'Invalid address format' });
    }
    if (!isValidFee(fees)) {
      return res.status(400).json({ success: false, message: 'Consultation fee must be a positive number' });
    }

    const existingDoctor = await doctorModel.findOne({ email: normalizedEmail });
    if (existingDoctor) {
      return res.status(409).json({ success: false, message: 'Email already registered' });
    }

    const imagePath = `/uploads/${path.basename(req.file.path)}`;
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const newDoctor = new doctorModel({
      name: name.trim(),
      email: normalizedEmail,
      image: imagePath,
      password: hashedPassword,
      speciality,
      degree,
      experience,
      about: about.trim(),
      fees: Number(fees),
      address: parsedAddress,
      date: Date.now(),
    });
    await newDoctor.save();

    let emailSent = false;
    if (process.env.EMAIL_USER && process.env.EMAIL_PASS) {
      emailSent = await sendDoctorWelcomeEmail(normalizedEmail, name.trim(), password);
    }

    res.status(201).json({
      success: true,
      message: emailSent
        ? 'Doctor added and welcome email sent'
        : 'Doctor added (welcome email was skipped or could not be sent)',
    });
  } catch (error) {
    console.error('Error in addDoctor:', error.message);
    sendServerError(res, error);
  }
};

// API for admin login
const loginAdmin = async (req, res) => {
  try {
    const { email, password } = req.body;
    const normalizedInputEmail = String(email || '').trim().toLowerCase();
    const configuredAdminEmail = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();

    const emailMatches = Boolean(configuredAdminEmail) && safeEqual(normalizedInputEmail, configuredAdminEmail);
    const passwordMatches = Boolean(process.env.ADMIN_PASSWORD) && safeEqual(password, process.env.ADMIN_PASSWORD);

    if (emailMatches && passwordMatches) {
      if (!(await passSecondStep(req, res, 'admin'))) return undefined;
      const token = signAdminToken(configuredAdminEmail);
      return res.json({ success: true, token, role: 'admin', name: 'Administrator' });
    }
    // Cashiers and managers use the same form with their own account.
    const staff = emailMatches ? null : await signInStaff(normalizedInputEmail, password);
    if (staff) {
      if (!(await passSecondStep(req, res, `staff:${staff.id}`))) return undefined;
      await staffSignedIn(staff.id);
      res.json({ success: true, token: staff.token, role: staff.role, name: staff.name });
    } else {
      res.status(401).json({ success: false, message: 'Invalid credentials' });
    }
  } catch (error) {
    console.error('Error in loginAdmin:', error.message);
    sendServerError(res, error);
  }
};

// API to fetch all doctors
const getDoctors = async (req, res) => {
  try {
    const doctors = await doctorModel.find({}).select('-password -tokenVersion').sort({ date: -1 });
    res.json({ success: true, doctors });
  } catch (error) {
    console.error('Error in getDoctors:', error.message);
    sendServerError(res, error);
  }
};

// API to delete a doctor
const deleteDoctor = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid doctor ID' });
    }
    const doctor = await doctorModel.findByIdAndDelete(id);
    if (!doctor) {
      return res.status(404).json({ success: false, message: 'Doctor not found' });
    }

    const imagePath = getUploadedImagePath(doctor.image);
    if (imagePath) fs.unlink(imagePath, () => {});

    // Don't leave patients with "upcoming" visits for a doctor who no longer exists.
    const upcoming = await appointmentModel.find({ docId: String(id), cancelled: false, isCompleted: false });
    if (upcoming.length > 0) {
      await appointmentModel.updateMany(
        { _id: { $in: upcoming.map((appt) => appt._id) } },
        { cancelled: true }
      );
      await notificationModel
        .insertMany(
          upcoming.map((appt) => ({
            userId: String(appt.userId),
            title: 'Appointment Cancelled by Clinic',
            message: `${doctor.name} is no longer available at Prescripto, so your ${appt.slotDate} (${appt.slotTime}) visit was cancelled. Please book with another specialist.`,
            type: 'cancel',
          }))
        )
        .catch(() => {});
      for (const appt of upcoming) {
        expireOpenCheckout(appt._id);
        sendAppointmentCancelledEmail(appt, 'cancelled by the clinic (doctor no longer available)').catch(() => {});
      }
    }
    await waitlistModel.updateMany({ docId: String(id), status: { $in: ['active', 'notified'] } }, { status: 'left' });

    res.json({
      success: true,
      message:
        upcoming.length > 0
          ? `Doctor deleted. ${upcoming.length} upcoming appointment(s) were cancelled and the patients notified.`
          : 'Doctor deleted successfully',
      cancelledAppointments: upcoming.length,
    });
  } catch (error) {
    console.error('Error in deleteDoctor:', error.message);
    sendServerError(res, error);
  }
};

// API to update a doctor
const updateDoctor = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, email, speciality, degree, experience, about, fees, address, newPassword } = req.body;
    const imageFile = req.file;

    const doctor = await doctorModel.findById(id);
    if (!doctor) {
      return res.status(404).json({ success: false, message: 'Doctor not found' });
    }

    if (!name || !email || !speciality || !degree || !experience || !about || !fees || !address) {
      return res.status(400).json({ success: false, message: 'Missing Details' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (!validator.isEmail(normalizedEmail)) {
      return res.status(400).json({ success: false, message: 'Please enter a valid email' });
    }

    if (!validDegrees.includes(degree)) {
      return res.status(400).json({ success: false, message: 'Invalid degree selected' });
    }

    const parsedAddress = parseAddress(address);
    if (!parsedAddress) {
      return res.status(400).json({ success: false, message: 'Invalid address format' });
    }
    if (!isValidFee(fees)) {
      return res.status(400).json({ success: false, message: 'Consultation fee must be a positive number' });
    }
    if (newPassword) {
      const passwordProblem = validateNewPassword(newPassword, { email: normalizedEmail, name });
      if (passwordProblem) {
        return res.status(400).json({ success: false, message: passwordProblem });
      }
    }

    const existingDoctor = await doctorModel.findOne({ email: normalizedEmail, _id: { $ne: id } });
    if (existingDoctor) {
      return res.status(409).json({ success: false, message: 'Email already registered' });
    }

    doctor.name = name.trim();
    doctor.email = normalizedEmail;
    doctor.speciality = speciality;
    doctor.degree = degree;
    doctor.experience = experience;
    doctor.about = about.trim();
    doctor.fees = Number(fees);
    doctor.address = parsedAddress;
    if (newPassword) {
      // Lets the clinic help a doctor who forgot their password; older sessions end.
      doctor.password = await bcrypt.hash(String(newPassword), await bcrypt.genSalt(10));
      doctor.tokenVersion = (doctor.tokenVersion || 0) + 1;
    }

    const oldImagePath = getUploadedImagePath(doctor.image);
    if (imageFile) doctor.image = `/uploads/${path.basename(imageFile.path)}`;

    await doctor.save();
    if (imageFile && oldImagePath && fs.existsSync(oldImagePath)) {
      fs.unlinkSync(oldImagePath);
    }

    const updatedDoctor = await doctorModel.findById(id).select('-password -tokenVersion');
    res.json({ success: true, message: 'Doctor updated successfully', doctor: updatedDoctor });
  } catch (error) {
    console.error('Error in updateDoctor:', error.message);
    sendServerError(res, error);
  }
};

// API to toggle doctor availability
const toggleAvailability = async (req, res) => {
  try {
    const { id } = req.params;
    const { available } = req.body;

    const doctor = await doctorModel.findById(id);
    if (!doctor) {
      return res.status(404).json({ success: false, message: 'Doctor not found' });
    }

    doctor.available = Boolean(available);
    await doctor.save();

    const updatedDoctor = await doctorModel.findById(id).select('-password -tokenVersion');
    res.json({ success: true, message: 'Availability updated successfully', doctor: updatedDoctor });
  } catch (error) {
    console.error('Error in toggleAvailability:', error.message);
    sendServerError(res, error);
  }
};

// Admin records when a doctor is away
const setDoctorTimeOff = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id) || !Array.isArray(req.body?.timeOff)) {
      return res.status(400).json({ success: false, message: 'Please choose valid dates' });
    }
    const timeOff = normalizeTimeOff(req.body.timeOff);
    const doctor = await doctorModel
      .findByIdAndUpdate(req.params.id, { 'schedule.timeOff': timeOff }, { returnDocument: 'after' })
      .select('-password -tokenVersion');
    if (!doctor) {
      return res.status(404).json({ success: false, message: 'Doctor not found' });
    }
    const affected = await countVisitsDuringLeave(doctor._id, timeOff);
    res.json({ success: true, message: `Leave saved for ${doctor.name}`, doctor, visitsDuringLeave: affected });
  } catch (error) {
    sendServerError(res, error);
  }
};

// API for admin dashboard analytics
const getDashboardData = async (req, res) => {
  try {
    const [
      doctors,
      patients,
      allAppointments,
      recentAppointments,
    ] = await Promise.all([
      doctorModel.find().select('name speciality available rating reviewCount'),
      userModel.countDocuments(),
      appointmentModel.find().select('docId docData amount amountPaid amountRefunded discountAmount payment isCompleted cancelled noShow'),
      appointmentModel.find().sort({ date: -1 }).limit(6),
    ]);

    let completedAppointments = 0;
    let cancelledAppointments = 0;
    let upcomingAppointments = 0;
    let missedAppointments = 0;
    let revenue = 0;
    let collected = 0;
    let outstanding = 0;
    const specialityMap = new Map();
    const doctorBookingsMap = new Map();

    for (const appt of allAppointments) {
      collected += appt.billing.held;
      if (appt.isCompleted) outstanding += appt.billing.balance;
      if (appt.cancelled) {
        cancelledAppointments += 1;
        if (appt.noShow) {
          missedAppointments += 1;
          revenue += appt.billing.held;
        }
      } else if (appt.isCompleted) {
        completedAppointments += 1;
      } else {
        upcomingAppointments += 1;
      }

      if (!appt.cancelled && (appt.payment || appt.isCompleted)) {
        revenue += appt.billing.net - appt.billing.refunded;
      }

      const spec = appt.docData?.speciality || 'Other';
      specialityMap.set(spec, (specialityMap.get(spec) || 0) + 1);

      if (appt.docId) {
        const entry = doctorBookingsMap.get(appt.docId) || {
          docId: appt.docId,
          name: appt.docData?.name || 'Doctor',
          speciality: spec,
          bookings: 0,
        };
        entry.bookings += 1;
        doctorBookingsMap.set(appt.docId, entry);
      }
    }

    const specialityBreakdown = Array.from(specialityMap.entries())
      .map(([speciality, count]) => ({ speciality, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    const topDoctors = Array.from(doctorBookingsMap.values())
      .sort((a, b) => b.bookings - a.bookings)
      .slice(0, 5);

    const ratedDoctors = doctors.filter((doc) => doc.reviewCount > 0);
    const averageRating = ratedDoctors.length
      ? Number((ratedDoctors.reduce((sum, d) => sum + (d.rating || 0), 0) / ratedDoctors.length).toFixed(1))
      : 0;

    res.json({
      success: true,
      dashboardData: {
        doctors: doctors.length,
        availableDoctors: doctors.filter((d) => d.available).length,
        patients,
        appointments: allAppointments.length,
        upcomingAppointments,
        completedAppointments,
        cancelledAppointments,
        missedAppointments,
        revenue,
        collected,
        outstanding,
        averageRating,
        specialityBreakdown,
        topDoctors,
        recentAppointments,
      },
    });
  } catch (error) {
    console.error('Error in getDashboardData:', error.message);
    sendServerError(res, error);
  }
};

const getAppointments = async (req, res) => {
  try {
    res.json({ success: true, ...(await searchAppointments(req.query)) });
  } catch (error) {
    console.error('Error in getAppointments:', error.message);
    sendServerError(res, error);
  }
};

const markAppointmentCompleted = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid appointment ID' });
    }
    // One step, so a visit cancelled at this very moment can't end up completed too.
    const appointment = await appointmentModel.findOneAndUpdate(
      { _id: req.params.id, cancelled: false, isCompleted: false },
      { isCompleted: true, completedAt: new Date() },
      { returnDocument: 'after' }
    );
    if (!appointment) {
      const existing = await appointmentModel.findById(req.params.id).select('cancelled');
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Appointment not found' });
      }
      return res.status(409).json({
        success: false,
        message: existing.cancelled ? 'Cancelled appointments cannot be completed' : 'Appointment is already completed',
      });
    }
    notificationModel
      .create({
        userId: String(appointment.userId),
        title: 'Visit Completed',
        message: `Your appointment with ${appointment.docData?.name || 'your doctor'} on ${appointment.slotDate} is marked completed. You can now leave a review.`,
        type: 'info',
      })
      .catch(() => {});
    res.json({ success: true, message: 'Appointment marked as completed' });
  } catch (error) {
    console.error('Error in markAppointmentCompleted:', error.message);
    sendServerError(res, error);
  }
};

const cancelAppointmentAdmin = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid appointment ID' });
    }
    const appointment = await appointmentModel.findOneAndUpdate(
      { _id: req.params.id, cancelled: false, isCompleted: false },
      { cancelled: true },
      { returnDocument: 'after' }
    );

    if (!appointment) {
      const existing = await appointmentModel.findById(req.params.id);
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Appointment not found' });
      }
      return res.status(409).json({
        success: false,
        message: existing.cancelled ? 'Appointment is already cancelled' : 'Completed appointments cannot be cancelled',
      });
    }

    const slotField = `slots_booked.${appointment.slotDate}`;
    await doctorModel.updateOne(
      { _id: appointment.docId },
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
    sendAppointmentCancelledEmail(appointment, 'cancelled by clinic admin').catch(() => {});
    sendAppointmentCancelledWhatsApp(appointment, 'cancelled by clinic admin').catch(() => {});
    notificationModel
      .create({
        userId: String(appointment.userId),
        title: 'Appointment Cancelled by Clinic',
        message: `Your appointment with ${appointment.docData?.name || 'your doctor'} on ${appointment.slotDate} at ${appointment.slotTime} was cancelled by the clinic.`,
        type: 'cancel',
      })
      .catch(() => {});

    res.json({ success: true, message: 'Appointment cancelled', appointment });
  } catch (error) {
    console.error('Error in cancelAppointmentAdmin:', error.message);
    sendServerError(res, error);
  }
};

// API to fetch all registered patients with appointment counts
const getPatients = async (req, res) => {
  try {
    const { page, limit, skip } = readPaging(req.query);
    const text = String(req.query.q || '').trim().slice(0, 60);
    const pattern = { $regex: escapeRegex(text), $options: 'i' };
    const filter = text ? { $or: ['name', 'email', 'phone', 'bloodGroup', 'allergies'].map((field) => ({ [field]: pattern })) } : {};
    const [patients, total] = await Promise.all([
      userModel.find(filter).select('-password -tokenVersion').sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit),
      userModel.countDocuments(filter),
    ]);
    const counts = await appointmentModel.aggregate([
        { $match: { userId: { $in: patients.map((patient) => String(patient._id)) } } },
        { $group: { _id: '$userId', total: { $sum: 1 }, completed: { $sum: { $cond: ['$isCompleted', 1, 0] } } } },
    ]);

    const countMap = new Map(counts.map((c) => [String(c._id), c]));
    const enriched = patients.map((p) => {
      const stats = countMap.get(String(p._id)) || { total: 0, completed: 0 };
      return {
        ...p.toObject(),
        totalAppointments: stats.total,
        completedAppointments: stats.completed,
      };
    });

    res.json({ success: true, patients: enriched, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
  } catch (error) {
    console.error('Error in getPatients:', error.message);
    sendServerError(res, error);
  }
};

// API to fetch contact/support messages
const getContactMessages = async (req, res) => {
  try {
    const messages = await contactModel.find({}).sort({ createdAt: -1 }).limit(100);
    res.json({ success: true, messages });
  } catch (error) {
    console.error('Error in getContactMessages:', error.message);
    sendServerError(res, error);
  }
};

// API to resolve/reopen a contact message
const updateMessageStatus = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid message ID' });
    }
    const status = req.body?.status === 'open' ? 'open' : 'resolved';
    const message = await contactModel.findByIdAndUpdate(req.params.id, { status }, { returnDocument: 'after' });
    if (!message) {
      return res.status(404).json({ success: false, message: 'Message not found' });
    }
    res.json({ success: true, message: `Inquiry marked as ${status}`, inquiry: message });
  } catch (error) {
    console.error('Error in updateMessageStatus:', error.message);
    sendServerError(res, error);
  }
};

// Admin sends an email & in-app reminder for an upcoming appointment
const sendAdminAppointmentReminder = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid appointment ID' });
    }
    const appointment = await appointmentModel.findById(req.params.id);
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
        title: 'Clinic Appointment Reminder',
        message: `Reminder: Your appointment with ${appointment.docData?.name || 'your doctor'} is on ${appointment.slotDate} at ${appointment.slotTime}.`,
        type: 'reminder',
      })
      .catch(() => {});

    if (emailResult.sent) {
      return res.json({ success: true, message: 'Email & in-app reminder sent to patient' });
    }
    return res.json({
      success: true,
      message: emailResult.skipped
        ? 'In-app reminder sent (configure SMTP in backend/.env to also deliver email)'
        : `In-app reminder sent (email failed: ${emailResult.reason})`,
    });
  } catch (error) {
    console.error('Error in sendAdminAppointmentReminder:', error.message);
    sendServerError(res, error);
  }
};

// Admin communications health check (Email SMTP + WhatsApp)
const getCommunicationsStatus = async (req, res) => {
  try {
    const emailStatus = await verifyEmailConnection();
    res.json({
      success: true,
      email: emailStatus,
      whatsapp: {
        providerMode: getWhatsAppProviderMode(),
        cloudApiConfigured: isWhatsAppCloudConfigured(),
        twilioConfigured: isTwilioWhatsAppConfigured(),
        directLinksReady: true,
      },
    });
  } catch (error) {
    sendServerError(res, error);
  }
};

// Admin test WhatsApp message endpoint
const sendTestWhatsApp = async (req, res) => {
  try {
    const { to, message } = req.body;
    const text =
      String(message || '').trim() ||
      '*PRESCRIPTO HEALTHCARE*\n_WhatsApp Connection Test_\n━━━━━━━━━━━━━━━━━━━━━━━━\nYour Prescripto WhatsApp messaging is configured and ready!';
    const result = await sendWhatsAppMessage(to, text);
    if (!result.phone) {
      return res.status(400).json({ success: false, message: 'Please enter a valid WhatsApp phone number' });
    }
    res.json({
      success: true,
      sentViaApi: result.sent,
      mode: result.mode,
      deepLink: result.deepLink,
      message: result.sent
        ? `WhatsApp message delivered via ${result.mode} to +${result.phone}`
        : `Formatted WhatsApp link ready for +${result.phone} (add Meta Cloud API or Twilio keys in backend/.env for automatic background delivery)`,
    });
  } catch (error) {
    sendServerError(res, error);
  }
};

// Admin test email endpoint
const sendTestEmail = async (req, res) => {
  try {
    const { to } = req.body;
    if (!to || !validator.isEmail(String(to).trim())) {
      return res.status(400).json({ success: false, message: 'Please enter a valid recipient email' });
    }

    const result = await sendEmail({
      to: String(to).trim(),
      subject: 'Prescripto Email Configuration Test',
      title: 'SMTP Connection Verified',
      bodyHtml:
        '<p>This is a test email from your <strong>Prescripto Admin Portal</strong>. Your email notifications (booking confirmations, prescriptions, and reminders) are working properly!</p>',
    });

    if (!result.sent) {
      return res.status(result.skipped ? 400 : 502).json({
        success: false,
        message: result.skipped
          ? 'SMTP credentials (EMAIL_USER & EMAIL_PASS) are not configured in backend/.env'
          : `Failed to send test email: ${result.reason}`,
      });
    }

    res.json({ success: true, message: `Test email sent to ${String(to).trim()}` });
  } catch (error) {
    sendServerError(res, error);
  }
};

// Admin Clinic Announcements Management
const getAnnouncementsAdmin = async (req, res) => {
  try {
    const announcements = await announcementModel.find({}).sort({ createdAt: -1 }).limit(50);
    res.json({ success: true, announcements });
  } catch (error) {
    sendServerError(res, error);
  }
};

const createAnnouncement = async (req, res) => {
  try {
    const { title, message, type = 'info' } = req.body;
    if (!title?.trim() || !message?.trim()) {
      return res.status(400).json({ success: false, message: 'Title and message are required' });
    }
    const announcement = await announcementModel.create({
      title: title.trim().slice(0, 120),
      message: message.trim().slice(0, 400),
      type: ['info', 'offer', 'alert'].includes(type) ? type : 'info',
      active: true,
    });
    res.status(201).json({ success: true, message: 'Announcement published', announcement });
  } catch (error) {
    sendServerError(res, error);
  }
};

const toggleAnnouncement = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid announcement ID' });
    }
    const existing = await announcementModel.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Announcement not found' });
    }
    existing.active = !existing.active;
    await existing.save();
    res.json({
      success: true,
      message: existing.active ? 'Announcement activated' : 'Announcement paused',
      announcement: existing,
    });
  } catch (error) {
    sendServerError(res, error);
  }
};

const deleteAnnouncement = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid announcement ID' });
    }
    await announcementModel.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: 'Announcement deleted' });
  } catch (error) {
    sendServerError(res, error);
  }
};

// Flexible Provider Coverage: handle doctor call-out / hospital rounds
const triggerProviderCoverage = async (req, res) => {
  try {
    const { id } = req.params;
    const { mode = 'auto_reassign', reason = 'Doctor covering hospital rounds', markUnavailable = true } = req.body;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid doctor ID' });
    }

    const originalDoc = await doctorModel.findById(id).select('-password -tokenVersion');
    if (!originalDoc) {
      return res.status(404).json({ success: false, message: 'Doctor not found' });
    }

    if (markUnavailable) {
      originalDoc.available = false;
      await originalDoc.save();
    }

    // Past visits that were never closed out don't need a covering doctor.
    const upcoming = await appointmentModel
      .find({
        docId: String(id),
        cancelled: false,
        isCompleted: false,
        slotDate: { $gte: localDateKey(new Date()) },
      })
      .sort({ slotDate: 1, slotTime: 1 });

    if (upcoming.length === 0) {
      return res.json({
        success: true,
        message: `${originalDoc.name}${markUnavailable ? ' marked unavailable.' : ':'} No upcoming appointments were affected.`,
        affectedCount: 0,
        reassignedCount: 0,
        flaggedCount: 0,
      });
    }

    // Highest-rated colleagues first; each visit goes to the first one who is
    // actually working at that time and still has the slot free.
    const candidates =
      mode === 'auto_reassign'
        ? await doctorModel
            .find({ _id: { $ne: id }, speciality: originalDoc.speciality, available: true })
            .sort({ rating: -1 })
            .select('-password -tokenVersion')
        : [];
    const coveringNames = new Set();

    let reassignedCount = 0;
    let flaggedCount = 0;

    for (const appt of upcoming) {
      const slotField = `slots_booked.${appt.slotDate}`;
      let reassigned = false;
      for (const coveringDoc of candidates) {
        if (!isWithinWorkingHours(appt.slotDate, appt.slotTime, coveringDoc.schedule)) continue;
        const claimed = await doctorModel.findOneAndUpdate(
          { _id: coveringDoc._id, [slotField]: { $ne: appt.slotTime } },
          { $addToSet: { [slotField]: appt.slotTime } },
          { returnDocument: 'after' }
        );
        if (claimed) {
          await doctorModel.updateOne({ _id: originalDoc._id }, { $pull: { [slotField]: appt.slotTime } });
          const snapshot = coveringDoc.toObject();
          delete snapshot.slots_booked;
          appt.docId = String(coveringDoc._id);
          appt.docData = snapshot;
          appt.coverageStatus = 'reassigned';
          appt.reassignedFromDocName = originalDoc.name;
          // Tokens belong to one doctor's line, so join the end of the new one.
          if (appt.queueStatus) appt.tokenNo = await nextToken(appt.docId, appt.slotDate);
          await appt.save();
          reassignedCount += 1;
          reassigned = true;
          coveringNames.add(coveringDoc.name);

          notificationModel
            .create({
              userId: String(appt.userId),
              title: 'Covering Doctor Assigned',
              message: `${originalDoc.name} is unavailable (${reason}). Your ${appt.slotDate} ${appt.slotTime} slot is now covered by ${coveringDoc.name}.`,
              type: 'reschedule',
            })
            .catch(() => {});
          break;
        }
      }
      if (reassigned) continue;

      appt.coverageStatus = 'flagged_for_coverage';
      await appt.save();
      flaggedCount += 1;
      notificationModel
        .create({
          userId: String(appt.userId),
          title: 'Schedule Coverage Alert',
          message: `${originalDoc.name} is temporarily unavailable (${reason}). Our clinic desk is coordinating coverage for your ${appt.slotDate} visit.`,
          type: 'reminder',
        })
        .catch(() => {});
    }

    res.json({
      success: true,
      message:
        reassignedCount > 0
          ? `Coverage updated: ${reassignedCount} reassigned to ${[...coveringNames].join(', ')}, ${flaggedCount} flagged.`
          : `Coverage updated: ${flaggedCount} upcoming appointment(s) flagged for coverage.`,
      affectedCount: upcoming.length,
      reassignedCount,
      flaggedCount,
      coveringDoctorName: [...coveringNames].join(', ') || null,
    });
  } catch (error) {
    console.error('Error in triggerProviderCoverage:', error.message);
    sendServerError(res, error);
  }
};

export {
  setDoctorTimeOff,
  addDoctor,
  loginAdmin,
  getDoctors,
  deleteDoctor,
  updateDoctor,
  toggleAvailability,
  getDashboardData,
  getAppointments,
  markAppointmentCompleted,
  cancelAppointmentAdmin,
  getPatients,
  getContactMessages,
  updateMessageStatus,
  sendAdminAppointmentReminder,
  getCommunicationsStatus,
  sendTestEmail,
  sendTestWhatsApp,
  getAnnouncementsAdmin,
  createAnnouncement,
  toggleAnnouncement,
  deleteAnnouncement,
  triggerProviderCoverage,
};
