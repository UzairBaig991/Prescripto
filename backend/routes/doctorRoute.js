import express from 'express';
import {
  getDoctorQueue,
  callPatient,
  doctorList,
  getClinicStats,
  getDoctorSlots,
  holdDoctorSlot,
  releaseDoctorSlot,
  getDoctorReviews,
  getActiveAnnouncements,
  loginDoctor,
  getDoctorDashboard,
  getDoctorAppointments,
  getDoctorEarnings,
  completeDoctorAppointment,
  cancelDoctorAppointment,
  getDoctorProfile,
  updateDoctorProfile,
  changeDoctorPassword,
  sendDoctorAppointmentReminder,
  addDoctorFollowUpMessage,
} from '../controllers/doctorController.js';
import { getWaitlistDemand } from '../controllers/careController.js';
import { getPatientFile, openPatientRecord } from '../controllers/recordsController.js';
import authDoctor from '../middlewares/authDoctor.js';
import authUser from '../middlewares/userAuth.js';
import createRateLimiter from '../middlewares/rateLimit.js';

const loginLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 10, message: 'Too many sign-in attempts. Please wait 15 minutes and try again.' });

const doctorRouter = express.Router();

// Public routes
doctorRouter.get('/list', doctorList);
doctorRouter.get('/clinic-stats', getClinicStats);
doctorRouter.get('/announcements', getActiveAnnouncements);
doctorRouter.get('/get-slots/:id', getDoctorSlots);
doctorRouter.post('/:id/hold-slot', authUser, holdDoctorSlot);
doctorRouter.post('/:id/release-slot', authUser, releaseDoctorSlot);
doctorRouter.get('/:id/reviews', getDoctorReviews);
doctorRouter.get('/:id/waitlist-count', getWaitlistDemand);

// Doctor portal routes
doctorRouter.post('/login', loginLimiter, loginDoctor);
doctorRouter.get('/dashboard', authDoctor, getDoctorDashboard);
doctorRouter.get('/appointments', authDoctor, getDoctorAppointments);
doctorRouter.get('/earnings', authDoctor, getDoctorEarnings);
doctorRouter.get('/queue', authDoctor, getDoctorQueue);
doctorRouter.post('/appointments/:id/call', authDoctor, callPatient);
doctorRouter.get('/appointments/:id/patient', authDoctor, getPatientFile);
doctorRouter.get('/appointments/:id/records/:recordId/file', authDoctor, openPatientRecord);
doctorRouter.patch('/appointments/:id/complete', authDoctor, completeDoctorAppointment);
doctorRouter.patch('/appointments/:id/cancel', authDoctor, cancelDoctorAppointment);
doctorRouter.post('/appointments/:id/remind-email', authDoctor, sendDoctorAppointmentReminder);
doctorRouter.post('/appointments/:id/messages', authDoctor, addDoctorFollowUpMessage);
doctorRouter.get('/profile', authDoctor, getDoctorProfile);
doctorRouter.patch('/profile', authDoctor, updateDoctorProfile);
doctorRouter.post('/change-password', authDoctor, changeDoctorPassword);

export default doctorRouter;
