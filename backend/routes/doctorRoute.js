import express from 'express';
import {
  doctorList,
  getDoctorSlots,
  getDoctorReviews,
  loginDoctor,
  getDoctorDashboard,
  getDoctorAppointments,
  completeDoctorAppointment,
  cancelDoctorAppointment,
  getDoctorProfile,
  updateDoctorProfile,
  changeDoctorPassword,
} from '../controllers/doctorController.js';
import authDoctor from '../middlewares/authDoctor.js';

const doctorRouter = express.Router();

// Public routes
doctorRouter.get('/list', doctorList);
doctorRouter.get('/get-slots/:id', getDoctorSlots);
doctorRouter.get('/:id/reviews', getDoctorReviews);

// Doctor portal routes
doctorRouter.post('/login', loginDoctor);
doctorRouter.get('/dashboard', authDoctor, getDoctorDashboard);
doctorRouter.get('/appointments', authDoctor, getDoctorAppointments);
doctorRouter.patch('/appointments/:id/complete', authDoctor, completeDoctorAppointment);
doctorRouter.patch('/appointments/:id/cancel', authDoctor, cancelDoctorAppointment);
doctorRouter.get('/profile', authDoctor, getDoctorProfile);
doctorRouter.patch('/profile', authDoctor, updateDoctorProfile);
doctorRouter.post('/change-password', authDoctor, changeDoctorPassword);

export default doctorRouter;
