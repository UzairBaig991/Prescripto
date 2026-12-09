import express from 'express';
import {
  registerUser,
  loginUser,
  getProfile,
  updateProfile,
  bookAppointment,
  getUserAppointments,
  rescheduleAppointment,
  cancelAppointment,
  submitReview,
  toggleFavoriteDoctor,
  changeUserPassword,
  submitContactMessage,
  getUserNotifications,
  markNotificationsRead,
  payAppointment,
} from '../controllers/userController.js';
import authUser from '../middlewares/userAuth.js';
import upload from '../middlewares/multer.js';

const userRouter = express.Router();

userRouter.post('/register', registerUser);
userRouter.post('/login', loginUser);
userRouter.post('/contact', submitContactMessage);
userRouter.get('/get-profile', authUser, getProfile);
userRouter.post('/update-profile', authUser, upload.single('image'), updateProfile);
userRouter.post('/change-password', authUser, changeUserPassword);
userRouter.post('/favorites/toggle', authUser, toggleFavoriteDoctor);
userRouter.post('/book-appointment', authUser, bookAppointment);
userRouter.get('/my-appointments', authUser, getUserAppointments);
userRouter.post('/reschedule-appointment', authUser, rescheduleAppointment);
userRouter.post('/cancel-appointment', authUser, cancelAppointment);
userRouter.post('/reviews', authUser, submitReview);
userRouter.get('/notifications', authUser, getUserNotifications);
userRouter.patch('/notifications/read-all', authUser, markNotificationsRead);
userRouter.post('/pay-appointment', authUser, payAppointment);

export default userRouter;
