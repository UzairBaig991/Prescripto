import mongoose from 'mongoose';

const medicationSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 140 },
    dosage: { type: String, default: '', trim: true, maxlength: 80 },
    frequency: {
      type: String,
      enum: ['Once daily', 'Twice daily', 'Three times daily', 'Before sleep', 'As needed'],
      default: 'Once daily',
    },
    notes: { type: String, default: '', trim: true, maxlength: 300 },
    active: { type: Boolean, default: true },
    takenDates: { type: [String], default: [] },
  },
  { timestamps: true }
);

const medicationModel =
  mongoose.models.medication || mongoose.model('medication', medicationSchema);

export default medicationModel;
