import mongoose from 'mongoose';

const waitlistSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    docId: { type: String, required: true },
    docName: { type: String, default: '' },
    speciality: { type: String, default: '' },
    slotDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    preferredPeriod: { type: String, enum: ['any', 'morning', 'afternoon'], default: 'any' },
    status: { type: String, enum: ['active', 'notified', 'booked', 'left'], default: 'active' },
    lastOpenedSlot: { type: String, default: '' },
    notifiedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Fast lookup when a slot opens up for a doctor on a given day
waitlistSchema.index({ docId: 1, slotDate: 1, status: 1 });
// One waitlist entry per patient per doctor per day
waitlistSchema.index({ userId: 1, docId: 1, slotDate: 1 }, { unique: true });

const waitlistModel = mongoose.models.waitlist || mongoose.model('waitlist', waitlistSchema);

export default waitlistModel;
