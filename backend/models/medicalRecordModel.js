import mongoose from 'mongoose';

export const RECORD_CATEGORIES = ['lab_report', 'scan', 'prescription', 'discharge', 'vaccination', 'other'];

/** A report a patient keeps on file. Doctors they have a visit with can open it. */
const medicalRecordSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    memberId: { type: String, default: '' },
    // Added by the clinic's lab, so the patient can't delete it.
    fromClinic: { type: Boolean, default: false },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    category: { type: String, enum: RECORD_CATEGORIES, default: 'other' },
    recordDate: { type: String, default: '' },
    // Name on disk. Never sent to the browser.
    file: { type: String, required: true, select: false },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
  },
  { timestamps: true }
);

const medicalRecordModel = mongoose.models.medicalrecord || mongoose.model('medicalrecord', medicalRecordSchema);

export default medicalRecordModel;
