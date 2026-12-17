import express from 'express';
import authStaff from '../middlewares/authStaff.js';
import { createExpense, listExpenses, voidExpense } from '../controllers/expenseController.js';
import { createService, listServices, updateService } from '../controllers/serviceController.js';
import {
  addCashMovement,
  addVisitCharge,
  approvePayment,
  closeShift,
  collectPayment,
  getAuditLog,
  getCurrentShift,
  getDeskVisits,
  getPaymentProof,
  getPaymentSettings,
  getPerformance,
  removeVisitCharge,
  getReport,
  getSession,
  getVisitBilling,
  listPayments,
  listShifts,
  openShift,
  refundPayment,
  rejectPayment,
  retryCardRefund,
  setDiscount,
  updatePaymentSettings,
  voidRecordedPayment,
} from '../controllers/financeController.js';
import { createStaff, listStaff, updateStaff } from '../controllers/staffController.js';

const financeRouter = express.Router();
const desk = authStaff('desk');
const finance = authStaff('finance');
const owner = authStaff('owner');

financeRouter.get('/session', desk, getSession);

// Cash desk
financeRouter.get('/visits', desk, getDeskVisits);
financeRouter.get('/visits/:id', desk, getVisitBilling);
financeRouter.post('/visits/:id/collect', desk, collectPayment);
financeRouter.post('/visits/:id/charges', desk, addVisitCharge);
financeRouter.delete('/visits/:id/charges/:chargeId', desk, removeVisitCharge);
financeRouter.post('/visits/:id/discount', finance, setDiscount);
financeRouter.post('/visits/:id/refund', finance, refundPayment);

// Cash drawer
financeRouter.get('/shifts', desk, listShifts);
financeRouter.post('/shifts', desk, openShift);
financeRouter.get('/shifts/current', desk, getCurrentShift);
financeRouter.post('/shifts/current/movements', desk, addCashMovement);
financeRouter.post('/shifts/:id/close', desk, closeShift);

// Ledger
financeRouter.get('/payments', desk, listPayments);
financeRouter.get('/payments/:id/proof', finance, getPaymentProof);
financeRouter.post('/payments/:id/approve', finance, approvePayment);
financeRouter.post('/payments/:id/reject', finance, rejectPayment);
financeRouter.post('/payments/:id/void', finance, voidRecordedPayment);
financeRouter.post('/payments/:id/retry-refund', finance, retryCardRefund);
financeRouter.get('/report', finance, getReport);
financeRouter.get('/performance', finance, getPerformance);

// Money spent
financeRouter.get('/expenses', finance, listExpenses);
financeRouter.post('/expenses', finance, createExpense);
financeRouter.post('/expenses/:id/void', finance, voidExpense);

// Price list
financeRouter.get('/services', desk, listServices);
financeRouter.post('/services', finance, createService);
financeRouter.patch('/services/:id', finance, updateService);

// Owner
financeRouter.get('/settings', owner, getPaymentSettings);
financeRouter.put('/settings', owner, updatePaymentSettings);
financeRouter.get('/staff', owner, listStaff);
financeRouter.post('/staff', owner, createStaff);
financeRouter.patch('/staff/:id', owner, updateStaff);
financeRouter.get('/audit', owner, getAuditLog);

export default financeRouter;
