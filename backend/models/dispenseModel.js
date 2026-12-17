import mongoose from 'mongoose';

/** Medicines handed to a patient for one visit. */
const dispenseSchema = new mongoose.Schema(
  {
    requestId: { type: String, required: true, unique: true },
    appointmentId: { type: String, required: true, index: true },
    bookingRef: { type: String, default: '' },
    userId: { type: String, required: true, index: true },
    memberId: { type: String, default: '' },
    patientName: { type: String, required: true },
    items: [
      {
        _id: false,
        medicineId: { type: String, required: true },
        name: { type: String, required: true },
        unit: { type: String, default: '' },
        quantity: { type: Number, required: true },
        price: { type: Number, required: true },
        amount: { type: Number, required: true },
        // Where the units came from, so they can go back to the same batch.
        taken: [{ _id: false, batchId: String, quantity: Number }],
      },
    ],
    total: { type: Number, required: true },
    chargeId: { type: String, default: '' },
    status: { type: String, enum: ['working', 'done', 'undoing', 'undone', 'failed'], default: 'working' },
    byName: { type: String, default: '' },
  },
  { timestamps: true }
);

export default mongoose.models.dispense || mongoose.model('dispense', dispenseSchema);
