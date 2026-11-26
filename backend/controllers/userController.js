import validator from 'validator';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import userModel from '../models/userModel.js';
import doctorModel from '../models/doctorModel.js';
import appointmentModel from '../models/appointmentModel.js';
import reviewModel from '../models/reviewModel.js';

const validateSlot = (slotDate, slotTime) => {
  const hasDateFormat = /^\d{4}-\d{2}-\d{2}$/.test(slotDate || '');
  const requestedDate = hasDateFormat ? new Date(`${slotDate}T00:00:00.000Z`) : null;
  const dateIsValid =
    requestedDate &&
    !Number.isNaN(requestedDate.getTime()) &&
    requestedDate.toISOString().slice(0, 10) === slotDate;

  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const lastBookableDate = new Date(today);
  lastBookableDate.setUTCDate(lastBookableDate.getUTCDate() + 6);

  return Boolean(
    dateIsValid &&
      requestedDate >= today &&
      requestedDate <= lastBookableDate &&
      /^1[0-6]:(00|30)$/.test(slotTime || '')
  );
};

// API to register user
const registerUser = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !password || !email) {
      return res.status(400).json({ success: false, message: 'Missing Details' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (!validator.isEmail(normalizedEmail)) {
      return res.status(400).json({ success: false, message: 'Please enter a valid email' });
    }

    if (password.length < 8) {
      return res.status(400).json({ success: false, message: 'Password must be at least 8 characters' });
    }

    const existingUser = await userModel.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(409).json({ success: false, message: 'An account with this email already exists' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const newUser = new userModel({
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
    });
    const user = await newUser.save();

    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
    res.status(201).json({ success: true, token });
  } catch (error) {
    console.error('Error in registerUser:', error.message);
    res.status(500).json({ success: false, message: error.message });
  }
};

// API for user login
const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required' });
    }

    const user = await userModel.findOne({ email: email.trim().toLowerCase() });
    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
    res.json({ success: true, token });
  } catch (error) {
    console.error('Error in loginUser:', error.message);
    res.status(500).json({ success: false, message: error.message });
  }
};

// API to get user profile data
const getProfile = async (req, res) => {
  try {
    const userData = await userModel.findById(req.userId).select('-password');
    if (!userData) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    res.json({ success: true, userData });
  } catch (error) {
    console.error('Error in getProfile:', error.message);
    res.status(500).json({ success: false, message: error.message });
  }
};

