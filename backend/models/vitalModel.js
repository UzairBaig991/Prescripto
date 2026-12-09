import mongoose from 'mongoose';

const vitalSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    systolic: { type: Number, min: 50, max: 260, default: null },
    diastolic: { type: Number, min: 30, max: 180, default: null },
    heartRate: { type: Number, min: 30, max: 220, default: null },
    bloodSugar: { type: Number, min: 20, max: 600, default: null },
    weightKg: { type: Number, min: 10, max: 350, default: null },
    notes: { type: String, default: '', trim: true, maxlength: 300 },
    recordedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

const vitalModel = mongoose.models.vital || mongoose.model('vital', vitalSchema);

export default vitalModel;
