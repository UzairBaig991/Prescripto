import validator from 'validator';
import bcrypt from 'bcrypt';
import { signRoleToken } from '../utils/tokens.js';
import { sendServerError } from '../utils/httpErrors.js';
import { validateNewPassword } from '../utils/passwordReset.js';
import { notifyWaitlistForFreedSlot, markWaitlistBooked } from '../utils/waitlist.js';
import mongoose from 'mongoose';
import userModel from '../models/userModel.js';
import doctorModel from '../models/doctorModel.js';
import appointmentModel from '../models/appointmentModel.js';
import reviewModel from '../models/reviewModel.js';
import contactModel from '../models/contactModel.js';
import notificationModel from '../models/notificationModel.js';
import vitalModel from '../models/vitalModel.js';
import medicationModel from '../models/medicationModel.js';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { isSlotValidForSchedule, computeDualPhaseTiming, normalizeSchedule } from '../utils/scheduleHelper.js';
import { isSlotLockedByOther, releaseSlot } from '../utils/slotLockManager.js';
import {
  sendPatientWelcomeEmail,
  sendAppointmentConfirmationEmail,
  sendAppointmentRescheduledEmail,
  sendAppointmentCancelledEmail,
  sendContactReceivedEmail,
  sendPasswordChangedEmail,
} from '../utils/emailConfig.js';
import {
  sendAppointmentConfirmationWhatsApp,
  sendAppointmentRescheduledWhatsApp,
  sendAppointmentCancelledWhatsApp,
} from '../utils/whatsappConfig.js';

const uploadsDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../uploads');

const SAME_TIME_MESSAGE = 'You already have an appointment at this date and time. Please choose another time.';

/** A patient can't be in two consultations at once. */
const hasVisitAtSameTime = (userId, slotDate, slotTime, excludeId = null) =>
  appointmentModel.exists({
    userId: String(userId),
    slotDate,
    slotTime,
    cancelled: false,
    isCompleted: false,
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
  });

/** Split a slot into the nurse-intake and doctor phases shown on receipts. */
const visitTimingFor = (slotTime, schedule) => {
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

/** Remove a replaced profile photo from disk. Only touches files inside /uploads. */
const removeUploadedImage = (image) => {
  if (!String(image || '').startsWith('/uploads/')) return;
  fs.unlink(path.join(uploadsDirectory, path.basename(image)), () => {});
};

const createNotification = async (userId, title, message, type = 'info') => {
  try {
    if (!userId) return;
    await notificationModel.create({ userId: String(userId), title, message, type });
  } catch (err) {
    console.error('Notification create failed:', err.message);
  }
};

// API to register user
const registerUser = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !password || !email) {
      return res.status(400).json({ success: false, message: 'Missing Details' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (!validator.isEmail(normalizedEmail)) {
      return res.status(400).json({ success: false, message: 'Please enter a valid email' });
    }

    const passwordProblem = validateNewPassword(password, { email: normalizedEmail, name });
    if (passwordProblem) {
      return res.status(400).json({ success: false, message: passwordProblem });
    }

    const existingUser = await userModel.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(409).json({ success: false, message: 'An account with this email already exists' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const newUser = new userModel({
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
    });
    const user = await newUser.save();

    const token = signRoleToken({ id: String(user._id), tv: user.tokenVersion || 0 }, 'user');
    sendPatientWelcomeEmail(user.email, user.name).catch(() => {});
    createNotification(
      user._id,
      'Welcome to Prescripto',
      'Your account is ready. Complete your medical profile for safer consultations.',
      'info'
    );
    res.status(201).json({ success: true, token });
  } catch (error) {
    console.error('Error in registerUser:', error.message);
    sendServerError(res, error);
  }
};

// API for user login
const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required' });
    }

    const user = await userModel.findOne({ email: email.trim().toLowerCase() });
    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    const token = signRoleToken({ id: String(user._id), tv: user.tokenVersion || 0 }, 'user');
    res.json({ success: true, token });
  } catch (error) {
    console.error('Error in loginUser:', error.message);
    sendServerError(res, error);
  }
};

