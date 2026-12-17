import mongoose from 'mongoose';
import doctorModel from '../models/doctorModel.js';
import { LETTER_REF_PATTERN, verifyLetter } from './letterController.js';
import appointmentModel from '../models/appointmentModel.js';
import waitlistModel from '../models/waitlistModel.js';
import { sendServerError } from '../utils/httpErrors.js';
import {
  MAX_ACTIVE_WAITLIST_ENTRIES,
  WAITLIST_WINDOW_DAYS,
  isWaitlistDateAllowed,
} from '../utils/waitlist.js';
import { isOnLeave } from '../utils/scheduleHelper.js';
import { buildVerificationSummary, isValidVerificationCode } from '../utils/verification.js';

const BOOKING_REF_PATTERN = /^PRS-\d{8}-[A-F0-9]{4,8}$/;
const OPEN_STATUSES = ['active', 'notified'];

const localDateKey = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

// ---------------------------------------------------------------------------
// Smart Waitlist (patient)
// ---------------------------------------------------------------------------

// POST /api/user/waitlist  { docId, slotDate, preferredPeriod }
const joinWaitlist = async (req, res) => {
  try {
    const { docId, slotDate, preferredPeriod = 'any' } = req.body;
    const period = ['any', 'morning', 'afternoon'].includes(preferredPeriod) ? preferredPeriod : 'any';

    if (!mongoose.Types.ObjectId.isValid(docId)) {
      return res.status(400).json({ success: false, message: 'Invalid doctor' });
    }
    if (!isWaitlistDateAllowed(slotDate)) {
      return res.status(400).json({
        success: false,
        message: `Choose a date between today and ${WAITLIST_WINDOW_DAYS} days ahead.`,
      });
    }

    const doctor = await doctorModel.findById(docId).select('name speciality available schedule');
    if (!doctor) {
      return res.status(404).json({ success: false, message: 'Doctor not found' });
    }
    if (!doctor.available) {
      return res.status(409).json({ success: false, message: 'This doctor is not accepting appointments right now.' });
    }

    if (isOnLeave(slotDate, doctor.schedule)) {
      return res.status(409).json({ success: false, message: 'This doctor is on leave on that day.' });
    }

    const alreadyBooked = await appointmentModel.exists({
      userId: req.userId,
      docId: String(docId),
      slotDate,
      cancelled: false,
    });
    if (alreadyBooked) {
      return res.status(409).json({ success: false, message: 'You already have a visit with this doctor on that day.' });
    }

    const existing = await waitlistModel.findOne({ userId: req.userId, docId: String(docId), slotDate });
    if (!existing || !OPEN_STATUSES.includes(existing.status)) {
      const openCount = await waitlistModel.countDocuments({
        userId: req.userId,
        status: { $in: OPEN_STATUSES },
        slotDate: { $gte: localDateKey() },
      });
      if (openCount >= MAX_ACTIVE_WAITLIST_ENTRIES) {
        return res.status(409).json({
          success: false,
          message: `You can be on at most ${MAX_ACTIVE_WAITLIST_ENTRIES} waitlists at once. Leave one to join another.`,
        });
      }
    }

    const entry = await waitlistModel.findOneAndUpdate(
      { userId: req.userId, docId: String(docId), slotDate },
      {
        userId: req.userId,
        docId: String(docId),
        docName: doctor.name,
        speciality: doctor.speciality,
        slotDate,
        preferredPeriod: period,
        status: 'active',
        notifiedAt: null,
        lastOpenedSlot: '',
      },
      { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true }
    );

    res.status(201).json({
      success: true,
      message: "You're on the waitlist. We'll alert you the moment a matching slot opens.",
      entry,
    });
  } catch (error) {
    sendServerError(res, error);
  }
};

// GET /api/user/waitlist
const getMyWaitlist = async (req, res) => {
  try {
    const entries = await waitlistModel
      .find({ userId: req.userId, status: { $in: OPEN_STATUSES }, slotDate: { $gte: localDateKey() } })
      .sort({ slotDate: 1 })
      .limit(20);
    res.json({ success: true, entries });
  } catch (error) {
    sendServerError(res, error);
  }
};

// DELETE /api/user/waitlist/:id
const leaveWaitlist = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid waitlist entry' });
    }
    const entry = await waitlistModel.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId, status: { $in: OPEN_STATUSES } },
      { status: 'left' },
      { returnDocument: 'after' }
    );
    if (!entry) {
      return res.status(404).json({ success: false, message: 'Waitlist entry not found' });
    }
    res.json({ success: true, message: 'You left the waitlist.' });
  } catch (error) {
    sendServerError(res, error);
  }
};

// GET /api/doctor/:id/waitlist-count  (public: lets the booking page show demand)
const getWaitlistDemand = async (req, res) => {
  try {
    const { id } = req.params;
    const { slotDate } = req.query;
    if (!mongoose.Types.ObjectId.isValid(id) || !isWaitlistDateAllowed(String(slotDate || ''))) {
      return res.status(400).json({ success: false, message: 'Invalid request' });
    }
    const count = await waitlistModel.countDocuments({ docId: String(id), slotDate, status: { $in: OPEN_STATUSES } });
    res.json({ success: true, count });
  } catch (error) {
    sendServerError(res, error);
  }
};

// ---------------------------------------------------------------------------
// Public document verification
// ---------------------------------------------------------------------------

// GET /api/verify/:bookingRef?code=XXXXXXXX
const verifyDocument = async (req, res) => {
  try {
    const bookingRef = String(req.params.bookingRef || '').trim().toUpperCase();
    const code = String(req.query.code || '');

    // The same answer for "unknown ref" and "wrong code", so refs cannot be probed.
    const notVerified = () =>
      res.status(404).json({
        success: false,
        verified: false,
        message: 'We could not verify this document. Check the Booking Ref and verification code printed on it.',
      });

    if (LETTER_REF_PATTERN.test(bookingRef) && code) {
      const letter = await verifyLetter(bookingRef, code);
      if (!letter) return notVerified();
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ success: true, verified: true, document: letter });
    }
    if (!BOOKING_REF_PATTERN.test(bookingRef) || !code) return notVerified();

    const appointment = await appointmentModel
      .findOne({ bookingRef })
      .select('bookingRef userData.name docData.name docData.speciality slotDate slotTime cancelled isCompleted payment consultationType prescription.issuedAt');
    if (!appointment || !isValidVerificationCode(appointment._id, appointment.bookingRef, code)) {
      return notVerified();
    }

    res.setHeader('Cache-Control', 'no-store');
    res.json({ success: true, verified: true, document: buildVerificationSummary(appointment) });
  } catch (error) {
    sendServerError(res, error);
  }
};

export { joinWaitlist, getMyWaitlist, leaveWaitlist, getWaitlistDemand, verifyDocument };
