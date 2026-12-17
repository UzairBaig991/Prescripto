import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import mongoose from 'mongoose';
import { fileURLToPath } from 'url';
import appointmentModel from '../models/appointmentModel.js';
import paymentModel from '../models/paymentModel.js';
import cashShiftModel from '../models/cashShiftModel.js';
import notificationModel from '../models/notificationModel.js';
import { nextNumber } from '../models/counterModel.js';
import { RequestError } from './httpErrors.js';
import { getPatientAppUrl } from './passwordReset.js';
import { getStripe, stripeCurrency, toMinorUnits, fromMinorUnits } from './stripeClient.js';
import { sendPaymentReceiptEmail, sendPaymentRejectedEmail, sendRefundEmail } from './emailConfig.js';
import {
  billingSummary,
  creditFilter,
  creditUpdate,
  discountFilter,
  discountUpdate,
  drawerExpectedExpr,
  formatRs,
  legacyPaidFilter,
  legacyPaidUpdate,
  METHOD_LABELS,
  normalizeReference,
  refundFilter,
  refundUpdate,
  round2,
  uncreditFilter,
  uncreditUpdate,
  withinBalanceFilter,
} from './billing.js';

export class PaymentError extends RequestError {}

export const proofsDirectory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../private/payment-proofs'
);
export const removeProof = (file) => {
  if (file) fs.unlink(path.join(proofsDirectory, path.basename(file)), () => {});
};

const isDuplicateKey = (error) => error?.code === 11000;

const notify = (userId, title, message) =>
  notificationModel
    .create({ userId: String(userId), title, message: message.slice(0, 500), type: 'payment' })
    .catch((error) => console.error('Payment notification failed:', error.message));

const snapshotOf = (appointment) => ({
  appointmentId: String(appointment._id),
  bookingRef: appointment.bookingRef || '',
  userId: String(appointment.userId),
  patientName: appointment.userData?.name || 'Patient',
  docId: String(appointment.docId),
  doctorName: appointment.docData?.name || 'Doctor',
});

export const loadAppointment = async (appointmentId, filter = {}) => {
  if (!mongoose.Types.ObjectId.isValid(appointmentId)) throw new PaymentError('Invalid appointment', 400);
  const appointment = await appointmentModel.findOne({ _id: appointmentId, ...filter });
  if (!appointment) throw new PaymentError('Appointment not found', 404);
  return appointment;
};

/** A repeated request (double click, retry) gets the first result back. */
const findEarlier = async (requestId) => {
  if (!requestId) return null;
  const payment = await paymentModel.findOne({ requestId });
  return payment && { payment, appointment: await loadAppointment(payment.appointmentId), repeated: true };
};

/** The same request always maps to the same ledger id, so it can only be credited once. */
const ledgerIdFor = (requestId) =>
  requestId
    ? new mongoose.Types.ObjectId(crypto.createHash('sha256').update(requestId).digest('hex').slice(0, 24))
    : new mongoose.Types.ObjectId();

/** Wait briefly for an identical request that is being recorded right now. */
const awaitTwin = async (requestId, appointmentId, paymentId) => {
  if (!requestId) return null;
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const twin = await findEarlier(requestId);
    if (twin) return twin;
    const inProgress = await appointmentModel.exists({ _id: appointmentId, appliedPayments: String(paymentId) });
    if (!inProgress) return null;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return null;
};

const announceReceipt = (payment, appointment) => {
  const { balance } = billingSummary(appointment);
  let next = ' Your bill is fully paid.';
  if (appointment.cancelled) next = ' This visit was cancelled, so the clinic will arrange a refund.';
  else if (balance > 0) next = ` Remaining balance: ${formatRs(balance)}.`;
  notify(
    payment.userId,
    `Payment received (${payment.receiptNo})`,
    `${formatRs(payment.amount)} by ${METHOD_LABELS[payment.method]} for your visit with ${payment.doctorName}.${next}`
  );
  sendPaymentReceiptEmail(payment, appointment).catch(() => {});
};

// ---------- Front desk ----------

