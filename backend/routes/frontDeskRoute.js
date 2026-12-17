import express from 'express';
import authStaff from '../middlewares/authStaff.js';
import {
  callVisit,
  checkInVisit,
  createDeskBooking,
  findPatients,
  getDeskDoctors,
  getDeskQueue,
  getDeskSlots,
  missVisit,
  saveVisitVitals,
} from '../controllers/frontDeskController.js';

const frontDeskRouter = express.Router();
frontDeskRouter.use(authStaff('reception'));

frontDeskRouter.get('/doctors', getDeskDoctors);
frontDeskRouter.get('/doctors/:id/slots', getDeskSlots);
frontDeskRouter.get('/patients', findPatients);
frontDeskRouter.post('/bookings', createDeskBooking);
frontDeskRouter.get('/queue', getDeskQueue);
frontDeskRouter.post('/visits/:id/check-in', checkInVisit);
frontDeskRouter.post('/visits/:id/call', callVisit);
frontDeskRouter.post('/visits/:id/vitals', authStaff('care'), saveVisitVitals);
frontDeskRouter.post('/visits/:id/no-show', missVisit);

export default frontDeskRouter;
