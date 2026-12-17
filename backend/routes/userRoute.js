import express from 'express';
import {
  getQueuePosition,
  registerUser,
  loginUser,
  getProfile,
  updateProfile,
  bookAppointment,
  getUserAppointments,
  getAppointmentReceiptByRef,
  rescheduleAppointment,
  cancelAppointment,
  submitReview,
  toggleFavoriteDoctor,
  changeUserPassword,
  submitContactMessage,
  getUserNotifications,
  markNotificationsRead,
  getUserVitals,
  addUserVital,
  deleteUserVital,
  getUserMedications,
  addUserMedication,
  toggleMedicationTakenToday,
  deleteUserMedication,
  switchAppointmentMode,
  addUserFollowUpMessage,
} from '../controllers/userController.js';
import { joinWaitlist, getMyWaitlist, leaveWaitlist } from '../controllers/careController.js';
import { exportMyData, forgotPassword, resetPassword, logoutAllDevices } from '../controllers/accountController.js';
import authUser from '../middlewares/userAuth.js';
import upload from '../middlewares/multer.js';
import uploadRecord from '../middlewares/medicalRecordUpload.js';
import verifyFile from '../middlewares/verifyFile.js';
import { addMyRecord, deleteMyRecord, listMyRecords, openMyRecord } from '../controllers/recordsController.js';
import { addFamilyMember, listFamily, removeFamilyMember, updateFamilyMember } from '../controllers/familyController.js';
import { listMyLab } from '../controllers/labController.js';
import { listMyLetters } from '../controllers/letterController.js';
import createRateLimiter from '../middlewares/rateLimit.js';

const userRouter = express.Router();
const authLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 25, message: 'Too many authentication attempts. Please wait a few minutes.' });
const resetLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 6, message: 'Too many password reset attempts. Please wait 15 minutes and try again.' });
const contactLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 10, message: 'Too many inquiries sent. Please try again later.' });

const uploadLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 30, message: 'Too many uploads. Please try again later.' });

userRouter.post('/register', authLimiter, registerUser);
userRouter.post('/login', authLimiter, loginUser);
userRouter.post('/contact', contactLimiter, submitContactMessage);
userRouter.post('/forgot-password', resetLimiter, forgotPassword);
userRouter.post('/reset-password', resetLimiter, resetPassword);
userRouter.post('/logout-all', authUser, logoutAllDevices);
userRouter.get('/export', authUser, exportMyData);
userRouter.get('/family', authUser, listFamily);
userRouter.post('/family', authUser, addFamilyMember);
userRouter.patch('/family/:id', authUser, updateFamilyMember);
userRouter.delete('/family/:id', authUser, removeFamilyMember);
userRouter.get('/lab-orders', authUser, listMyLab);
userRouter.get('/letters', authUser, listMyLetters);
userRouter.get('/get-profile', authUser, getProfile);
userRouter.post('/update-profile', authUser, upload.single('image'), verifyFile, updateProfile);
userRouter.post('/change-password', authUser, changeUserPassword);
userRouter.post('/favorites/toggle', authUser, toggleFavoriteDoctor);
userRouter.post('/book-appointment', authUser, bookAppointment);
userRouter.get('/my-appointments', authUser, getUserAppointments);
userRouter.get('/appointment-receipt/:bookingRef', authUser, getAppointmentReceiptByRef);
userRouter.post('/reschedule-appointment', authUser, rescheduleAppointment);
userRouter.post('/cancel-appointment', authUser, cancelAppointment);
userRouter.get('/appointments/:id/queue', authUser, getQueuePosition);
userRouter.get('/records', authUser, listMyRecords);
userRouter.post('/records', authUser, uploadLimiter, uploadRecord.single('file'), verifyFile, addMyRecord);
userRouter.get('/records/:id/file', authUser, openMyRecord);
userRouter.delete('/records/:id', authUser, deleteMyRecord);
userRouter.patch('/appointments/:id/switch-mode', authUser, switchAppointmentMode);
userRouter.post('/appointments/:id/messages', authUser, addUserFollowUpMessage);
userRouter.post('/reviews', authUser, submitReview);
userRouter.get('/notifications', authUser, getUserNotifications);
userRouter.patch('/notifications/read-all', authUser, markNotificationsRead);
userRouter.get('/vitals', authUser, getUserVitals);
userRouter.post('/vitals', authUser, addUserVital);
userRouter.delete('/vitals/:id', authUser, deleteUserVital);
userRouter.get('/medications', authUser, getUserMedications);
userRouter.post('/medications', authUser, addUserMedication);
userRouter.patch('/medications/:id/toggle-today', authUser, toggleMedicationTakenToday);
userRouter.delete('/medications/:id', authUser, deleteUserMedication);
userRouter.get('/waitlist', authUser, getMyWaitlist);
userRouter.post('/waitlist', authUser, joinWaitlist);
userRouter.delete('/waitlist/:id', authUser, leaveWaitlist);

export default userRouter;
