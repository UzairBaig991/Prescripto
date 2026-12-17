import mongoose from 'mongoose';

/**
 * A cash drawer session. Totals live on the document so each change is a single
 * atomic update that only succeeds while the drawer is open; closing therefore
 * can never miss a payment that was being recorded at the same moment.
 */
const cashShiftSchema = new mongoose.Schema(
  {
    openedById: { type: String, required: true },
    openedByName: { type: String, default: '' },
    status: { type: String, enum: ['open', 'closed'], default: 'open' },
    openingFloat: { type: Number, default: 0, min: 0 },
    cashSales: { type: Number, default: 0 },
    cashRefunds: { type: Number, default: 0 },
    paidIn: { type: Number, default: 0 },
    paidOut: { type: Number, default: 0 },
    movements: [
      {
        type: { type: String, enum: ['in', 'out'], required: true },
        amount: { type: Number, required: true },
        reason: { type: String, required: true, maxlength: 200 },
        at: { type: Date, default: Date.now },
      },
    ],
    expectedCash: { type: Number, default: null },
    countedCash: { type: Number, default: null },
    variance: { type: Number, default: null },
    closingNote: { type: String, default: '', maxlength: 300 },
    closedByName: { type: String, default: '' },
    closedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Each member of staff has at most one open drawer.
cashShiftSchema.index({ openedById: 1 }, { unique: true, partialFilterExpression: { status: 'open' } });
cashShiftSchema.index({ createdAt: -1 });

const cashShiftModel = mongoose.models.cashshift || mongoose.model('cashshift', cashShiftSchema);

export default cashShiftModel;
