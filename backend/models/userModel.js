import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true },
  image: {
    type: String,
    default: "",
  },
  address: { type: Object, default: { line1: "", line2: "" } },
  gender: { type: String, default: "Not Selected" },
  dob: { type: String, default: "Not Selected" },
  phone: { type: String, default: "" },
  bloodGroup: { type: String, default: "" },
  allergies: { type: String, default: "", maxlength: 400 },
  chronicConditions: { type: String, default: "", maxlength: 400 },
  emergencyContact: {
    name: { type: String, default: "" },
    phone: { type: String, default: "" },
  },
  favorites: [{ type: mongoose.Schema.Types.ObjectId, ref: "Doctor" }],
  // Bumped on password change/reset or "sign out everywhere"; tokens carrying an
  // older version are rejected, which revokes every other session at once.
  tokenVersion: { type: Number, default: 0 },
  // Only a SHA-256 hash of the reset token is stored, never the token itself.
  passwordResetTokenHash: { type: String, default: null, select: false },
  passwordResetExpires: { type: Date, default: null, select: false },
}, { timestamps: true });

const userModel = mongoose.models.user || mongoose.model("user", userSchema);

export default userModel;
