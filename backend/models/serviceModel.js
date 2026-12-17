import mongoose from 'mongoose';

/** The clinic's price list: extra services and lab tests. */
const serviceSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    kind: { type: String, enum: ['service', 'lab'], required: true },
    price: { type: Number, required: true, min: 0 },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);
serviceSchema.index({ kind: 1, name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });

export default mongoose.models.service || mongoose.model('service', serviceSchema);
