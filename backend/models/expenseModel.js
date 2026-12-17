import mongoose from 'mongoose';

export const EXPENSE_CATEGORIES = ['salaries', 'rent', 'medicines', 'supplies', 'utilities', 'equipment', 'marketing', 'other'];

/** Money the clinic spent. Rows are never edited: a mistake is voided with a reason. */
const expenseSchema = new mongoose.Schema(
  {
    requestId: { type: String, required: true, unique: true },
    date: { type: String, required: true, index: true },
    category: { type: String, enum: EXPENSE_CATEGORIES, required: true },
    amount: { type: Number, required: true, min: 0 },
    paidTo: { type: String, default: '', maxlength: 100 },
    note: { type: String, default: '', maxlength: 300 },
    addedByName: { type: String, default: '' },
    voidedAt: { type: Date, default: null },
    voidReason: { type: String, default: '', maxlength: 200 },
  },
  { timestamps: true }
);

export default mongoose.models.expense || mongoose.model('expense', expenseSchema);