// API to get user profile data
const getProfile = async (req, res) => {
  try {
    const userData = await userModel.findById(req.userId).select('-password');
    if (!userData) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    res.json({ success: true, userData });
  } catch (error) {
    console.error('Error in getProfile:', error.message);
    sendServerError(res, error);
  }
};

// API to update user profile
const updateProfile = async (req, res) => {
  try {
    const user = await userModel.findById(req.userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const { name, phone, address, dob, gender, bloodGroup, allergies, chronicConditions, emergencyContact } = req.body;
    const imageFile = req.file;

    let parsedAddress = user.address;
    if (address) {
      try {
        parsedAddress = typeof address === 'string' ? JSON.parse(address) : address;
      } catch {
        return res.status(400).json({ success: false, message: 'Invalid address format' });
      }
    }

    let parsedEmergencyContact = user.emergencyContact || { name: '', phone: '' };
    if (emergencyContact) {
      try {
        parsedEmergencyContact =
          typeof emergencyContact === 'string' ? JSON.parse(emergencyContact) : emergencyContact;
      } catch {
        return res.status(400).json({ success: false, message: 'Invalid emergency contact format' });
      }
    }

    const updatedData = {
      name: String(name || '').trim().slice(0, 100) || user.name,
      phone: phone !== undefined ? String(phone).trim().slice(0, 30) : user.phone,
      address: parsedAddress,
      dob: dob ?? user.dob,
      gender: gender || user.gender,
      bloodGroup: bloodGroup !== undefined ? String(bloodGroup).trim() : user.bloodGroup,
      allergies: allergies !== undefined ? String(allergies).trim().slice(0, 400) : user.allergies,
      chronicConditions:
        chronicConditions !== undefined
          ? String(chronicConditions).trim().slice(0, 400)
          : user.chronicConditions,
      emergencyContact: parsedEmergencyContact,
      image: imageFile ? `/uploads/${imageFile.filename}` : user.image,
    };

    const updatedUser = await userModel
      .findByIdAndUpdate(req.userId, updatedData, { new: true })
      .select('-password');

    if (imageFile) removeUploadedImage(user.image);

    res.json({
      success: true,
      message: 'Profile Updated',
      userData: updatedUser,
    });
  } catch (error) {
    console.error('Error in updateProfile:', error.message);
    sendServerError(res, error);
  }
};

// API to book appointment
const bookAppointment = async (req, res) => {
  try {
    const {
      docId,
      slotDate,
      slotTime,
      reason = '',
      whatsappNumber = '',
      patientEmail = '',
      patientName = '',
      consultationType = 'in-person',
      triageScore = 0,
      priorityLevel = 'routine',
      preVisitIntake = {},
    } = req.body;
    const normalizedType = consultationType === 'video' ? 'video' : 'in-person';

    if (!mongoose.Types.ObjectId.isValid(docId)) {
      return res.status(400).json({ success: false, message: 'Invalid doctor' });
    }

    if (isSlotLockedByOther(docId, slotDate, slotTime, req.userId)) {
      return res.status(409).json({
        success: false,
        message: 'Another patient is currently completing a booking for this slot. Please choose another time.',
      });
    }

    const confirmationEmail = String(patientEmail || '').trim().toLowerCase();
    if (confirmationEmail && !validator.isEmail(confirmationEmail)) {
      return res.status(400).json({ success: false, message: 'Please enter a valid confirmation email address' });
    }

    const doctorRecord = await doctorModel.findById(docId).select('available schedule');
    if (!doctorRecord) {
      return res.status(404).json({ success: false, message: 'Doctor not found' });
    }
    if (!isSlotValidForSchedule(slotDate, slotTime, doctorRecord.schedule)) {
      return res.status(400).json({ success: false, message: 'Please select a valid appointment slot' });
    }

    const userData = await userModel.findById(req.userId).select('-password');
    if (!userData) {
      return res.status(401).json({ success: false, message: 'User not found' });
    }

    if (await hasVisitAtSameTime(req.userId, slotDate, slotTime)) {
      return res.status(409).json({ success: false, message: SAME_TIME_MESSAGE });
    }

    const slotField = `slots_booked.${slotDate}`;
    const docData = await doctorModel
      .findOneAndUpdate(
        { _id: docId, available: true, [slotField]: { $ne: slotTime } },
        { $addToSet: { [slotField]: slotTime } },
        { new: true }
      )
      .select('-password');

    if (!docData) {
      const doctor = await doctorModel.findById(docId).select('available');
      if (!doctor) {
        return res.status(404).json({ success: false, message: 'Doctor not found' });
      }
      return res.status(409).json({
        success: false,
        message: doctor.available ? 'This appointment slot is no longer available' : 'Doctor not available',
      });
    }

    const doctorSnapshot = docData.toObject();
    delete doctorSnapshot.slots_booked;
    delete doctorSnapshot.tokenVersion;

    const meetingLink =
      normalizedType === 'video'
        ? `https://meet.jit.si/Prescripto-${crypto.randomBytes(6).toString('hex')}`
        : '';

    const effectiveName = String(patientName || '').trim() || userData.name;
    const effectiveEmail = confirmationEmail || userData.email;
    const effectivePhone = String(whatsappNumber || '').trim() || userData.phone || '';

    const patientSnapshot = {
      ...userData.toObject(),
      name: effectiveName,
      email: effectiveEmail,
      phone: effectivePhone,
    };

    delete patientSnapshot.tokenVersion;
    delete patientSnapshot.favorites;

    const visitTiming = visitTimingFor(slotTime, doctorRecord.schedule);

    const allowedPayments = ['clinic_pay', 'upfront_express', 'insurance'];
    const preferredPaymentMethod = allowedPayments.includes(preVisitIntake?.preferredPaymentMethod)
      ? preVisitIntake.preferredPaymentMethod
      : 'clinic_pay';
    const intakeCompleted = Boolean(
      preVisitIntake?.currentMedications ||
        preVisitIntake?.insuranceProvider ||
        preferredPaymentMethod !== 'clinic_pay' ||
        reason
    );

    const safePriority = ['routine', 'priority', 'urgent'].includes(priorityLevel)
      ? priorityLevel
      : 'routine';
    const safeScore = Math.min(100, Math.max(0, Number(triageScore) || 0));

    let savedAppointment;
    let bookingRef;
    try {
      bookingRef = await createBookingRef(slotDate);
      const newAppointment = new appointmentModel({
        bookingRef,
        userId: req.userId,
        docId,
        userData: patientSnapshot,
        docData: doctorSnapshot,
        amount: docData.fees,
        // A payment *preference* is not a payment: the clinic marks it paid on receipt.
        payment: false,
        slotTime,
        slotDate,
        consultationType: normalizedType,
        meetingLink,
        triageScore: safeScore,
        priorityLevel: safePriority,
        visitTiming,
        preVisitIntake: {
          currentMedications: String(preVisitIntake?.currentMedications || '').trim().slice(0, 400),
          preferredPaymentMethod,
          insuranceProvider: String(preVisitIntake?.insuranceProvider || '').trim().slice(0, 120),
          intakeCompleted,
        },
        reason: String(reason || '').trim().slice(0, 500),
        date: Date.now(),
      });
      savedAppointment = await newAppointment.save();
      releaseSlot(docId, slotDate, slotTime, req.userId);
    } catch (error) {
      await doctorModel.updateOne({ _id: docId }, { $pull: { [slotField]: slotTime } });
      throw error;
    }

    const [emailResult, waResult] = await Promise.all([
      sendAppointmentConfirmationEmail(savedAppointment).catch((err) => ({
        sent: false,
        skipped: false,
        reason: err.message,
      })),
      sendAppointmentConfirmationWhatsApp(savedAppointment).catch(() => ({
        sent: false,
        mode: 'direct_link',
        deepLink: '',
      })),
    ]);

    markWaitlistBooked({ userId: req.userId, docId, slotDate });
    createNotification(
      req.userId,
      `Appointment Booked (${bookingRef})`,
      `Confirmed with ${docData.name} on ${slotDate} at ${slotTime}.`,
      'booking'
    );

    res.status(201).json({
      success: true,
      message: 'Appointment booked',
      appointment: savedAppointment,
      bookingRef,
      emailSent: Boolean(emailResult?.sent),
      emailRecipient: effectiveEmail,
      whatsappLink: waResult?.deepLink || '',
      whatsappAutoSent: Boolean(waResult?.sent),
    });
  } catch (error) {
    console.error('Error in bookAppointment:', error.message);
    sendServerError(res, error);
  }
};

// API to get all user's appointments (including completed & cancelled history)
const getUserAppointments = async (req, res) => {
  try {
    const appointments = await appointmentModel
      .find({ userId: req.userId })
      .sort({ date: -1 });
    res.json({ success: true, appointments });
  } catch (error) {
    console.error('Error in getUserAppointments:', error.message);
    sendServerError(res, error);
  }
};

// API to reschedule an upcoming appointment
const rescheduleAppointment = async (req, res) => {
  try {
    const { appointmentId, slotDate, slotTime } = req.body;
    if (!mongoose.Types.ObjectId.isValid(appointmentId)) {
      return res.status(400).json({ success: false, message: 'Invalid appointment' });
    }

    const appointment = await appointmentModel.findById(appointmentId);
    if (!appointment) {
      return res.status(404).json({ success: false, message: 'Appointment not found' });
    }
    if (appointment.userId !== req.userId) {
      return res.status(403).json({ success: false, message: 'You cannot reschedule this appointment' });
    }
    if (appointment.cancelled || appointment.isCompleted) {
      return res.status(409).json({ success: false, message: 'Only upcoming appointments can be rescheduled' });
    }
    const doctorForReschedule = await doctorModel.findById(appointment.docId).select('schedule');
    if (!isSlotValidForSchedule(slotDate, slotTime, doctorForReschedule?.schedule)) {
      return res.status(400).json({ success: false, message: 'Please select a valid appointment slot for this doctor' });
    }
    if (appointment.slotDate === slotDate && appointment.slotTime === slotTime) {
      return res.status(400).json({ success: false, message: 'Please choose a different date or time' });
    }

    if (isSlotLockedByOther(appointment.docId, slotDate, slotTime, req.userId)) {
      return res.status(409).json({
        success: false,
        message: 'Another patient is currently completing a booking for this slot. Please choose another time.',
      });
    }
    if (await hasVisitAtSameTime(req.userId, slotDate, slotTime, appointment._id)) {
      return res.status(409).json({ success: false, message: SAME_TIME_MESSAGE });
    }

    const newSlotField = `slots_booked.${slotDate}`;
    const reserved = await doctorModel.findOneAndUpdate(
      { _id: appointment.docId, available: true, [newSlotField]: { $ne: slotTime } },
      { $addToSet: { [newSlotField]: slotTime } },
      { new: true }
    );

    if (!reserved) {
      return res.status(409).json({ success: false, message: 'Selected slot is unavailable' });
    }

    const oldSlotDate = appointment.slotDate;
    const oldSlotTime = appointment.slotTime;
    const undoReservation = () =>
      doctorModel.updateOne({ _id: appointment.docId }, { $pull: { [newSlotField]: slotTime } });

    // Only move the visit if nothing changed meanwhile (cancelled, completed or
    // moved in another tab); otherwise give the new slot straight back.
    let moved;
    try {
      moved = await appointmentModel.findOneAndUpdate(
        { _id: appointment._id, cancelled: false, isCompleted: false, slotDate: oldSlotDate, slotTime: oldSlotTime },
        {
          slotDate,
          slotTime,
          reminderSentAt: null,
          visitTiming: visitTimingFor(slotTime, doctorForReschedule?.schedule),
        },
        { new: true }
      );
    } catch (error) {
      await undoReservation();
      throw error;
    }
    if (!moved) {
      await undoReservation();
      return res.status(409).json({ success: false, message: 'This appointment was just changed. Please refresh and try again.' });
    }

    const oldSlotField = `slots_booked.${oldSlotDate}`;
    await doctorModel.updateOne(
      { _id: appointment.docId },
      { $pull: { [oldSlotField]: oldSlotTime } }
    );

    notifyWaitlistForFreedSlot({
      docId: appointment.docId,
      slotDate: oldSlotDate,
      slotTime: oldSlotTime,
      docName: appointment.docData?.name,
      excludeUserId: req.userId,
    });
    sendAppointmentRescheduledEmail(moved, oldSlotDate, oldSlotTime).catch(() => {});
    sendAppointmentRescheduledWhatsApp(moved, oldSlotDate, oldSlotTime).catch(() => {});
    createNotification(
      req.userId,
      'Appointment Rescheduled',
      `Your visit with ${appointment.docData?.name || 'your doctor'} moved to ${slotDate} at ${slotTime}.`,
      'reschedule'
    );

    res.json({ success: true, message: 'Appointment rescheduled', appointment: moved });
  } catch (error) {
    console.error('Error in rescheduleAppointment:', error.message);
    sendServerError(res, error);
  }
};

// API to cancel appointment
const cancelAppointment = async (req, res) => {
  try {
    const { appointmentId } = req.body;
    if (!mongoose.Types.ObjectId.isValid(appointmentId)) {
      return res.status(400).json({ success: false, message: 'Invalid appointment' });
    }
    const appointment = await appointmentModel.findOneAndUpdate(
      { _id: appointmentId, userId: req.userId, cancelled: false, isCompleted: false },
      { cancelled: true },
      { new: true }
    );

    if (!appointment) {
      const existingAppointment = await appointmentModel
        .findById(appointmentId)
        .select('userId cancelled isCompleted');
      if (!existingAppointment) {
        return res.status(404).json({ success: false, message: 'Appointment not found' });
      }
      if (existingAppointment.userId !== req.userId) {
        return res.status(403).json({ success: false, message: 'You cannot cancel this appointment' });
      }
      return res.status(409).json({
        success: false,
        message: existingAppointment.cancelled
          ? 'Appointment already cancelled'
          : 'Completed appointments cannot be cancelled',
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
      excludeUserId: req.userId,
    });
    sendAppointmentCancelledEmail(appointment, 'cancelled by you').catch(() => {});
    sendAppointmentCancelledWhatsApp(appointment, 'cancelled by you').catch(() => {});
    createNotification(
      req.userId,
      'Appointment Cancelled',
      `Your visit with ${appointment.docData?.name || 'your doctor'} on ${appointment.slotDate} was cancelled.`,
      'cancel'
    );

    res.json({ success: true, message: 'Appointment cancelled successfully' });
  } catch (error) {
    console.error('Error in cancelAppointment:', error.message);
    sendServerError(res, error);
  }
};

// API to submit or update a review for a doctor
const submitReview = async (req, res) => {
  try {
    const { docId, rating, comment = '' } = req.body;
    const numericRating = Number(rating);

    if (!mongoose.Types.ObjectId.isValid(docId)) {
      return res.status(400).json({ success: false, message: 'Invalid doctor' });
    }
    if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
      return res.status(400).json({ success: false, message: 'Rating must be between 1 and 5' });
    }

    const [doctor, user] = await Promise.all([
      doctorModel.findById(docId),
      userModel.findById(req.userId).select('name'),
    ]);

    if (!doctor) {
      return res.status(404).json({ success: false, message: 'Doctor not found' });
    }
    if (!user) {
      return res.status(401).json({ success: false, message: 'User not found' });
    }

    // Only patients who actually completed a visit with this doctor may rate them.
    const hasCompletedVisit = await appointmentModel.exists({
      userId: String(req.userId),
      docId: String(docId),
      isCompleted: true,
      cancelled: false,
    });
    if (!hasCompletedVisit) {
      return res.status(403).json({
        success: false,
        message: 'You can review this doctor after completing a visit with them.',
      });
    }

    const review = await reviewModel.findOneAndUpdate(
      { doctorId: docId, userId: req.userId },
      {
        doctorId: docId,
        userId: req.userId,
        userName: user.name,
        rating: numericRating,
        comment: String(comment).trim().slice(0, 600),
        verifiedVisit: true,
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    const stats = await reviewModel.aggregate([
      { $match: { doctorId: new mongoose.Types.ObjectId(docId) } },
      { $group: { _id: '$doctorId', avgRating: { $avg: '$rating' }, count: { $sum: 1 } } },
    ]);

    const avgRating = stats[0] ? Number(stats[0].avgRating.toFixed(1)) : 0;
    const reviewCount = stats[0] ? stats[0].count : 0;

    await doctorModel.findByIdAndUpdate(docId, { rating: avgRating, reviewCount });

    res.json({
      success: true,
      message: 'Review saved',
      review,
      rating: avgRating,
      reviewCount,
    });
  } catch (error) {
    console.error('Error in submitReview:', error.message);
    sendServerError(res, error);
  }
};

// Toggle favorite/saved doctor
const toggleFavoriteDoctor = async (req, res) => {
  try {
    const { docId } = req.body;
    if (!mongoose.Types.ObjectId.isValid(docId)) {
      return res.status(400).json({ success: false, message: 'Invalid doctor ID' });
    }

    const user = await userModel.findById(req.userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const currentFavorites = (user.favorites || []).map((id) => String(id));
    const alreadySaved = currentFavorites.includes(docId);

    const updatedUser = await userModel
      .findByIdAndUpdate(
        req.userId,
        alreadySaved ? { $pull: { favorites: docId } } : { $addToSet: { favorites: docId } },
        { new: true }
      )
      .select('favorites');

    res.json({
      success: true,
      saved: !alreadySaved,
      favorites: (updatedUser?.favorites || []).map((id) => String(id)),
      message: alreadySaved ? 'Removed from saved doctors' : 'Added to saved doctors',
    });
  } catch (error) {
    console.error('Error in toggleFavoriteDoctor:', error.message);
    sendServerError(res, error);
  }
};

// Patient password change
const changeUserPassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, message: 'Current and new password are required' });
    }
    const user = await userModel.findById(req.userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const passwordProblem = validateNewPassword(newPassword, { email: user.email, name: user.name });
    if (passwordProblem) {
      return res.status(400).json({ success: false, message: passwordProblem });
    }

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res.status(400).json({ success: false, message: 'Current password is incorrect' });
    }

    if (await bcrypt.compare(newPassword, user.password)) {
      return res.status(400).json({ success: false, message: 'Choose a password different from your current one' });
    }

    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(newPassword, salt);
    // Revoke every other session; this device receives a fresh token below.
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();

    sendPasswordChangedEmail(user.email, user.name).catch(() => {});
    res.json({
      success: true,
      message: 'Password updated. Other devices have been signed out.',
      token: signRoleToken({ id: String(user._id), tv: user.tokenVersion }, 'user'),
    });
  } catch (error) {
    console.error('Error in changeUserPassword:', error.message);
    sendServerError(res, error);
  }
};

