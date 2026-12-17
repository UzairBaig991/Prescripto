import mongoose from 'mongoose';

const accountSchema = new mongoose.Schema(
  {
    enabled: { type: Boolean, default: false },
    accountTitle: { type: String, default: '', maxlength: 80 },
    accountNumber: { type: String, default: '', maxlength: 40 },
    bankName: { type: String, default: '', maxlength: 80 },
    instructions: { type: String, default: '', maxlength: 300 },
  },
  { _id: false }
);

/** Single document (key "clinic") with the accounts patients can transfer to. */
const paymentSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'clinic', unique: true },
    easypaisa: { type: accountSchema, default: () => ({}) },
    jazzcash: { type: accountSchema, default: () => ({}) },
    bank_transfer: { type: accountSchema, default: () => ({}) },
  },
  { timestamps: true }
);

const paymentSettingsModel =
  mongoose.models.paymentsettings || mongoose.model('paymentsettings', paymentSettingsSchema);

export default paymentSettingsModel;
