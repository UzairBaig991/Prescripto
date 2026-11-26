import express from 'express';
import {
  addDoctor,
  loginAdmin,
  getDoctors,
  deleteDoctor,
  updateDoctor,
  toggleAvailability,
  getDashboardData,
  getAppointments,
  markAppointmentCompleted,
  cancelAppointmentAdmin,
  markAppointmentPaid,
} from '../controllers/adminController.js';
import upload from '../middlewares/multer.js';
import authAdmin from '../middlewares/authAdmin.js';

const adminRouter = express.Router();

adminRouter.post('/login', loginAdmin);
adminRouter.post('/add-doctor', authAdmin, upload.single('image'), addDoctor);
adminRouter.get('/doctors', authAdmin, getDoctors);
adminRouter.get('/dashboard', authAdmin, getDashboardData);
adminRouter.get('/appointments', authAdmin, getAppointments);
adminRouter.patch('/appointments/:id/complete', authAdmin, markAppointmentCompleted);
adminRouter.patch('/appointments/:id/cancel', authAdmin, cancelAppointmentAdmin);
adminRouter.patch('/appointments/:id/pay', authAdmin, markAppointmentPaid);
adminRouter.delete('/delete-doctor/:id', authAdmin, deleteDoctor);
adminRouter.patch('/update-doctor/:id', authAdmin, upload.single('image'), updateDoctor);
adminRouter.patch('/toggle-availability/:id', authAdmin, toggleAvailability);

export default adminRouter;