// Public contact / support form submission
const submitContactMessage = async (req, res) => {
  try {
    const { name, email, subject, message } = req.body;
    if (!name?.trim() || !email?.trim() || !subject?.trim() || !message?.trim()) {
      return res.status(400).json({ success: false, message: 'All fields are required' });
    }
    if (!validator.isEmail(email.trim())) {
      return res.status(400).json({ success: false, message: 'Please enter a valid email address' });
    }

    await contactModel.create({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      subject: subject.trim(),
      message: message.trim(),
    });

    sendContactReceivedEmail({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      subject: subject.trim(),
    }).catch(() => {});

    res.status(201).json({ success: true, message: 'Your message has been sent. Our team will respond shortly.' });
  } catch (error) {
    console.error('Error in submitContactMessage:', error.message);
    sendServerError(res, error);
  }
};

// In-app notifications for logged-in patient
const getUserNotifications = async (req, res) => {
  try {
    const notifications = await notificationModel
      .find({ userId: String(req.userId) })
      .sort({ createdAt: -1 })
      .limit(20);
    res.json({ success: true, notifications });
  } catch (error) {
    console.error('Error in getUserNotifications:', error.message);
    sendServerError(res, error);
  }
};

const markNotificationsRead = async (req, res) => {
  try {
    await notificationModel.updateMany({ userId: String(req.userId), read: false }, { read: true });
    res.json({ success: true, message: 'Notifications marked as read' });
  } catch (error) {
    console.error('Error in markNotificationsRead:', error.message);
    sendServerError(res, error);
  }
};