/** Add cash to (or take it from) the actor's open drawer, atomically. */
const moveDrawerCash = (actor, field, amount) =>
  cashShiftModel.findOneAndUpdate(
    {
      openedById: actor.id,
      status: 'open',
      ...(field === 'cashRefunds' ? { $expr: { $gte: [drawerExpectedExpr, amount] } } : {}),
    },
    { $inc: { [field]: amount } },
    { returnDocument: 'after' }
  );
const undoDrawerCash = (shiftId, field, amount) =>
  cashShiftModel.updateOne({ _id: shiftId }, { $inc: { [field]: -amount } });

export const recordDeskPayment = async ({
  appointmentId,
  method,
  amount,
  cashTendered = null,
  reference = '',
  note = '',
  requestId,
  actor,
}) => {
  const earlier = await findEarlier(requestId);
  if (earlier) return earlier;

  const visit = await loadAppointment(appointmentId);
  const paymentId = ledgerIdFor(requestId);

  const appointment = await appointmentModel.findOneAndUpdate(
    { ...creditFilter(visit._id, paymentId), ...withinBalanceFilter(amount) },
    creditUpdate(paymentId, amount),
    { returnDocument: 'after' }
  );
  if (!appointment) {
    const twin = await awaitTwin(requestId, visit._id, paymentId);
    if (twin) return twin;
    const latest = await loadAppointment(appointmentId);
    const { balance } = billingSummary(latest);
    if (latest.cancelled) throw new PaymentError('This visit is cancelled, so no payment can be taken');
    if (balance === 0) throw new PaymentError('This visit is already fully paid');
    throw new PaymentError(`Only ${formatRs(balance)} is still owed on this visit`);
  }

  let shift = null;
  let payment;
  try {
    if (method === 'cash') {
      shift = await moveDrawerCash(actor, 'cashSales', amount);
      if (!shift) throw new PaymentError('Open your cash drawer before taking cash');
    }
    payment = await paymentModel.create({
      _id: paymentId,
      ...snapshotOf(appointment),
      receiptNo: await nextNumber('RCT'),
      channel: 'desk',
      method,
      status: 'confirmed',
      amount,
      reference: normalizeReference(reference),
      note,
      cashTendered: method === 'cash' ? cashTendered : null,
      changeGiven: method === 'cash' && cashTendered !== null ? round2(cashTendered - amount) : null,
      shiftId: shift ? String(shift._id) : '',
      handledById: actor.id,
      handledByName: actor.name,
      confirmedAt: new Date(),
      ...(requestId ? { requestId } : {}),
    });
  } catch (error) {
    await appointmentModel.updateOne(
      { _id: appointment._id, appliedPayments: String(paymentId) },
      uncreditUpdate(paymentId, amount)
    );
    if (shift) await undoDrawerCash(shift._id, 'cashSales', amount);
    throw error;
  }

  // The bill just changed, so a card page opened earlier must not charge it too.
  await expireOpenCheckout(appointment._id);
  announceReceipt(payment, appointment);
  return { payment, appointment, repeated: false };
};

export const applyDiscount = async ({ appointmentId, discount, reason }) => {
  const visit = await loadAppointment(appointmentId);
  if (discount > visit.amount) throw new PaymentError('The discount cannot be more than the fee', 400);
  const appointment = await appointmentModel.findOneAndUpdate(
    discountFilter(visit._id, discount),
    discountUpdate(discount, reason),
    { returnDocument: 'after' }
  );
  if (!appointment) {
    throw new PaymentError('This bill is closed, or the discount is more than the amount still owed');
  }
  await expireOpenCheckout(appointment._id);
  return appointment;
};

