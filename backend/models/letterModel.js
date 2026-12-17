import mongoose from 'mongoose';
import { computeVerificationCode } from '../utils/verification.js';

export const LETTER_TYPES = ['sick_leave', 'fitness', 'referral'];

/** A letter from a doctor. It is never edited: a wrong one is withdrawn and written again. */
const letterSchema = new mongoose.Schema(
  {
    ref: { type: String, required: true, unique: true },
    requestId: { type: String, required: true, unique: true },
    type: { type: String, enum: LETTER_TYPES, required: true },
    appointmentId: { type: String, required: true, index: true },
    userId: { type: String, required: true, index: true },
    memberId: { type: String, default: '' },
    patientName: { type: String, required: true },
    docId: { type: String, required: true },
    doctorName: { type: String, required: true },
    degree: { type: String, default: '' },
    speciality: { type: String, default: '' },
    visitDate: { type: String, required: true },
    fromDate: { type: String, default: '' },
    toDate: { type: String, default: '' },
    referTo: { type: String, default: '', maxlength: 120 },
    body: { type: String, default: '', maxlength: 1500 },
    withdrawnAt: { type: Date, default: null },
  },
  { timestamps: true }
);
letterSchema.virtual('verificationCode').get(function getCode() {
  return computeVerificationCode(this._id, this.ref);
});
letterSchema.set('toJSON', { virtuals: true, id: false });

export default mongoose.models.letter || mongoose.model('letter', letterSchema);