// Patient Health Vitals Log APIs
const getUserVitals = async (req, res) => {
  try {
    const vitals = await vitalModel
      .find({ userId: String(req.userId) })
      .sort({ recordedAt: -1 })
      .limit(30);
    res.json({ success: true, vitals });
  } catch (error) {
    console.error('Error in getUserVitals:', error.message);
    sendServerError(res, error);
  }
};

const addUserVital = async (req, res) => {
  try {
    const { systolic, diastolic, heartRate, bloodSugar, weightKg, notes = '' } = req.body;
    const toOptNum = (v) => (v === '' || v === null || v === undefined ? null : Number(v));

    const entry = {
      userId: String(req.userId),
      systolic: toOptNum(systolic),
      diastolic: toOptNum(diastolic),
      heartRate: toOptNum(heartRate),
      bloodSugar: toOptNum(bloodSugar),
      weightKg: toOptNum(weightKg),
      notes: String(notes || '').trim().slice(0, 300),
      recordedAt: new Date(),
    };

    const hasAnyMetric = [entry.systolic, entry.diastolic, entry.heartRate, entry.bloodSugar, entry.weightKg].some(
      (v) => v !== null && !Number.isNaN(v)
    );
    if (!hasAnyMetric) {
      return res.status(400).json({ success: false, message: 'Please enter at least one health measurement' });
    }

    const vital = await vitalModel.create(entry);
    res.status(201).json({ success: true, message: 'Vitals recorded', vital });
  } catch (error) {
    console.error('Error in addUserVital:', error.message);
    sendServerError(res, error);
  }
};

