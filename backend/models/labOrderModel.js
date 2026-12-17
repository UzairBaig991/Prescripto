import mongoose from 'mongoose';

/** One lab test a doctor asked for: ordered, sample collected, then result ready. */
const labOrderSchema = new mongoose.Schema(
  {
    appointmentId: { type: String, required: true, index: true },
    bookingRef: { type: String, default: '' },
    userId: { type: String, required: true, index: true },
    memberId: { type: String, default: '' },
    patientName: { type: String, required: true },
    patientPhone: { type: String, default: '' },
    docId: { type: String, required: true, index: true },
    doctorName: { type: String, default: '' },
    serviceId: { type: String, required: true },
    testName: { type: String, required: true },
    // The price when it was ordered; it joins the bill once the sample is taken.
    price: { type: Number, required: true, min: 0 },
    note: { type: String, default: '', maxlength: 300 },
    status: { type: String, enum: ['ordered', 'collected', 'ready', 'cancelled'], default: 'ordered' },
    // False once cancelled, which allows the same test to be ordered again.
    open: { type: Boolean, default: true },
    collectedAt: { type: Date, default: null },
    collectedByName: { type: String, default: '' },
    resultText: { type: String, default: '', maxlength: 2000 },
    abnormal: { type: Boolean, default: false },
    recordId: { type: String, default: '' },
    readyAt: { type: Date, default: null },
    readyByName: { type: String, default: '' },
    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true }
);
labOrderSchema.index({ status: 1, createdAt: -1 });
// A double click, or two tabs, can't order one test twice for a visit.
labOrderSchema.index({ appointmentId: 1, serviceId: 1 }, { unique: true, partialFilterExpression: { open: true } });

export default mongoose.models.laborder || mongoose.model('laborder', labOrderSchema);
