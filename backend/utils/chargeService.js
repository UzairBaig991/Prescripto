import crypto from 'crypto';
import mongoose from 'mongoose';
import appointmentModel from '../models/appointmentModel.js';
import { addChargeFilter, addChargeUpdate, formatRs, legacyPaidFilter, legacyPaidUpdate, removeChargeFilter, removeChargeUpdate, round2 } from './billing.js';
import { expireOpenCheckout, loadAppointment, PaymentError } from './paymentService.js';

/** The same visit and key always give the same charge ID. */
export const chargeIdFor = (visitId, key) =>
  new mongoose.Types.ObjectId(crypto.createHash('sha256').update(`${visitId}|${key}`).digest('hex').slice(0, 24));

/** Add a service, lab test or medicines to a visit's bill. The same `key` is only ever added once. */
export const addCharge = async ({ appointmentId, kind, label, amount, actor, key = crypto.randomUUID() }) => {
  const visit = await loadAppointment(appointmentId);
  const id = chargeIdFor(visit._id, key);
  // Visits paid before the payment ledger existed need a real total first.
  await appointmentModel.updateOne(legacyPaidFilter(visit._id), legacyPaidUpdate);
  const charge = { _id: id, kind, label, amount: round2(amount), addedByName: actor.name, addedAt: new Date() };
  const appointment = await appointmentModel.findOneAndUpdate(addChargeFilter(visit._id, id), addChargeUpdate(charge), { returnDocument: 'after' });
  if (!appointment) {
    const latest = await loadAppointment(appointmentId);
    if (latest.charges.some((row) => row._id.equals(id))) return latest;
    throw new PaymentError(latest.cancelled ? 'This visit is cancelled, so nothing can be added to its bill' : 'This bill was refunded, so nothing can be added to it');
  }
  await expireOpenCheckout(appointment._id);
  return appointment;
};

export const removeCharge = async ({ appointmentId, chargeId, kinds = ['service'] }) => {
  const visit = await loadAppointment(appointmentId);
  const charge = visit.charges.find((row) => String(row._id) === String(chargeId));
  if (!charge) throw new PaymentError('This is no longer on the bill', 404);
  if (!kinds.includes(charge.kind)) {
    throw new PaymentError(
      charge.kind === 'lab'
        ? 'The sample for this test was already taken. Give a discount instead'
        : 'Undo this in the Pharmacy, so the stock is corrected too'
    );
  }
  const appointment = await appointmentModel.findOneAndUpdate(removeChargeFilter(visit._id, charge), removeChargeUpdate(charge), { returnDocument: 'after' });
  if (!appointment) throw new PaymentError(`${charge.label} (${formatRs(charge.amount)}) is already paid for or this bill is closed, so it can't be removed`);
  await expireOpenCheckout(appointment._id);
  return { appointment, charge };
};
