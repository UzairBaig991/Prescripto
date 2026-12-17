import mongoose from 'mongoose';

/** Front-desk accounts. The clinic owner still signs in with ADMIN_EMAIL. */
const staffSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, select: false },
    role: { type: String, enum: ['cashier', 'receptionist', 'nurse', 'pharmacist', 'lab', 'manager'], default: 'cashier' },
    active: { type: Boolean, default: true },
    tokenVersion: { type: Number, default: 0 },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true }
);

const staffModel = mongoose.models.staff || mongoose.model('staff', staffSchema);

export default staffModel;