/** Cancel a payment recorded by mistake. The visit becomes owed again. */
export const voidPayment = async ({ paymentId, reason }) => {
  const payment = await paymentModel.findOneAndUpdate(
    { _id: paymentId, kind: 'payment', status: 'confirmed', channel: { $ne: 'online' } },
    { status: 'voided', rejectionReason: reason },
    { returnDocument: 'after' }
  );
  if (!payment) {
    throw new PaymentError('Only confirmed desk or transfer payments can be voided. Refund online card payments instead');
  }
  const restore = () =>
    paymentModel.updateOne({ _id: payment._id, status: 'voided' }, { status: 'confirmed', rejectionReason: '' });

  const appointment = await appointmentModel.findOneAndUpdate(
    uncreditFilter(payment.appointmentId, payment._id, payment.amount),
    uncreditUpdate(payment._id, payment.amount),
    { returnDocument: 'after' }
  );
  if (!appointment) {
    await restore();
    throw new PaymentError('This payment has already been refunded, so it cannot be voided');
  }

  if (payment.shiftId) {
    const shift = await cashShiftModel.findOneAndUpdate(
      { _id: payment.shiftId, status: 'open', $expr: { $gte: [drawerExpectedExpr, payment.amount] } },
      { $inc: { cashSales: -payment.amount } }
    );
    if (!shift) {
      await appointmentModel.updateOne(
        creditFilter(payment.appointmentId, payment._id),
        creditUpdate(payment._id, payment.amount)
      );
      await restore();
      throw new PaymentError('The drawer this cash went into is closed or no longer holds it. Use a refund instead');
    }
  }
  notify(
    payment.userId,
    `Payment ${payment.receiptNo} voided`,
    `The ${formatRs(payment.amount)} entry for your visit with ${payment.doctorName} was voided by the clinic: ${reason}`
  );
  return { payment, appointment };
};

// ---------- Transfers reported by patients ----------

export const submitTransfer = async ({ appointment, method, amount, reference, senderName, proofFile }) => {
  const cleanReference = normalizeReference(reference);
  const alreadyUsed = await paymentModel.exists({
    method,
    reference: cleanReference,
    kind: 'payment',
    status: { $in: ['pending', 'confirmed'] },
  });
  if (alreadyUsed) throw new PaymentError('This transaction ID has already been submitted');
  try {
    return await paymentModel.create({
      ...snapshotOf(appointment),
      channel: 'transfer',
      method,
      status: 'pending',
      amount,
      reference: cleanReference,
      senderName,
      proofFile: proofFile || '',
      hasProof: Boolean(proofFile),
    });
  } catch (error) {
    if (isDuplicateKey(error)) throw new PaymentError('A payment for this visit is already being reviewed');
    throw error;
  }
};

/** Credit money that has truly arrived, even if the visit was cancelled since. */
const creditOnce = async (payment) => {
  const appointment = await appointmentModel.findOneAndUpdate(
    creditFilter(payment.appointmentId, payment._id),
    creditUpdate(payment._id, payment.amount),
    { returnDocument: 'after' }
  );
  if (appointment) announceReceipt(payment, appointment);
  return appointment;
};

/** Safe to repeat: the visit is credited at most once per payment. */
export const approveTransfer = async ({ paymentId, actor }) => {
  const existing = await paymentModel.findOne({ _id: paymentId, channel: 'transfer', kind: 'payment' });
  if (!existing) throw new PaymentError('Payment not found', 404);

  let payment = existing;
  if (existing.status === 'pending') {
    const duplicate = await paymentModel.exists({
      _id: { $ne: existing._id },
      method: existing.method,
      reference: existing.reference,
      kind: 'payment',
      status: 'confirmed',
    });
    if (duplicate) throw new PaymentError('Another confirmed payment already uses this transaction ID');
    payment = await paymentModel.findOneAndUpdate(
      { _id: existing._id, status: 'pending' },
      {
        status: 'confirmed',
        receiptNo: await nextNumber('RCT'),
        confirmedAt: new Date(),
        handledById: actor.id,
        handledByName: actor.name,
      },
      { returnDocument: 'after' }
    );
    if (!payment) throw new PaymentError('This payment was just handled by someone else');
  } else if (existing.status !== 'confirmed') {
    throw new PaymentError(`This payment is already ${existing.status}`);
  }

  const appointment = await creditOnce(payment);
  if (!appointment) throw new PaymentError('This payment is already approved');
  await expireOpenCheckout(appointment._id);
  return { payment, appointment };
};

