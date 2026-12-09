import mongoose from "mongoose";

const appointmentSchema = new mongoose.Schema({
  bookingRef: { type: String, default: "", index: true },
  userId: { type: String, required: true, index: true },
  docId: { type: String, required: true, index: true },
  slotDate: { type: String, required: true },
  slotTime: { type: String, required: true },
  userData: { type: Object, required: true },
  docData: { type: Object, required: true },
  amount: { type: Number, required: true },
  date: { type: Number, required: true },
  cancelled: { type: Boolean, default: false },
  payment: { type: Boolean, default: false },
  isCompleted: { type: Boolean, default: false },
  consultationType: { type: String, enum: ["in-person", "video"], default: "in-person" },
  meetingLink: { type: String, default: "" },
  reason: { type: String, default: "", maxlength: 500 },
  prescription: {
    diagnosis: { type: String, default: "" },
    medicines: { type: [String], default: [] },
    notes: { type: String, default: "" },
    followUpDate: { type: String, default: "" },
    issuedAt: { type: Date, default: null },
  },
});

const appointmentModel =
  mongoose.models.appointment || mongoose.model("appointment", appointmentSchema);

export default appointmentModel;
