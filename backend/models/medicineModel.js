import mongoose from 'mongoose';

/** A medicine the clinic pharmacy sells, with its stock split by expiry date. */
const medicineSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    unit: { type: String, default: 'tablet', maxlength: 20 },
    price: { type: Number, required: true, min: 0 },
    reorderLevel: { type: Number, default: 10, min: 0 },
    active: { type: Boolean, default: true },
    batches: [
      {
        batchNo: { type: String, default: '', maxlength: 40 },
        expiry: { type: String, required: true },
        quantity: { type: Number, required: true, min: 0 },
        receivedAt: { type: Date, default: Date.now },
      },
    ],
    // Goes up on every stock change, so two people can't take the same units.
    rev: { type: Number, default: 0 },
  },
  { timestamps: true }
);
medicineSchema.index({ name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });

export default mongoose.models.medicine || mongoose.model('medicine', medicineSchema);