export const rejectTransfer = async ({ paymentId, reason, actor }) => {
  const payment = await paymentModel.findOneAndUpdate(
    { _id: paymentId, channel: 'transfer', status: 'pending' },
    { status: 'rejected', rejectionReason: reason, handledById: actor.id, handledByName: actor.name },
    { returnDocument: 'after' }
  );
  if (!payment) throw new PaymentError('This payment is no longer waiting for review');
  notify(
    payment.userId,
    'Payment could not be verified',
    `Your ${METHOD_LABELS[payment.method]} payment of ${formatRs(payment.amount)} was not accepted: ${reason}. You can submit it again from My Appointments.`
  );
  const appointment = await appointmentModel.findById(payment.appointmentId);
  if (appointment) sendPaymentRejectedEmail(payment, appointment).catch(() => {});
  return payment;
};

// ---------- Online card (Stripe Checkout) ----------

const ABANDONED_START_MS = 2 * 60 * 1000;
const ALREADY_STARTING = 'A card payment is already being started. Please try again in a moment';

export const startCheckout = async (appointment) => {
  const stripe = getStripe();
  if (!stripe) throw new PaymentError('Online card payment is not set up at this clinic yet', 503);

  const open = await paymentModel
    .findOne({ appointmentId: String(appointment._id), channel: 'online', status: 'pending' })
    .select('+checkoutUrl');
  if (open?.stripeSessionId) {
    const session = await stripe.checkout.sessions.retrieve(open.stripeSessionId);
    if (session.status === 'complete') {
      await settleCheckout(session);
      throw new PaymentError('Your last card payment is being confirmed. Please refresh in a moment');
    }
    if (session.status === 'open' && open.amount === billingSummary(appointment).balance) {
      return { url: session.url || open.checkoutUrl };
    }
    if (session.status === 'open') await expireOpenCheckout(appointment._id);
    else await markCheckoutExpired(open.stripeSessionId);
  } else if (open) {
    // Created but never linked to a session: a start still in progress, or one that crashed.
    if (Date.now() - open.createdAt.getTime() < ABANDONED_START_MS) throw new PaymentError(ALREADY_STARTING);
    await paymentModel.deleteOne({ _id: open._id, status: 'pending', stripeSessionId: { $exists: false } });
  }

  // Re-read: the calls above may have settled or changed the bill.
  const latest = await loadAppointment(appointment._id);
  const { balance } = billingSummary(latest);
  if (latest.cancelled || balance <= 0) throw new PaymentError('There is nothing left to pay on this visit');

  let payment;
  try {
    payment = await paymentModel.create({
      ...snapshotOf(latest),
      channel: 'online',
      method: 'card_online',
      status: 'pending',
      amount: balance,
    });
  } catch (error) {
    if (isDuplicateKey(error)) throw new PaymentError(ALREADY_STARTING);
    throw error;
  }

  try {
    const appUrl = getPatientAppUrl();
    const session = await stripe.checkout.sessions.create(
      {
        mode: 'payment',
        client_reference_id: String(latest._id),
        customer_email: latest.userData?.email || undefined,
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: stripeCurrency(),
              unit_amount: toMinorUnits(balance),
              product_data: {
                name: `Consultation with ${latest.docData?.name || 'your doctor'}`,
                description: `Booking ${latest.bookingRef || latest._id}`,
              },
            },
          },
        ],
        metadata: { paymentId: String(payment._id) },
        payment_intent_data: { metadata: { paymentId: String(payment._id) } },
        success_url: `${appUrl}/billing?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${appUrl}/billing?checkout=cancelled`,
      },
      { idempotencyKey: `checkout-${payment._id}` }
    );
    await paymentModel.updateOne({ _id: payment._id }, { stripeSessionId: session.id, checkoutUrl: session.url || '' });
    return { url: session.url };
  } catch (error) {
    await paymentModel.deleteOne({ _id: payment._id, status: 'pending' });
    console.error('Stripe checkout could not be created:', error.message);
    throw new PaymentError('Card payment could not be started. Please try again or choose another method', 502);
  }
};

