import mongoose from 'mongoose';

const announcementSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    message: { type: String, required: true, trim: true, maxlength: 400 },
    type: { type: String, enum: ['info', 'offer', 'alert'], default: 'info' },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const announcementModel =
  mongoose.models.announcement || mongoose.model('announcement', announcementSchema);

export default announcementModel;