const deleteUserVital = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid vital ID' });
    }
    const deleted = await vitalModel.findOneAndDelete({
      _id: req.params.id,
      userId: String(req.userId),
    });
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Record not found' });
    }
    res.json({ success: true, message: 'Record deleted' });
  } catch (error) {
    console.error('Error in deleteUserVital:', error.message);
    sendServerError(res, error);
  }
};

// Patient Medication & Pill Tracker APIs
const getUserMedications = async (req, res) => {
  try {
    const medications = await medicationModel
      .find({ userId: String(req.userId) })
      .sort({ createdAt: -1 })
      .limit(50);
    res.json({ success: true, medications });
  } catch (error) {
    console.error('Error in getUserMedications:', error.message);
    sendServerError(res, error);
  }
};

const addUserMedication = async (req, res) => {
  try {
    const { name, dosage = '', frequency = 'Once daily', notes = '' } = req.body;
    if (!name?.trim()) {
      return res.status(400).json({ success: false, message: 'Medication name is required' });
    }
    const medication = await medicationModel.create({
      userId: String(req.userId),
      name: name.trim().slice(0, 140),
      dosage: String(dosage).trim().slice(0, 80),
      frequency,
      notes: String(notes).trim().slice(0, 300),
    });
    res.status(201).json({ success: true, message: 'Medication added to tracker', medication });
  } catch (error) {
    console.error('Error in addUserMedication:', error.message);
    sendServerError(res, error);
  }
};

