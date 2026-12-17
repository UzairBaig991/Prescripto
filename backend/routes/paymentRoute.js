import express from 'express';
import authUser from '../middlewares/userAuth.js';
import uploadProof from '../middlewares/paymentProof.js';
import verifyFile from '../middlewares/verifyFile.js';
import createRateLimiter from '../middlewares/rateLimit.js';
import {
  confirmCheckout,
  createCheckout,
  getMyPayments,
  getPaymentMethods,
  reportTransfer,
} from '../controllers/patientPaymentController.js';

const paymentRouter = express.Router();
// Counted per patient: many people can share one network address.
const payLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: 'Too many payment attempts. Please wait a few minutes.',
  keyGenerator: (req) => req.userId,
});

paymentRouter.get('/methods', authUser, getPaymentMethods);
paymentRouter.get('/mine', authUser, getMyPayments);
paymentRouter.post('/checkout', authUser, payLimiter, createCheckout);
paymentRouter.post('/checkout/confirm', authUser, confirmCheckout);
paymentRouter.post('/transfer', authUser, payLimiter, uploadProof.single('proof'), verifyFile, reportTransfer);

export default paymentRouter;
