import paymentModel from '../models/paymentModel.js';
import paymentSettingsModel from '../models/paymentSettingsModel.js';
import { sendServerError } from '../utils/httpErrors.js';
import { billingSummary, formatRs, METHOD_LABELS, normalizeReference, parseAmount, TRANSFER_METHODS } from '../utils/billing.js';
import { getStripe, isStripeConfigured } from '../utils/stripeClient.js';
import {
  loadAppointment,
  markCheckoutExpired,
  PaymentError,
  removeProof,
  settleCheckout,
  startCheckout,
  submitTransfer,
} from '../utils/paymentService.js';

export const sendPaymentError = (res, error) =>
  error instanceof PaymentError
    ? res.status(error.status).json({ success: false, message: error.message })
    : sendServerError(res, error);

const enabledTransferMethods = async () => {
  const settings = await paymentSettingsModel.findOne({ key: 'clinic' }).lean();
  return TRANSFER_METHODS.filter((method) => settings?.[method]?.enabled && settings[method].accountNumber).map(
    (method) => ({
      method,
      label: METHOD_LABELS[method],
      accountTitle: settings[method].accountTitle || '',
      accountNumber: settings[method].accountNumber,
      bankName: settings[method].bankName || '',
      instructions: settings[method].instructions || '',
    })
  );
};

// How this clinic can be paid from home
export const getPaymentMethods = async (req, res) => {
  try {
    res.json({ success: true, onlineCard: isStripeConfigured(), transfers: await enabledTransferMethods() });
  } catch (error) {
    sendServerError(res, error);
  }
};

// The patient's payment history (abandoned card pages are left out)
export const getMyPayments = async (req, res) => {
  try {
    const payments = await paymentModel
      .find({
        userId: req.userId,
        $nor: [{ channel: 'online', kind: 'payment', status: { $in: ['pending', 'expired'] } }],
      })
      .select('-requestId -stripeSessionId -shiftId -handledById -handledByName')
      .sort({ createdAt: -1 })
      .limit(200);
    res.json({ success: true, payments });
  } catch (error) {
    sendServerError(res, error);
  }
};

const payableVisit = async (req) => {
  const appointment = await loadAppointment(req.body?.appointmentId, { userId: req.userId });
  if (appointment.cancelled) throw new PaymentError('This visit is cancelled');
  if (billingSummary(appointment).balance <= 0) throw new PaymentError('There is nothing left to pay on this visit');
  const reviewing = await paymentModel.exists({
    appointmentId: String(appointment._id),
    channel: 'transfer',
    status: 'pending',
  });
  if (reviewing) throw new PaymentError('A payment for this visit is already being reviewed');
  return appointment;
};

// Start a card payment on Stripe's hosted page
export const createCheckout = async (req, res) => {
  try {
    const { url } = await startCheckout(await payableVisit(req));
    res.json({ success: true, url });
  } catch (error) {
    sendPaymentError(res, error);
  }
};

// Called when the patient returns from Stripe. The result is read from Stripe,
// never from the browser, and repeating it changes nothing.
export const confirmCheckout = async (req, res) => {
  try {
    const sessionId = String(req.body?.sessionId || '');
    const owned = await paymentModel.exists({ stripeSessionId: sessionId, userId: req.userId });
    const stripe = getStripe();
    if (!owned || !stripe) throw new PaymentError('Payment not found', 404);
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    const payment = await settleCheckout(session);
    res.json({
      success: true,
      paid: Boolean(payment),
      message: payment ? `Payment of ${formatRs(payment.amount)} received` : 'Your payment is still being processed',
      receiptNo: payment?.receiptNo || '',
    });
  } catch (error) {
    sendPaymentError(res, error);
  }
};

// Patient reports an Easypaisa / JazzCash / bank transfer for staff to verify
export const reportTransfer = async (req, res) => {
  const proofFile = req.file?.filename || '';
  try {
    const appointment = await payableVisit(req);
    const method = String(req.body?.method || '');
    const enabled = await enabledTransferMethods();
    if (!enabled.some((option) => option.method === method)) {
      throw new PaymentError('This payment method is not available', 400);
    }
    const amount = parseAmount(req.body?.amount);
    const { balance } = billingSummary(appointment);
    if (amount === null) throw new PaymentError('Please enter the amount you sent', 400);
    if (amount > balance) throw new PaymentError(`Only ${formatRs(balance)} is owed on this visit`, 400);
    const reference = normalizeReference(req.body?.reference);
    if (!/^[A-Z0-9/_-]{4,80}$/.test(reference)) {
      throw new PaymentError('Please enter the transaction ID from your receipt', 400);
    }
    const payment = await submitTransfer({
      appointment,
      method,
      amount,
      reference,
      senderName: String(req.body?.senderName || '').trim().slice(0, 80),
      proofFile,
    });
    res.status(201).json({
      success: true,
      message: 'Payment submitted. We will notify you once the clinic has verified it.',
      payment: { _id: payment._id, status: payment.status, amount: payment.amount, method: payment.method },
    });
  } catch (error) {
    removeProof(proofFile);
    sendPaymentError(res, error);
  }
};

// Stripe webhook. Needs the raw request body, so it is mounted before the JSON parser.
export const stripeWebhook = async (req, res) => {
  const stripe = getStripe();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !secret) return res.status(503).json({ success: false, message: 'Webhook is not configured' });

  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, req.headers['stripe-signature'], secret);
  } catch (error) {
    console.error('Stripe webhook rejected:', error.message);
    return res.status(400).json({ success: false, message: 'Invalid signature' });
  }

  try {
    const session = event.data.object;
    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
      await settleCheckout(session);
    } else if (event.type === 'checkout.session.expired' || event.type === 'checkout.session.async_payment_failed') {
      await markCheckoutExpired(session.id);
    }
    return res.json({ received: true });
  } catch (error) {
    // A 500 makes Stripe deliver the event again later.
    return sendServerError(res, error);
  }
};