const toggleMedicationTakenToday = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid medication ID' });
    }
    const todayKey =
      typeof req.body?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.date)
        ? req.body.date
        : new Date().toISOString().slice(0, 10);

    const med = await medicationModel.findOne({ _id: req.params.id, userId: String(req.userId) });
    if (!med) {
      return res.status(404).json({ success: false, message: 'Medication not found' });
    }

    const alreadyTaken = (med.takenDates || []).includes(todayKey);
    const updated = await medicationModel.findByIdAndUpdate(
      med._id,
      alreadyTaken ? { $pull: { takenDates: todayKey } } : { $addToSet: { takenDates: todayKey } },
      { new: true }
    );

    res.json({
      success: true,
      taken: !alreadyTaken,
      medication: updated,
    });
  } catch (error) {
    console.error('Error in toggleMedicationTakenToday:', error.message);
    sendServerError(res, error);
  }
};

const deleteUserMedication = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid medication ID' });
    }
    const deleted = await medicationModel.findOneAndDelete({
      _id: req.params.id,
      userId: String(req.userId),
    });
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Medication not found' });
    }
    res.json({ success: true, message: 'Medication removed' });
  } catch (error) {
    console.error('Error in deleteUserMedication:', error.message);
    sendServerError(res, error);
  }
};