/** Record a paid Checkout session. Called by the webhook and on the patient's return. */
export const settleCheckout = async (session) => {
  const paymentId = session.metadata?.paymentId;
  if (session.payment_status !== 'paid' || !mongoose.Types.ObjectId.isValid(paymentId)) return null;
  if (String(session.currency || '').toLowerCase() !== stripeCurrency()) {
    throw new Error(`Checkout ${session.id} was paid in an unexpected currency`);
  }

  const unsettled = { _id: paymentId, channel: 'online', kind: 'payment', status: { $in: ['pending', 'expired'] } };
  if (await paymentModel.exists(unsettled)) {
    await paymentModel.updateOne(unsettled, {
      status: 'confirmed',
      receiptNo: await nextNumber('RCT'),
      amount: fromMinorUnits(session.amount_total),
      stripeSessionId: session.id,
      stripePaymentIntentId:
        typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id || '',
      handledByName: 'Stripe',
      confirmedAt: new Date(),
    });
  }
  const payment = await paymentModel.findOne({ _id: paymentId, channel: 'online', status: 'confirmed' });
  if (payment) await creditOnce(payment);
  return payment;
};

export const markCheckoutExpired = (sessionId) =>
  paymentModel.updateOne({ stripeSessionId: sessionId, status: 'pending' }, { status: 'expired' });

/** Close a card page that should no longer be paid (visit cancelled or bill changed). */
export const expireOpenCheckout = async (appointmentId) => {
  try {
    const stripe = getStripe();
    if (!stripe) return;
    const open = await paymentModel.findOne({
      appointmentId: String(appointmentId),
      channel: 'online',
      status: 'pending',
      stripeSessionId: { $type: 'string' },
    });
    if (!open) return;
    await stripe.checkout.sessions.expire(open.stripeSessionId);
    await markCheckoutExpired(open.stripeSessionId);
  } catch (error) {
    // Already paid or expired: the webhook or the patient's return settles it.
    console.error('Open checkout was not expired:', error.message);
  }
};

// ---------- Refunds ----------

/** Errors that prove Stripe did not make the refund, so our hold can be released. */
const DEFINITE_STRIPE_FAILURES = new Set([
  'StripeInvalidRequestError',
  'StripeCardError',
  'StripeAuthenticationError',
  'StripePermissionError',
  'StripeRateLimitError',
]);

const releaseRefund = async (appointmentId, amount, sourceId) => {
  await appointmentModel.updateOne({ _id: appointmentId }, refundUpdate(-amount));
  if (sourceId) await paymentModel.updateOne({ _id: sourceId }, { $inc: { refundedAmount: -amount } });
};

const announceRefund = (refund, appointment) => {
  notify(
    refund.userId,
    `Refund issued (${refund.receiptNo})`,
    `${formatRs(refund.amount)} was refunded by ${METHOD_LABELS[refund.method]} for your visit with ${refund.doctorName}.`
  );
  sendRefundEmail(refund, appointment).catch(() => {});
};

/** Ask Stripe for the refund. The fixed idempotency key makes retries safe. */
const sendStripeRefund = async (refund, source) => {
  const stripe = getStripe();
  let outcome = null;
  try {
    if (!stripe) throw new Error('STRIPE_SECRET_KEY is not set');
    outcome = await stripe.refunds.create(
      {
        payment_intent: source.stripePaymentIntentId,
        amount: toMinorUnits(refund.amount),
        metadata: { refundId: String(refund._id) },
      },
      { idempotencyKey: `refund-${refund._id}` }
    );
  } catch (error) {
    console.error('Stripe refund failed:', error.message);
    if (!DEFINITE_STRIPE_FAILURES.has(error.type)) {
      throw new PaymentError('Stripe did not confirm the refund. It is marked as processing: retry it from Payments', 502);
    }
  }
  if (!outcome || ['failed', 'canceled'].includes(outcome.status)) {
    const claimed = await paymentModel.findOneAndUpdate(
      { _id: refund._id, status: 'processing' },
      { status: 'rejected', rejectionReason: 'Declined by Stripe' }
    );
    if (claimed) await releaseRefund(refund.appointmentId, refund.amount, source._id);
    throw new PaymentError('Stripe declined this refund. Try another refund method', 502);
  }
  const confirmed = await paymentModel.findOneAndUpdate(
    { _id: refund._id, status: 'processing' },
    { status: 'confirmed', receiptNo: await nextNumber('RFD'), confirmedAt: new Date() },
    { returnDocument: 'after' }
  );
  return confirmed || paymentModel.findById(refund._id);
};

