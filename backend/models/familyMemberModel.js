import mongoose from 'mongoose';

export const RELATIONS = ['child', 'parent', 'spouse', 'sibling', 'other'];

/** Someone an account holder books for. They have their own health details and history. */
const familyMemberSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    relation: { type: String, enum: RELATIONS, default: 'other' },
    gender: { type: String, enum: ['', 'Male', 'Female', 'Other'], default: '' },
    dob: { type: String, default: '' },
    bloodGroup: { type: String, default: '', maxlength: 5 },
    allergies: { type: String, default: '', maxlength: 400 },
    chronicConditions: { type: String, default: '', maxlength: 400 },
    // Removed people stay in the database, because past visits and reports point to them.
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.models.familymember || mongoose.model('familymember', familyMemberSchema);