// Seamless care handoff: switch between In-Clinic and Video Consultation
const switchAppointmentMode = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid appointment ID' });
    }
    const appointment = await appointmentModel.findOne({
      _id: id,
      userId: req.userId,
      cancelled: false,
      isCompleted: false,
    });
    if (!appointment) {
      return res.status(404).json({ success: false, message: 'Upcoming appointment not found' });
    }

    const nextMode = appointment.consultationType === 'video' ? 'in-person' : 'video';
    appointment.consultationType = nextMode;
    if (nextMode === 'video' && !appointment.meetingLink) {
      appointment.meetingLink = `https://meet.jit.si/Prescripto-${crypto.randomBytes(6).toString('hex')}`;
    }
    await appointment.save();

    res.json({
      success: true,
      message:
        nextMode === 'video'
          ? 'Switched to Video Consultation with a private room link'
          : 'Switched to In-Clinic Visit',
      appointment,
    });
  } catch (error) {
    sendServerError(res, error);
  }
};

// Patient sends a follow-up / care handoff message on an appointment
const addUserFollowUpMessage = async (req, res) => {
  try {
    const { id } = req.params;
    const text = String(req.body?.text || '').trim().slice(0, 600);
    if (!mongoose.Types.ObjectId.isValid(id) || !text) {
      return res.status(400).json({ success: false, message: 'Message text is required' });
    }
    const appointment = await appointmentModel.findOne({ _id: id, userId: req.userId });
    if (!appointment) {
      return res.status(404).json({ success: false, message: 'Appointment not found' });
    }
    appointment.followUpMessages.push({
      senderRole: 'patient',
      senderName: appointment.userData?.name || 'Patient',
      text,
      createdAt: new Date(),
    });
    await appointment.save();
    res.status(201).json({
      success: true,
      message: 'Message sent to doctor',
      followUpMessages: appointment.followUpMessages,
    });
  } catch (error) {
    sendServerError(res, error);
  }
};

