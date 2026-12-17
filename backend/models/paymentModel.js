import mongoose from 'mongoose';

export const PAYMENT_METHODS = [
  'cash',
  'card_terminal',
  'card_online',
  'easypaisa',
  'jazzcash',
  'bank_transfer',
  'insurance',
];

/**
 * One row per movement of money. Rows are never deleted or re-priced: a mistake
 * is voided and money returned is a separate `refund` row, so the ledger always
 * explains the balance on an appointment.
 */
const paymentSchema = new mongoose.Schema(
  {
    // Assigned when the money is confirmed, so pending rows have none.
    receiptNo: { type: String },
    kind: { type: String, enum: ['payment', 'refund'], default: 'payment' },
    // desk = taken by staff, transfer = reported by the patient, online = Stripe
    channel: { type: String, enum: ['desk', 'transfer', 'online'], required: true },
    method: { type: String, enum: PAYMENT_METHODS, required: true },
    status: {
      type: String,
      // pending: waiting for staff or Stripe. processing: refund sent, result unknown.
      enum: ['pending', 'processing', 'confirmed', 'rejected', 'expired', 'voided'],
      required: true,
    },
    amount: { type: Number, required: true, min: 0 },
    refundedAmount: { type: Number, default: 0 },

    appointmentId: { type: String, required: true, index: true },
    bookingRef: { type: String, default: '' },
    userId: { type: String, required: true, index: true },
    patientName: { type: String, default: '' },
    docId: { type: String, default: '' },
    doctorName: { type: String, default: '' },

    reference: { type: String, default: '', maxlength: 80 },
    senderName: { type: String, default: '', maxlength: 80 },
    note: { type: String, default: '', maxlength: 300 },
    rejectionReason: { type: String, default: '', maxlength: 300 },
    // File name inside the private proofs folder; never sent to a browser.
    proofFile: { type: String, default: '', select: false },
    hasProof: { type: Boolean, default: false },

    cashTendered: { type: Number, default: null },
    changeGiven: { type: Number, default: null },
    shiftId: { type: String, default: '' },

    handledById: { type: String, default: '' },
    handledByName: { type: String, default: '' },
    confirmedAt: { type: Date, default: null, index: true },

    stripeSessionId: { type: String },
    stripePaymentIntentId: { type: String, default: '', select: false },
    checkoutUrl: { type: String, default: '', select: false },
    // Client-generated key: repeating a request returns the first result.
    requestId: { type: String },
  },
  { timestamps: true }
);

const whenString = (field) => ({ unique: true, partialFilterExpression: { [field]: { $type: 'string' } } });
paymentSchema.index({ receiptNo: 1 }, whenString('receiptNo'));
paymentSchema.index({ requestId: 1 }, whenString('requestId'));
paymentSchema.index({ stripeSessionId: 1 }, whenString('stripeSessionId'));
// At most one transfer under review and one open card checkout per visit.
paymentSchema.index(
  { appointmentId: 1, channel: 1 },
  { unique: true, partialFilterExpression: { status: 'pending' } }
);
paymentSchema.index({ createdAt: -1 });

const paymentModel = mongoose.models.payment || mongoose.model('payment', paymentSchema);

export default paymentModel;
