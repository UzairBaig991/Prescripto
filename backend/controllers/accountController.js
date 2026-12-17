import bcrypt from 'bcrypt';
import validator from 'validator';
import familyMemberModel from '../models/familyMemberModel.js';
import appointmentModel from '../models/appointmentModel.js';
import medicalRecordModel from '../models/medicalRecordModel.js';
import dispenseModel from '../models/dispenseModel.js';
import letterModel from '../models/letterModel.js';
import labOrderModel from '../models/labOrderModel.js';
import vitalModel from '../models/vitalModel.js';
import medicationModel from '../models/medicationModel.js';
import paymentModel from '../models/paymentModel.js';
import reviewModel from '../models/reviewModel.js';
import userModel from '../models/userModel.js';
import notificationModel from '../models/notificationModel.js';
import { signRoleToken } from '../utils/tokens.js';
import { sendServerError } from '../utils/httpErrors.js';
import { isEmailConfigured, sendPasswordChangedEmail, sendPasswordResetEmail } from '../utils/emailConfig.js';
import {
  RESET_TOKEN_TTL_MINUTES,
  buildResetUrl,
  createResetToken,
  hashResetToken,
  resetExpiryFrom,
  validateNewPassword,
} from '../utils/passwordReset.js';

const GENERIC_FORGOT_MESSAGE =
  "If an account exists for that email, we've sent a password reset link. It expires in 30 minutes.";

// POST /api/user/forgot-password  { email }
// Always answers the same way so it can't be used to discover which emails are registered.
const forgotPassword = async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    if (!validator.isEmail(email)) {
      return res.status(400).json({ success: false, message: 'Please enter a valid email address' });
    }

    const user = await userModel.findOne({ email }).select('name email');
    if (user) {
      const { token, tokenHash } = createResetToken();
      await userModel.updateOne(
        { _id: user._id },
        { passwordResetTokenHash: tokenHash, passwordResetExpires: resetExpiryFrom() }
      );
      const resetUrl = buildResetUrl(token, user.email);

      if (isEmailConfigured()) {
        sendPasswordResetEmail(user.email, user.name, resetUrl, RESET_TOKEN_TTL_MINUTES).catch(() => {});
      } else if (process.env.NODE_ENV !== 'production') {
        // Local development without SMTP: print the link so the flow can still be tested.
        console.warn(`[dev] SMTP not configured. Password reset link for ${user.email}: ${resetUrl}`);
      } else {
        console.error('Password reset requested but SMTP is not configured.');
      }
    }

    res.json({ success: true, message: GENERIC_FORGOT_MESSAGE });
  } catch (error) {
    sendServerError(res, error);
  }
};

// POST /api/user/reset-password  { email, token, password }
const resetPassword = async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const token = String(req.body.token || '').trim();
    const password = String(req.body.password || '');
    const invalidLink = () =>
      res.status(400).json({
        success: false,
        message: 'This reset link is invalid or has expired. Please request a new one.',
      });

    if (!validator.isEmail(email) || !/^[a-f0-9]{64}$/.test(token)) return invalidLink();

    const user = await userModel
      .findOne({
        email,
        passwordResetTokenHash: hashResetToken(token),
        passwordResetExpires: { $gt: new Date() },
      })
      .select('+passwordResetTokenHash +passwordResetExpires name email tokenVersion');
    if (!user) return invalidLink();

    const weakness = validateNewPassword(password, { email: user.email, name: user.name });
    if (weakness) {
      return res.status(400).json({ success: false, message: weakness });
    }

    const salt = await bcrypt.genSalt(10);
    // Atomic, single-use: the token hash must still match when we write.
    const updated = await userModel.findOneAndUpdate(
      { _id: user._id, passwordResetTokenHash: user.passwordResetTokenHash },
      {
        password: await bcrypt.hash(password, salt),
        passwordResetTokenHash: null,
        passwordResetExpires: null,
        $inc: { tokenVersion: 1 },
      },
      { returnDocument: 'after' }
    );
    if (!updated) return invalidLink();

    sendPasswordChangedEmail(updated.email, updated.name).catch(() => {});
    notificationModel
      .create({
        userId: String(updated._id),
        title: 'Password reset',
        message: 'Your password was reset and all other devices were signed out.',
        type: 'info',
      })
      .catch(() => {});

    res.json({
      success: true,
      message: 'Your password has been reset. You are now signed in.',
      token: signRoleToken({ id: String(updated._id), tv: updated.tokenVersion }, 'user'),
    });
  } catch (error) {
    sendServerError(res, error);
  }
};

// POST /api/user/logout-all  (signs out every device, then re-issues a token for this one)
const logoutAllDevices = async (req, res) => {
  try {
    const user = await userModel.findByIdAndUpdate(req.userId, { $inc: { tokenVersion: 1 } }, { returnDocument: 'after' });
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    res.json({
      success: true,
      message: 'Signed out of all other devices.',
      token: signRoleToken({ id: String(user._id), tv: user.tokenVersion }, 'user'),
    });
  } catch (error) {
    sendServerError(res, error);
  }
};

/** Everything the clinic keeps about the signed-in patient and their family, as one file. */
const exportMyData = async (req, res) => {
  try {
    const mine = { userId: req.userId };
    const [profile, family, appointments, records, labResults, vitals, medications, payments, reviews, letters, pharmacy] = await Promise.all([
      userModel.findById(req.userId).select('-password -tokenVersion -__v').lean(),
      familyMemberModel.find(mine).select('-userId -__v').lean(),
      appointmentModel.find(mine).sort({ date: -1 }),
      medicalRecordModel.find(mine).select('-userId -file -__v').lean(),
      labOrderModel.find({ ...mine, open: true }).select('-userId -docId -serviceId -open -__v').lean(),
      vitalModel.find(mine).select('-userId -__v').lean(),
      medicationModel.find(mine).select('-userId -__v').lean(),
      paymentModel
        .find({ ...mine, status: { $ne: 'expired' } })
        .select('kind method status amount receiptNo bookingRef doctorName reference confirmedAt createdAt')
        .lean(),
      reviewModel.find(mine).select('-userId -__v').lean(),
      letterModel.find(mine).select('-userId -docId -requestId -__v').lean(),
      dispenseModel
        .find({ ...mine, status: 'done' })
        .select('bookingRef patientName items.name items.quantity items.amount total createdAt')
        .lean(),
    ]);
    const visits = appointments.map((appointment) => {
      const visit = appointment.toJSON();
      return {
        bookingRef: visit.bookingRef,
        patient: visit.userData?.name,
        doctor: visit.docData?.name,
        speciality: visit.docData?.speciality,
        date: visit.slotDate,
        time: visit.slotTime,
        status: visit.noShow ? 'missed' : visit.cancelled ? 'cancelled' : visit.isCompleted ? 'completed' : 'upcoming',
        type: visit.consultationType,
        reason: visit.reason,
        prescription: visit.prescription,
        readings: visit.vitals?.takenAt ? visit.vitals : undefined,
        charges: visit.charges,
        billing: visit.billing,
        messages: visit.followUpMessages,
      };
    });
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Disposition', 'attachment; filename="prescripto-my-data.json"');
    res
      .type('application/json')
      .send(JSON.stringify({ exportedAt: new Date(), profile, family, visits, records, labResults, vitals, medications, payments, reviews, letters, pharmacy }, null, 2));
  } catch (error) {
    sendServerError(res, error);
  }
};

export { exportMyData, forgotPassword, resetPassword, logoutAllDevices };