// Fetch a single appointment receipt by Booking Reference for the authenticated patient
const getAppointmentReceiptByRef = async (req, res) => {
  try {
    const rawRef = String(req.params.bookingRef || '').trim().toUpperCase();
    if (!rawRef || rawRef.length > 40) {
      return res.status(400).json({ success: false, message: 'Valid booking reference is required.' });
    }
    const appointment = await appointmentModel.findOne({
      userId: req.userId,
      bookingRef: rawRef,
    });
    if (!appointment) {
      return res.status(404).json({ success: false, message: 'No appointment found for that Booking Ref.' });
    }
    res.json({ success: true, appointment });
  } catch (error) {
    sendServerError(res, error);
  }
};

// Online payments are unavailable until a payment provider is configured.
const payAppointment = async (req, res) => {
  res.status(501).json({
    success: false,
    message: 'Online payment is not available yet. Please pay at your appointment.',
  });
};

export {
  registerUser,
  loginUser,
  getProfile,
  updateProfile,
  bookAppointment,
  getUserAppointments,
  getAppointmentReceiptByRef,
  rescheduleAppointment,
  cancelAppointment,
  submitReview,
  toggleFavoriteDoctor,
  changeUserPassword,
  submitContactMessage,
  getUserNotifications,
  markNotificationsRead,
  getUserVitals,
  addUserVital,
  deleteUserVital,
  getUserMedications,
  addUserMedication,
  toggleMedicationTakenToday,
  deleteUserMedication,
  switchAppointmentMode,
  addUserFollowUpMessage,
  payAppointment,
};
