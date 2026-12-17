import express from 'express';
import {
  setDoctorTimeOff,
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
  getPatients,
  getContactMessages,
  updateMessageStatus,
  sendAdminAppointmentReminder,
  getCommunicationsStatus,
  sendTestEmail,
  sendTestWhatsApp,
  getAnnouncementsAdmin,
  createAnnouncement,
  toggleAnnouncement,
  deleteAnnouncement,
  triggerProviderCoverage,
} from '../controllers/adminController.js';
import upload from '../middlewares/multer.js';
import verifyFile from '../middlewares/verifyFile.js';
import authAdmin from '../middlewares/authAdmin.js';
import createRateLimiter from '../middlewares/rateLimit.js';

const loginLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 20, message: 'Too many sign-in attempts. Please wait 15 minutes and try again.' });

const adminRouter = express.Router();

adminRouter.post('/login', loginLimiter, loginAdmin);
adminRouter.post('/add-doctor', authAdmin, upload.single('image'), verifyFile, addDoctor);
adminRouter.get('/doctors', authAdmin, getDoctors);
adminRouter.get('/dashboard', authAdmin, getDashboardData);
adminRouter.get('/appointments', authAdmin, getAppointments);
adminRouter.patch('/appointments/:id/complete', authAdmin, markAppointmentCompleted);
adminRouter.patch('/appointments/:id/cancel', authAdmin, cancelAppointmentAdmin);
adminRouter.post('/appointments/:id/remind-email', authAdmin, sendAdminAppointmentReminder);
adminRouter.delete('/delete-doctor/:id', authAdmin, deleteDoctor);
adminRouter.patch('/update-doctor/:id', authAdmin, upload.single('image'), verifyFile, updateDoctor);
adminRouter.patch('/toggle-availability/:id', authAdmin, toggleAvailability);
adminRouter.put('/doctors/:id/time-off', authAdmin, setDoctorTimeOff);
adminRouter.post('/doctors/:id/coverage-alert', authAdmin, triggerProviderCoverage);
adminRouter.get('/patients', authAdmin, getPatients);
adminRouter.get('/messages', authAdmin, getContactMessages);
adminRouter.patch('/messages/:id/status', authAdmin, updateMessageStatus);
adminRouter.get('/communications/status', authAdmin, getCommunicationsStatus);
adminRouter.post('/communications/test-email', authAdmin, sendTestEmail);
adminRouter.post('/communications/test-whatsapp', authAdmin, sendTestWhatsApp);
adminRouter.get('/announcements', authAdmin, getAnnouncementsAdmin);
adminRouter.post('/announcements', authAdmin, createAnnouncement);
adminRouter.patch('/announcements/:id/toggle', authAdmin, toggleAnnouncement);
adminRouter.delete('/announcements/:id', authAdmin, deleteAnnouncement);

export default adminRouter;
