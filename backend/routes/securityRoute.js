import express from 'express';
import authDoctor from '../middlewares/authDoctor.js';
import authStaff from '../middlewares/authStaff.js';
import createRateLimiter from '../middlewares/rateLimit.js';
import { disableTwoFactor, enableTwoFactor, getTwoFactor, resetTwoFactor, setupTwoFactor } from '../controllers/securityController.js';

const securityRouter = express.Router();
const limiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 20, message: 'Too many attempts. Please wait 15 minutes and try again.' });
const anyStaff = authStaff();
const signedIn = (req, res, next) => (req.headers.dtoken ? authDoctor(req, res, next) : anyStaff(req, res, next));

securityRouter.get('/two-factor', signedIn, getTwoFactor);
securityRouter.post('/two-factor/setup', signedIn, limiter, setupTwoFactor);
securityRouter.post('/two-factor/enable', signedIn, limiter, enableTwoFactor);
securityRouter.post('/two-factor/disable', signedIn, limiter, disableTwoFactor);
securityRouter.post('/two-factor/reset/:type/:id', authStaff('owner'), resetTwoFactor);

export default securityRouter;