export const refundVisit = async ({ appointmentId, method, amount, reference = '', reason, requestId, actor }) => {
  const earlier = await findEarlier(requestId);
  if (earlier) return earlier;

  const visit = await loadAppointment(appointmentId);
  await appointmentModel.updateOne(legacyPaidFilter(visit._id), legacyPaidUpdate);

  const appointment = await appointmentModel.findOneAndUpdate(
    refundFilter(visit._id, amount),
    refundUpdate(amount),
    { returnDocument: 'after' }
  );
  if (!appointment) {
    const twin = await findEarlier(requestId);
    if (twin) return twin;
    const { held, balance } = billingSummary(await loadAppointment(appointmentId));
    if (balance > 0) {
      throw new PaymentError('This visit is not fully paid. Cancel it first, or void the payment if it was a mistake');
    }
    throw new PaymentError(held > 0 ? `At most ${formatRs(held)} can be refunded` : 'There is nothing to refund');
  }

  const online = method === 'card_online';
  let source = null;
  let shift = null;
  let refund;
  try {
    if (online) {
      source = await paymentModel
        .findOneAndUpdate(
          {
            appointmentId: String(appointment._id),
            channel: 'online',
            kind: 'payment',
            status: 'confirmed',
            $expr: { $gte: [{ $round: [{ $subtract: ['$amount', '$refundedAmount'] }, 2] }, amount] },
          },
          { $inc: { refundedAmount: amount } },
          { returnDocument: 'after' }
        )
        .select('+stripePaymentIntentId');
      if (!source) throw new PaymentError('No online card payment on this visit covers that amount');
    }
    if (method === 'cash') {
      shift = await moveDrawerCash(actor, 'cashRefunds', amount);
      if (!shift) throw new PaymentError('Your cash drawer is closed or does not hold enough cash');
    }
    refund = await paymentModel.create({
      ...snapshotOf(appointment),
      ...(online ? {} : { receiptNo: await nextNumber('RFD'), confirmedAt: new Date() }),
      kind: 'refund',
      channel: online ? 'online' : 'desk',
      method,
      status: online ? 'processing' : 'confirmed',
      amount,
      // For card refunds this is the ledger id of the payment being returned.
      reference: online ? String(source._id) : normalizeReference(reference),
      note: reason,
      shiftId: shift ? String(shift._id) : '',
      handledById: actor.id,
      handledByName: actor.name,
      ...(requestId ? { requestId } : {}),
    });
  } catch (error) {
    await releaseRefund(appointment._id, amount, source?._id);
    if (shift) await undoDrawerCash(shift._id, 'cashRefunds', amount);
    const winner = isDuplicateKey(error) ? await findEarlier(requestId) : null;
    if (winner) return winner;
    throw error;
  }

  if (online) refund = await sendStripeRefund(refund, source);
  announceRefund(refund, appointment);
  return { payment: refund, appointment, repeated: false };
};

/** Finish a card refund whose result was never received. */
export const retryRefund = async (paymentId) => {
  const refund = await paymentModel.findOne({ _id: paymentId, kind: 'refund', status: 'processing' });
  if (!refund) throw new PaymentError('This refund is not waiting for Stripe');
  const source = await paymentModel.findById(refund.reference).select('+stripePaymentIntentId');
  const confirmed = await sendStripeRefund(refund, source);
  const appointment = await loadAppointment(refund.appointmentId);
  announceRefund(confirmed, appointment);
  return confirmed;
};
