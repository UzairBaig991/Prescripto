import mongoose from 'mongoose';

const doctorSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  },
  password: {
    type: String,
    required: true,
  },
  // Bumped whenever the password changes, which signs out every older session.
  tokenVersion: {
    type: Number,
    default: 0,
  },
  image: {
    type: String,
    required: true,
  },
  speciality: {
    type: String,
    required: true,
  },
  degree: {
    type: String,
    required: true,
  },
  experience: {
    type: String,
    required: true,
  },
  about: {
    type: String,
    required: true,
  },
  fees: {
    type: Number,
    required: true,
  },
  address: {
    type: Object,
    required: true,
  },
  date: {
    type: Date,
    default: Date.now,
  },
  available: {
    type: Boolean,
    default: true,
  },
  slots_booked: {
    type: Object,
    default: {},
  },
  rating: {
    type: Number,
    default: 0,
  },
  reviewCount: {
    type: Number,
    default: 0,
  },
  schedule: {
    workingDays: { type: [Number], default: [0, 1, 2, 3, 4, 5, 6] },
    startHour: { type: Number, default: 10, min: 6, max: 20 },
    endHour: { type: Number, default: 17, min: 8, max: 23 },
    slotDurationMinutes: { type: Number, default: 30, enum: [15, 20, 30, 60] },
    // Days away, as inclusive dates. No reason is kept because schedules are public.
    timeOff: { type: [{ _id: false, from: String, to: String }], default: [] },
  },
});

const doctorModel = mongoose.models.Doctor || mongoose.model('Doctor', doctorSchema);

export default doctorModel;
