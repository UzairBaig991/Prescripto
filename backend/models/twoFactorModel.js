import mongoose from 'mongoose';

/** Two-step sign-in for one portal account: "admin", "staff:<id>" or "doctor:<id>". */
const twoFactorSchema = new mongoose.Schema(
  {
    account: { type: String, required: true, unique: true },
    // Encrypted; see utils/twoFactor.js.
    secret: { type: String, required: true },
    enabled: { type: Boolean, default: false },
    // The last time step used, so a code can't be used twice.
    lastStep: { type: Number, default: 0 },
    recoveryHashes: { type: [String], default: [] },
    failures: { type: Number, default: 0 },
    lockedUntil: { type: Date, default: null },
  },
  { timestamps: true }
);

export default mongoose.models.twofactor || mongoose.model('twofactor', twoFactorSchema);
