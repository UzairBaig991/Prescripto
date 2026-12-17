import mongoose from "mongoose";
import { computeVerificationCode } from "../utils/verification.js";
import { billingSummary } from "../utils/billing.js";

const appointmentSchema = new mongoose.Schema({
  bookingRef: { type: String, default: "", index: true },
  userId: { type: String, required: true, index: true },
  // Set when the visit is for a family member rather than the account holder.
  memberId: { type: String, default: "" },
  docId: { type: String, required: true, index: true },
  slotDate: { type: String, required: true },
  slotTime: { type: String, required: true },
  userData: { type: Object, required: true },
  docData: { type: Object, required: true },
  amount: { type: Number, required: true },
  date: { type: Number, required: true },
  cancelled: { type: Boolean, default: false },
  // True once the bill is settled. The totals below are only changed through
  // utils/paymentService.js, alongside a row in the payment ledger.
  payment: { type: Boolean, default: false },
  // Services and lab tests added to the bill. `amount` is the fee plus all of these.
  charges: [
    {
      kind: { type: String, enum: ["service", "lab", "pharmacy"], required: true },
      label: { type: String, required: true },
      amount: { type: Number, required: true },
      addedByName: { type: String, default: "" },
      addedAt: { type: Date, default: Date.now },
    },
  ],
  amountPaid: { type: Number, default: 0 },
  amountRefunded: { type: Number, default: 0 },
  discountAmount: { type: Number, default: 0 },
  discountReason: { type: String, default: "", maxlength: 200 },
  appliedPayments: { type: [String], default: [], select: false },
  isCompleted: { type: Boolean, default: false },
  // The patient never came. Such a visit is also `cancelled`, so it is closed everywhere.
  noShow: { type: Boolean, default: false },
  source: { type: String, enum: ["online", "walk_in", "phone"], default: "online" },
  bookedByName: { type: String, default: "" },
  // Place in the day's waiting line; only changed through utils/queueService.js.
  queueStatus: { type: String, enum: ["", "waiting", "with_doctor"], default: "" },
  tokenNo: { type: Number, default: null },
  checkedInAt: { type: Date, default: null },
  calledAt: { type: Date, default: null },
  completedAt: { type: Date, default: null },
  consultationType: { type: String, enum: ["in-person", "video"], default: "in-person" },
  meetingLink: { type: String, default: "" },
  // Set when the automatic 24-hour reminder is claimed/sent (reset on reschedule).
  reminderSentAt: { type: Date, default: null },
  reason: { type: String, default: "", maxlength: 500 },
  triageScore: { type: Number, default: 0, min: 0, max: 100 },
  priorityLevel: { type: String, enum: ["routine", "priority", "urgent"], default: "routine" },
  coverageStatus: {
    type: String,
    enum: ["normal", "flagged_for_coverage", "reassigned"],
    default: "normal",
  },
  reassignedFromDocName: { type: String, default: "" },
  visitTiming: {
    intakeStartTime: { type: String, default: "" },
    doctorStartTime: { type: String, default: "" },
    endTime: { type: String, default: "" },
    intakeMinutes: { type: Number, default: 10 },
    doctorMinutes: { type: Number, default: 20 },
  },
  preVisitIntake: {
    currentMedications: { type: String, default: "", maxlength: 400 },
    preferredPaymentMethod: {
      type: String,
      enum: ["clinic_pay", "pay_online", "upfront_express", "insurance"],
      default: "clinic_pay",
    },
    insuranceProvider: { type: String, default: "", maxlength: 120 },
    intakeCompleted: { type: Boolean, default: false },
  },
  followUpMessages: [
    {
      senderRole: { type: String, enum: ["patient", "doctor"], required: true },
      senderName: { type: String, default: "" },
      text: { type: String, required: true, maxlength: 600 },
      createdAt: { type: Date, default: Date.now },
    },
  ],
  // Readings taken at the clinic before the doctor sees the patient.
  vitals: {
    systolic: { type: Number, default: null },
    diastolic: { type: Number, default: null },
    pulse: { type: Number, default: null },
    temperature: { type: Number, default: null },
    oxygen: { type: Number, default: null },
    weightKg: { type: Number, default: null },
    heightCm: { type: Number, default: null },
    takenByName: { type: String, default: "" },
    takenAt: { type: Date, default: null },
  },
  // What the clinic pharmacy did with the prescription.
  pharmacyStatus: { type: String, enum: ["", "done", "skipped"], default: "" },
  prescription: {
    diagnosis: { type: String, default: "" },
    medicines: { type: [String], default: [] },
    notes: { type: String, default: "" },
    followUpDate: { type: String, default: "" },
    issuedAt: { type: Date, default: null },
    // The doctor saw an allergy warning and decided to go ahead.
    allergyConfirmed: { type: Boolean, default: false },
  },
  followUpRemindedAt: { type: Date, default: null },
});

appointmentSchema.index({ date: -1 });
appointmentSchema.index({ slotDate: 1, docId: 1 });

// Tamper-proof code printed on receipts and prescriptions; checked by /api/verify.
appointmentSchema.virtual("verificationCode").get(function getVerificationCode() {
  return this.bookingRef ? computeVerificationCode(this._id, this.bookingRef) : "";
});
// Fee, paid, refunded and balance, worked out the same way everywhere.
appointmentSchema.virtual("billing").get(function getBilling() {
  return billingSummary(this);
});
appointmentSchema.set("toJSON", { virtuals: true, id: false });

const appointmentModel =
  mongoose.models.appointment || mongoose.model("appointment", appointmentSchema);

export default appointmentModel;