// API to update user profile
const updateProfile = async (req, res) => {
  try {
    const user = await userModel.findById(req.userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const { name, phone, address, dob, gender } = req.body;
    const imageFile = req.file;

    let parsedAddress = user.address;
    if (address) {
      try {
        parsedAddress = typeof address === 'string' ? JSON.parse(address) : address;
      } catch {
        return res.status(400).json({ success: false, message: 'Invalid address format' });
      }
    }

    const updatedData = {
      name: name?.trim() || user.name,
      phone: phone ?? user.phone,
      address: parsedAddress,
      dob: dob ?? user.dob,
      gender: gender || user.gender,
      image: imageFile ? `/uploads/${imageFile.filename}` : user.image,
    };

    const updatedUser = await userModel
      .findByIdAndUpdate(req.userId, updatedData, { new: true })
      .select('-password');

    res.json({
      success: true,
      message: 'Profile Updated',
      userData: updatedUser,
    });
  } catch (error) {
    console.error('Error in updateProfile:', error.message);
    res.status(500).json({ success: false, message: error.message });
  }
};

// API to book appointment
const bookAppointment = async (req, res) => {
  try {
    const { docId, slotDate, slotTime, reason = '' } = req.body;

    if (!mongoose.Types.ObjectId.isValid(docId)) {
      return res.status(400).json({ success: false, message: 'Invalid doctor' });
    }

    if (!validateSlot(slotDate, slotTime)) {
      return res.status(400).json({ success: false, message: 'Please select a valid appointment slot' });
    }

    const userData = await userModel.findById(req.userId).select('-password');
    if (!userData) {
      return res.status(401).json({ success: false, message: 'User not found' });
    }

    const slotField = `slots_booked.${slotDate}`;
    const docData = await doctorModel
      .findOneAndUpdate(
        { _id: docId, available: true, [slotField]: { $ne: slotTime } },
        { $addToSet: { [slotField]: slotTime } },
        { new: true }
      )
      .select('-password');

    if (!docData) {
      const doctor = await doctorModel.findById(docId).select('available');
      if (!doctor) {
        return res.status(404).json({ success: false, message: 'Doctor not found' });
      }
      return res.status(409).json({
        success: false,
        message: doctor.available ? 'This appointment slot is no longer available' : 'Doctor not available',
      });
    }

    const doctorSnapshot = docData.toObject();
    delete doctorSnapshot.slots_booked;

    try {
      const newAppointment = new appointmentModel({
        userId: req.userId,
        docId,
        userData,
        docData: doctorSnapshot,
        amount: docData.fees,
        slotTime,
        slotDate,
        reason: String(reason || '').trim().slice(0, 500),
        date: Date.now(),
      });
      await newAppointment.save();
    } catch (error) {
      await doctorModel.updateOne({ _id: docId }, { $pull: { [slotField]: slotTime } });
      throw error;
    }

    res.status(201).json({ success: true, message: 'Appointment booked' });
  } catch (error) {
    console.error('Error in bookAppointment:', error.message);
    res.status(500).json({ success: false, message: error.message });
  }
};

// API to get all user's appointments (including completed & cancelled history)
const getUserAppointments = async (req, res) => {
  try {
    const appointments = await appointmentModel
      .find({ userId: req.userId })
      .sort({ date: -1 });
    res.json({ success: true, appointments });
  } catch (error) {
    console.error('Error in getUserAppointments:', error.message);
    res.status(500).json({ success: false, message: error.message });
  }
};

// API to reschedule an upcoming appointment
const rescheduleAppointment = async (req, res) => {
  try {
    const { appointmentId, slotDate, slotTime } = req.body;
    if (!mongoose.Types.ObjectId.isValid(appointmentId)) {
      return res.status(400).json({ success: false, message: 'Invalid appointment' });
    }
    if (!validateSlot(slotDate, slotTime)) {
      return res.status(400).json({ success: false, message: 'Please select a valid appointment slot' });
    }

    const appointment = await appointmentModel.findById(appointmentId);
    if (!appointment) {
      return res.status(404).json({ success: false, message: 'Appointment not found' });
    }
    if (appointment.userId !== req.userId) {
      return res.status(403).json({ success: false, message: 'You cannot reschedule this appointment' });
    }
    if (appointment.cancelled || appointment.isCompleted) {
      return res.status(409).json({ success: false, message: 'Only upcoming appointments can be rescheduled' });
    }
    if (appointment.slotDate === slotDate && appointment.slotTime === slotTime) {
      return res.status(400).json({ success: false, message: 'Please choose a different date or time' });
    }

    const newSlotField = `slots_booked.${slotDate}`;
    const reserved = await doctorModel.findOneAndUpdate(
      { _id: appointment.docId, available: true, [newSlotField]: { $ne: slotTime } },
      { $addToSet: { [newSlotField]: slotTime } },
      { new: true }
    );

    if (!reserved) {
      return res.status(409).json({ success: false, message: 'Selected slot is unavailable' });
    }

    const oldSlotDate = appointment.slotDate;
    const oldSlotTime = appointment.slotTime;
    appointment.slotDate = slotDate;
    appointment.slotTime = slotTime;

    try {
      await appointment.save();
    } catch (error) {
      await doctorModel.updateOne({ _id: appointment.docId }, { $pull: { [newSlotField]: slotTime } });
      throw error;
    }

    const oldSlotField = `slots_booked.${oldSlotDate}`;
    await doctorModel.updateOne(
      { _id: appointment.docId },
      { $pull: { [oldSlotField]: oldSlotTime } }
    );

    res.json({ success: true, message: 'Appointment rescheduled', appointment });
  } catch (error) {
    console.error('Error in rescheduleAppointment:', error.message);
    res.status(500).json({ success: false, message: error.message });
  }
};

// API to cancel appointment
const cancelAppointment = async (req, res) => {
  try {
    const { appointmentId } = req.body;
    if (!mongoose.Types.ObjectId.isValid(appointmentId)) {
      return res.status(400).json({ success: false, message: 'Invalid appointment' });
    }
    const appointment = await appointmentModel.findOneAndUpdate(
      { _id: appointmentId, userId: req.userId, cancelled: false, isCompleted: false },
      { cancelled: true },
      { new: true }
    );

    if (!appointment) {
      const existingAppointment = await appointmentModel
        .findById(appointmentId)
        .select('userId cancelled isCompleted');
      if (!existingAppointment) {
        return res.status(404).json({ success: false, message: 'Appointment not found' });
      }
      if (existingAppointment.userId !== req.userId) {
        return res.status(403).json({ success: false, message: 'You cannot cancel this appointment' });
      }
      return res.status(409).json({
        success: false,
        message: existingAppointment.cancelled
          ? 'Appointment already cancelled'
          : 'Completed appointments cannot be cancelled',
      });
    }

    const slotField = `slots_booked.${appointment.slotDate}`;
    await doctorModel.updateOne(
      { _id: appointment.docId },
      { $pull: { [slotField]: appointment.slotTime } }
    );

    res.json({ success: true, message: 'Appointment cancelled successfully' });
  } catch (error) {
    console.error('Error in cancelAppointment:', error.message);
    res.status(500).json({ success: false, message: error.message });
  }
};

// API to submit or update a review for a doctor
const submitReview = async (req, res) => {
  try {
    const { docId, rating, comment = '' } = req.body;
    const numericRating = Number(rating);

    if (!mongoose.Types.ObjectId.isValid(docId)) {
      return res.status(400).json({ success: false, message: 'Invalid doctor' });
    }
    if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
      return res.status(400).json({ success: false, message: 'Rating must be between 1 and 5' });
    }

    const [doctor, user] = await Promise.all([
      doctorModel.findById(docId),
      userModel.findById(req.userId).select('name'),
    ]);

    if (!doctor) {
      return res.status(404).json({ success: false, message: 'Doctor not found' });
    }
    if (!user) {
      return res.status(401).json({ success: false, message: 'User not found' });
    }

    const review = await reviewModel.findOneAndUpdate(
      { doctorId: docId, userId: req.userId },
      {
        doctorId: docId,
        userId: req.userId,
        userName: user.name,
        rating: numericRating,
        comment: String(comment).trim().slice(0, 600),
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    const stats = await reviewModel.aggregate([
      { $match: { doctorId: new mongoose.Types.ObjectId(docId) } },
      { $group: { _id: '$doctorId', avgRating: { $avg: '$rating' }, count: { $sum: 1 } } },
    ]);

    const avgRating = stats[0] ? Number(stats[0].avgRating.toFixed(1)) : 0;
    const reviewCount = stats[0] ? stats[0].count : 0;

    await doctorModel.findByIdAndUpdate(docId, { rating: avgRating, reviewCount });

    res.json({
      success: true,
      message: 'Review saved',
      review,
      rating: avgRating,
      reviewCount,
    });
  } catch (error) {
    console.error('Error in submitReview:', error.message);
    res.status(500).json({ success: false, message: error.message });
  }
};

// Online payments are unavailable until a payment provider is configured.
const payAppointment = async (req, res) => {
  res.status(501).json({
    success: false,
    message: 'Online payment is not available yet. Please pay at your appointment.',
  });
};

export {
  registerUser,
  loginUser,
  getProfile,
  updateProfile,
  bookAppointment,
  getUserAppointments,
  rescheduleAppointment,
  cancelAppointment,
  submitReview,
  payAppointment,
};
