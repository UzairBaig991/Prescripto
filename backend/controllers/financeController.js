import path from 'path';
import mongoose from 'mongoose';
import appointmentModel from '../models/appointmentModel.js';
import paymentModel, { PAYMENT_METHODS } from '../models/paymentModel.js';
import cashShiftModel from '../models/cashShiftModel.js';
import paymentSettingsModel from '../models/paymentSettingsModel.js';
import serviceModel from '../models/serviceModel.js';
import { addCharge, removeCharge } from '../utils/chargeService.js';
import { summarizePerformance } from '../utils/performance.js';
import auditLogModel from '../models/auditLogModel.js';
import { route, sendServerError } from '../utils/httpErrors.js';
import { logAudit } from '../utils/auditLog.js';
import { spendingBetween } from './expenseController.js';
import { can, ROLE_PERMISSIONS } from '../middlewares/authStaff.js';
import { isStripeConfigured } from '../utils/stripeClient.js';
import { localDateKey } from '../utils/reminderScheduler.js';
import { escapeRegex } from '../utils/appointmentSearch.js';
import {
  billingSummary,
  DESK_METHODS,
  drawerExpected,
  drawerExpectedExpr,
  formatRs,
  METHOD_LABELS,
  parseAmount,
  round2,
  TRANSFER_METHODS,
} from '../utils/billing.js';
import {
  applyDiscount,
  approveTransfer,
  loadAppointment,
  PaymentError,
  proofsDirectory,
  recordDeskPayment,
  refundVisit,
  rejectTransfer,
  retryRefund,
  voidPayment,
} from '../utils/paymentService.js';

const text = (value, max) => String(value ?? '').trim().slice(0, max);
const requestIdFrom = (body) => {
  const id = String(body?.requestId || '');
  return /^[\w-]{8,64}$/.test(id) ? id : undefined;
};
const requireReason = (body, what) => {
  const reason = text(body?.reason, 200);
  if (reason.length < 3) throw new PaymentError(`Please give a reason for ${what}`, 400);
  return reason;
};
const requireId = (id) => {
  if (!mongoose.Types.ObjectId.isValid(id)) throw new PaymentError('Invalid ID', 400);
  return id;
};

/** Only what the desk needs: no diagnosis, notes or chat reach a cashier. */
const deskVisit = (appointment) => ({
  _id: appointment._id,
  bookingRef: appointment.bookingRef,
  patientName: appointment.userData?.name || 'Patient',
  patientPhone: appointment.userData?.phone || '',
  doctorName: appointment.docData?.name || 'Doctor',
  speciality: appointment.docData?.speciality || '',
  slotDate: appointment.slotDate,
  slotTime: appointment.slotTime,
  cancelled: appointment.cancelled,
  noShow: Boolean(appointment.noShow),
  isCompleted: appointment.isCompleted,
  discountReason: appointment.discountReason || '',
  paymentPreference: appointment.preVisitIntake?.preferredPaymentMethod || 'clinic_pay',
  insuranceProvider: appointment.preVisitIntake?.insuranceProvider || '',
  charges: (appointment.charges || []).map(({ _id, kind, label, amount }) => ({ _id, kind, label, amount })),
  billing: billingSummary(appointment),
});
const DESK_FIELDS =
  'bookingRef userData.name userData.phone docData.name docData.speciality slotDate slotTime amount charges amountPaid amountRefunded discountAmount discountReason payment cancelled noShow isCompleted preVisitIntake';

export const getSession = route(async (req, res) => {
  res.json({ success: true, actor: req.actor, permissions: ROLE_PERMISSIONS[req.actor.role] });
});

// ---------- Cash desk ----------

const LIST_LIMIT = 60;

export const getDeskVisits = route(async (req, res) => {
  const query = text(req.query.q, 60);
  const view = ['today', 'due', 'refund'].includes(req.query.view) ? req.query.view : 'today';

  let filter;
  if (query) {
    const pattern = { $regex: escapeRegex(query), $options: 'i' };
    filter = {
      $or: [
        { bookingRef: pattern },
        { 'userData.name': pattern },
        { 'userData.phone': pattern },
        { 'docData.name': pattern },
      ],
    };
  } else if (view === 'due') {
    filter = { cancelled: false, payment: { $ne: true }, slotDate: { $lte: localDateKey(new Date()) } };
  } else if (view === 'refund') {
    filter = {
      cancelled: true,
      noShow: { $ne: true },
      $or: [
        { $expr: { $gt: [{ $ifNull: ['$amountPaid', 0] }, { $ifNull: ['$amountRefunded', 0] }] } },
        { payment: true },
      ],
    };
  } else {
    filter = { cancelled: false, slotDate: localDateKey(new Date()) };
  }

  const visits = await appointmentModel
    .find(filter)
    .select(DESK_FIELDS)
    .sort(view === 'today' && !query ? { slotTime: 1 } : { slotDate: -1, slotTime: -1 })
    .limit(LIST_LIMIT);
  const rows = visits.map(deskVisit);
  res.json({
    success: true,
    visits:
      !query && view === 'due'
        ? rows.filter((visit) => visit.billing.balance > 0)
        : !query && view === 'refund'
          ? rows.filter((visit) => visit.billing.held > 0)
          : rows,
  });
});

export const getVisitBilling = route(async (req, res) => {
  const appointment = await loadAppointment(req.params.id);
  const payments = await paymentModel
    .find({
      appointmentId: String(appointment._id),
      $nor: [{ channel: 'online', kind: 'payment', status: { $in: ['pending', 'expired'] } }],
    })
    .sort({ createdAt: 1 });
  res.json({ success: true, visit: deskVisit(appointment), payments });
});

export const collectPayment = route(async (req, res) => {
  const method = String(req.body?.method || '');
  if (!DESK_METHODS.includes(method)) throw new PaymentError('Please choose a payment method', 400);
  const amount = parseAmount(req.body?.amount);
  if (amount === null) throw new PaymentError('Please enter a valid amount', 400);

  let cashTendered = null;
  if (method === 'cash') {
    cashTendered = req.body?.cashTendered ? parseAmount(req.body.cashTendered) : amount;
    if (cashTendered === null || cashTendered < amount) {
      throw new PaymentError('The cash received is less than the amount being paid', 400);
    }
  }
  const reference = text(req.body?.reference, 80);
  if (method !== 'cash' && reference.length < 3) {
    throw new PaymentError('Please enter the slip, transaction or claim number', 400);
  }

  const { payment, appointment, repeated } = await recordDeskPayment({
    appointmentId: req.params.id,
    method,
    amount,
    cashTendered,
    reference,
    note: text(req.body?.note, 300),
    requestId: requestIdFrom(req.body),
    actor: req.actor,
  });
  if (!repeated) {
    await logAudit(
      req.actor,
      'payment.collected',
      `Took ${formatRs(payment.amount)} (${METHOD_LABELS[method]}) from ${payment.patientName}, receipt ${payment.receiptNo}`,
      payment._id
    );
  }
  res.status(repeated ? 200 : 201).json({
    success: true,
    message: `${formatRs(payment.amount)} recorded. Receipt ${payment.receiptNo}`,
    payment,
    visit: deskVisit(appointment),
  });
});

export const setDiscount = route(async (req, res) => {
  const discount = parseAmount(req.body?.discount, { allowZero: true });
  if (discount === null) throw new PaymentError('Please enter a valid discount', 400);
  const reason = discount > 0 ? requireReason(req.body, 'the discount') : '';
  const appointment = await applyDiscount({ appointmentId: req.params.id, discount, reason });
  await logAudit(
    req.actor,
    'discount.changed',
    `Set discount to ${formatRs(discount)} on ${appointment.bookingRef}${reason ? `: ${reason}` : ''}`,
    appointment._id
  );
  res.json({ success: true, message: discount > 0 ? 'Discount applied' : 'Discount removed', visit: deskVisit(appointment) });
});

export const refundPayment = route(async (req, res) => {
  const method = String(req.body?.method || '');
  if (!['cash', 'card_online', 'card_terminal', ...TRANSFER_METHODS].includes(method)) {
    throw new PaymentError('Please choose how to refund', 400);
  }
  const amount = parseAmount(req.body?.amount);
  if (amount === null) throw new PaymentError('Please enter a valid amount', 400);
  const reference = text(req.body?.reference, 80);
  if (!['cash', 'card_online'].includes(method) && reference.length < 3) {
    throw new PaymentError('Please enter the transaction number of the refund', 400);
  }
  const reason = requireReason(req.body, 'the refund');
  const { payment, appointment, repeated } = await refundVisit({
    appointmentId: req.params.id,
    method,
    amount,
    reference,
    reason,
    requestId: requestIdFrom(req.body),
    actor: req.actor,
  });
  if (!repeated) {
    await logAudit(
      req.actor,
      'payment.refunded',
      `Refunded ${formatRs(payment.amount)} (${METHOD_LABELS[method]}) to ${payment.patientName}: ${reason}`,
      payment._id
    );
  }
  res.status(repeated ? 200 : 201).json({
    success: true,
    message: `${formatRs(payment.amount)} refunded. Reference ${payment.receiptNo}`,
    payment,
    visit: deskVisit(appointment),
  });
});

export const addVisitCharge = route(async (req, res) => {
  const service = await serviceModel.findOne({ _id: requireId(req.body?.serviceId), kind: 'service', active: true });
  if (!service) throw new PaymentError('This service is no longer on the price list', 404);
  const appointment = await addCharge({
    appointmentId: req.params.id,
    kind: 'service',
    label: service.name,
    amount: service.price,
    actor: req.actor,
    key: requestIdFrom(req.body),
  });
  await logAudit(req.actor, 'charge.added', `Added ${service.name} (${formatRs(service.price)}) to ${appointment.bookingRef}`, appointment._id);
  res.status(201).json({ success: true, message: `${service.name} added to the bill`, visit: deskVisit(appointment) });
});

export const removeVisitCharge = route(async (req, res) => {
  const { appointment, charge } = await removeCharge({ appointmentId: req.params.id, chargeId: req.params.chargeId });
  await logAudit(req.actor, 'charge.removed', `Removed ${charge.label} (${formatRs(charge.amount)}) from ${appointment.bookingRef}`, appointment._id);
  res.json({ success: true, message: `${charge.label} removed`, visit: deskVisit(appointment) });
});

// ---------- Ledger ----------

/** [from, to] as inclusive clinic dates (YYYY-MM-DD), or null when not given. */
const parseRange = (query) => {
  const day = (value) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
    if (!match) return null;
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    return localDateKey(date) === match[0] ? date : null;
  };
  const from = day(query.from);
  const to = day(query.to);
  if ((query.from && !from) || (query.to && !to)) throw new PaymentError('Please choose valid dates', 400);
  if (from && to && from > to) throw new PaymentError('The start date must be before the end date', 400);
  const end = to ? new Date(to.getFullYear(), to.getMonth(), to.getDate() + 1) : null;
  return { from, end };
};

export const listPayments = route(async (req, res) => {
  const filter = { $nor: [{ channel: 'online', kind: 'payment', status: { $in: ['pending', 'expired'] } }] };
  // Cashiers see what they took themselves; finance sees everything.
  if (!can(req.actor, 'finance')) filter.handledById = req.actor.id;
  const { status, method, kind } = req.query;
  if (['pending', 'processing', 'confirmed', 'rejected', 'voided'].includes(status)) filter.status = status;
  if (PAYMENT_METHODS.includes(method)) filter.method = method;
  if (['payment', 'refund'].includes(kind)) filter.kind = kind;
  const { from, end } = parseRange(req.query);
  if (from || end) filter.createdAt = { ...(from ? { $gte: from } : {}), ...(end ? { $lt: end } : {}) };
  const query = text(req.query.q, 60);
  if (query) {
    const pattern = { $regex: escapeRegex(query), $options: 'i' };
    filter.$or = [{ receiptNo: pattern }, { bookingRef: pattern }, { patientName: pattern }, { reference: pattern }];
  }

  const pageSize = Math.min(1000, Math.max(1, parseInt(req.query.limit, 10) || 25));
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const [payments, total, pendingCount] = await Promise.all([
    paymentModel.find(filter).sort({ createdAt: -1 }).skip((page - 1) * pageSize).limit(pageSize),
    paymentModel.countDocuments(filter),
    can(req.actor, 'finance') ? paymentModel.countDocuments({ channel: 'transfer', status: 'pending' }) : 0,
  ]);
  res.json({ success: true, payments, total, page, pages: Math.max(1, Math.ceil(total / pageSize)), pendingCount });
});

export const getPaymentProof = route(async (req, res) => {
  const payment = await paymentModel.findById(requireId(req.params.id)).select('+proofFile');
  if (!payment?.proofFile) throw new PaymentError('No screenshot was attached', 404);
  res.setHeader('Cache-Control', 'private, no-store');
  res.sendFile(path.basename(payment.proofFile), { root: proofsDirectory }, (error) => {
    if (error && !res.headersSent) res.status(404).json({ success: false, message: 'Screenshot not found' });
  });
});

export const approvePayment = route(async (req, res) => {
  const { payment } = await approveTransfer({ paymentId: requireId(req.params.id), actor: req.actor });
  await logAudit(
    req.actor,
    'payment.approved',
    `Approved ${METHOD_LABELS[payment.method]} ${formatRs(payment.amount)} from ${payment.patientName} (${payment.reference})`,
    payment._id
  );
  res.json({ success: true, message: `Payment approved. Receipt ${payment.receiptNo}`, payment });
});

export const rejectPayment = route(async (req, res) => {
  const reason = requireReason(req.body, 'rejecting this payment');
  const payment = await rejectTransfer({ paymentId: requireId(req.params.id), reason, actor: req.actor });
  await logAudit(
    req.actor,
    'payment.rejected',
    `Rejected ${METHOD_LABELS[payment.method]} ${formatRs(payment.amount)} from ${payment.patientName}: ${reason}`,
    payment._id
  );
  res.json({ success: true, message: 'Payment rejected and the patient notified', payment });
});

export const voidRecordedPayment = route(async (req, res) => {
  const reason = requireReason(req.body, 'voiding this payment');
  const { payment } = await voidPayment({ paymentId: requireId(req.params.id), reason });
  await logAudit(
    req.actor,
    'payment.voided',
    `Voided receipt ${payment.receiptNo} (${formatRs(payment.amount)}, ${payment.patientName}): ${reason}`,
    payment._id
  );
  res.json({ success: true, message: `Receipt ${payment.receiptNo} voided`, payment });
});

export const retryCardRefund = route(async (req, res) => {
  const payment = await retryRefund(requireId(req.params.id));
  await logAudit(req.actor, 'payment.refunded', `Completed card refund ${payment.receiptNo} (${formatRs(payment.amount)})`, payment._id);
  res.json({ success: true, message: `Refund ${payment.receiptNo} completed`, payment });
});

// ---------- Cash drawer shifts ----------

const shiftView = (shift) =>
  shift && {
    ...shift.toObject(),
    expectedCash: shift.status === 'open' ? drawerExpected(shift) : shift.expectedCash,
  };

export const getCurrentShift = route(async (req, res) => {
  const shift = await cashShiftModel.findOne({ openedById: req.actor.id, status: 'open' });
  res.json({ success: true, shift: shiftView(shift) });
});

export const openShift = route(async (req, res) => {
  const openingFloat = parseAmount(req.body?.openingFloat ?? 0, { allowZero: true });
  if (openingFloat === null) throw new PaymentError('Please enter the cash already in the drawer', 400);
  let shift;
  try {
    shift = await cashShiftModel.create({ openedById: req.actor.id, openedByName: req.actor.name, openingFloat });
  } catch (error) {
    if (error?.code === 11000) throw new PaymentError('Your cash drawer is already open');
    throw error;
  }
  await logAudit(req.actor, 'drawer.opened', `Opened a cash drawer with ${formatRs(openingFloat)}`, shift._id);
  res.status(201).json({ success: true, message: 'Cash drawer opened', shift: shiftView(shift) });
});

export const addCashMovement = route(async (req, res) => {
  const type = req.body?.type === 'in' ? 'in' : 'out';
  const amount = parseAmount(req.body?.amount);
  if (amount === null) throw new PaymentError('Please enter a valid amount', 400);
  const reason = requireReason(req.body, 'this cash movement');
  const shift = await cashShiftModel.findOneAndUpdate(
    {
      openedById: req.actor.id,
      status: 'open',
      ...(type === 'out' ? { $expr: { $gte: [drawerExpectedExpr, amount] } } : {}),
    },
    { $inc: { [type === 'in' ? 'paidIn' : 'paidOut']: amount }, $push: { movements: { type, amount, reason } } },
    { returnDocument: 'after' }
  );
  if (!shift) throw new PaymentError('Your cash drawer is closed or does not hold that much cash');
  await logAudit(req.actor, `drawer.cash_${type}`, `${type === 'in' ? 'Added' : 'Took out'} ${formatRs(amount)}: ${reason}`, shift._id);
  res.json({ success: true, message: type === 'in' ? 'Cash added to drawer' : 'Cash taken out of drawer', shift: shiftView(shift) });
});

export const closeShift = route(async (req, res) => {
  const countedCash = parseAmount(req.body?.countedCash, { allowZero: true });
  if (countedCash === null) throw new PaymentError('Please enter the cash you counted', 400);
  // Expected and difference are worked out inside the same update that closes
  // the drawer, so no payment can slip in between.
  const shift = await cashShiftModel.findOneAndUpdate(
    {
      _id: requireId(req.params.id),
      status: 'open',
      ...(can(req.actor, 'finance') ? {} : { openedById: req.actor.id }),
    },
    [
      { $set: { expectedCash: drawerExpectedExpr } },
      {
        $set: {
          status: 'closed',
          countedCash,
          variance: { $round: [{ $subtract: [countedCash, '$expectedCash'] }, 2] },
          closingNote: { $literal: text(req.body?.note, 300) },
          closedByName: { $literal: req.actor.name },
          closedAt: '$$NOW',
        },
      },
    ],
    { returnDocument: 'after' }
  );
  if (!shift) throw new PaymentError('This cash drawer is already closed');
  const difference =
    shift.variance === 0 ? 'balanced' : `${formatRs(Math.abs(shift.variance))} ${shift.variance > 0 ? 'over' : 'short'}`;
  await logAudit(
    req.actor,
    'drawer.closed',
    `Closed ${shift.openedByName}'s drawer: counted ${formatRs(countedCash)}, expected ${formatRs(shift.expectedCash)} (${difference})`,
    shift._id
  );
  res.json({ success: true, message: `Drawer closed: ${difference}`, shift: shiftView(shift) });
});

export const listShifts = route(async (req, res) => {
  const shifts = await cashShiftModel
    .find(can(req.actor, 'finance') ? {} : { openedById: req.actor.id })
    .sort({ createdAt: -1 })
    .limit(60);
  res.json({ success: true, shifts: shifts.map(shiftView) });
});

// ---------- Report ----------

const MAX_REPORT_DAYS = 366;

export const getReport = route(async (req, res) => {
  const today = new Date();
  const range = parseRange(req.query);
  const from = range.from || new Date(today.getFullYear(), today.getMonth(), today.getDate() - 29);
  const end = range.end || new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  if (from >= end) throw new PaymentError('The start date must be before the end date', 400);
  if ((end - from) / 86400000 > MAX_REPORT_DAYS + 1) throw new PaymentError('Please choose a range of one year or less', 400);

  const firstDay = localDateKey(from);
  const lastDay = localDateKey(new Date(end.getFullYear(), end.getMonth(), end.getDate() - 1));
  const [rows, owing, refundDue, pendingTransfers, spending] = await Promise.all([
    paymentModel
      .find({ status: 'confirmed', confirmedAt: { $gte: from, $lt: end } })
      .select('kind method amount confirmedAt docId doctorName')
      .lean(),
    appointmentModel
      .find({ cancelled: false, payment: { $ne: true }, $or: [{ isCompleted: true }, { slotDate: { $lt: localDateKey(today) } }] })
      .select('amount amountPaid amountRefunded discountAmount payment cancelled isCompleted')
      .lean(),
    appointmentModel
      .find({ cancelled: true, noShow: { $ne: true }, $or: [{ payment: true }, { amountPaid: { $gt: 0 } }] })
      .select('amount amountPaid amountRefunded discountAmount payment cancelled')
      .lean(),
    paymentModel
      .find({ channel: 'transfer', status: 'pending' })
      .select('amount')
      .lean(),
    spendingBetween(firstDay, lastDay),
  ]);

  const days = new Map();
  for (let day = new Date(from); day < end; day.setDate(day.getDate() + 1)) {
    days.set(localDateKey(day), { date: localDateKey(day), collected: 0, refunded: 0 });
  }
  const methods = new Map();
  const doctors = new Map();
  let collected = 0;
  let refunded = 0;
  let receipts = 0;
  for (const row of rows) {
    const refund = row.kind === 'refund';
    const day = days.get(localDateKey(row.confirmedAt));
    const method = methods.get(row.method) || { method: row.method, label: METHOD_LABELS[row.method], collected: 0, refunded: 0, count: 0 };
    const doctor = doctors.get(row.docId) || { docId: row.docId, name: row.doctorName, net: 0, count: 0 };
    if (refund) {
      refunded += row.amount;
      method.refunded += row.amount;
      doctor.net -= row.amount;
      if (day) day.refunded += row.amount;
    } else {
      collected += row.amount;
      receipts += 1;
      method.collected += row.amount;
      method.count += 1;
      doctor.net += row.amount;
      doctor.count += 1;
      if (day) day.collected += row.amount;
    }
    methods.set(row.method, method);
    doctors.set(row.docId, doctor);
  }
  const tidy = (entry, fields) => ({ ...entry, ...Object.fromEntries(fields.map((field) => [field, round2(entry[field])])) });
  const owingTotals = owing.map((visit) => billingSummary(visit).balance).filter((balance) => balance > 0);
  const refundTotals = refundDue.map((visit) => billingSummary(visit).held).filter((held) => held > 0);
  const sum = (list) => round2(list.reduce((total, value) => total + value, 0));

  res.json({
    success: true,
    report: {
      from: firstDay,
      to: lastDay,
      collected: round2(collected),
      refunded: round2(refunded),
      net: round2(collected - refunded),
      receipts,
      expenses: sum(spending.map((row) => row.amount)),
      byExpense: spending,
      // These three describe the clinic right now, not the chosen dates.
      outstanding: { total: sum(owingTotals), count: owingTotals.length },
      refundsDue: { total: sum(refundTotals), count: refundTotals.length },
      awaitingReview: { total: sum(pendingTransfers.map((row) => row.amount)), count: pendingTransfers.length },
      byDay: [...days.values()].map((day) => tidy(day, ['collected', 'refunded'])),
      byMethod: [...methods.values()].map((row) => tidy(row, ['collected', 'refunded'])).sort((a, b) => b.collected - a.collected),
      byDoctor: [...doctors.values()].map((row) => tidy(row, ['net'])).sort((a, b) => b.net - a.net).slice(0, 10),
    },
  });
});

/** Waiting times, missed visits and busy hours for visits in the chosen dates. */
export const getPerformance = route(async (req, res) => {
  const today = new Date();
  const range = parseRange(req.query);
  const from = range.from || new Date(today.getFullYear(), today.getMonth(), today.getDate() - 29);
  const end = range.end || new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  if (from >= end) throw new PaymentError('The start date must be before the end date', 400);
  if ((end - from) / 86400000 > MAX_REPORT_DAYS + 1) throw new PaymentError('Please choose a range of one year or less', 400);
  const firstDay = localDateKey(from);
  const lastDay = localDateKey(new Date(end.getFullYear(), end.getMonth(), end.getDate() - 1));
  const [visits, people] = await Promise.all([
    appointmentModel
      .find({ slotDate: { $gte: firstDay, $lte: lastDay } })
      .select('docId docData.name slotDate slotTime source cancelled noShow isCompleted checkedInAt calledAt completedAt')
      .lean(),
    // A patient is new when their first visit ever falls inside the range.
    appointmentModel.aggregate([
      { $match: { cancelled: false, slotDate: { $lte: lastDay } } },
      {
        $group: {
          _id: { user: '$userId', member: { $ifNull: ['$memberId', ''] } },
          first: { $min: '$slotDate' },
          last: { $max: '$slotDate' },
        },
      },
      { $match: { last: { $gte: firstDay } } },
      { $group: { _id: null, all: { $sum: 1 }, fresh: { $sum: { $cond: [{ $gte: ['$first', firstDay] }, 1, 0] } } } },
    ]),
  ]);
  const { all = 0, fresh = 0 } = people[0] || {};
  res.json({
    success: true,
    report: { from: firstDay, to: lastDay, ...summarizePerformance(visits), patients: { new: fresh, returning: all - fresh } },
  });
});

// ---------- Owner only ----------

const settingsView = (settings) =>
  Object.fromEntries(
    TRANSFER_METHODS.map((method) => {
      const { enabled = false, accountTitle = '', accountNumber = '', bankName = '', instructions = '' } = settings?.[method] || {};
      return [method, { enabled, accountTitle, accountNumber, bankName, instructions }];
    })
  );

export const getPaymentSettings = async (req, res) => {
  try {
    const settings = await paymentSettingsModel.findOne({ key: 'clinic' }).lean();
    res.json({
      success: true,
      settings: settingsView(settings),
      stripe: { configured: isStripeConfigured(), webhook: Boolean(process.env.STRIPE_WEBHOOK_SECRET) },
    });
  } catch (error) {
    sendServerError(res, error);
  }
};

export const updatePaymentSettings = route(async (req, res) => {
  const update = {};
  for (const method of TRANSFER_METHODS) {
    const input = req.body?.[method];
    if (!input || typeof input !== 'object') continue;
    const account = {
      enabled: input.enabled === true,
      accountTitle: text(input.accountTitle, 80),
      accountNumber: text(input.accountNumber, 40),
      bankName: text(input.bankName, 80),
      instructions: text(input.instructions, 300),
    };
    if (account.enabled && (!account.accountTitle || !/^[A-Za-z0-9 -]{6,40}$/.test(account.accountNumber))) {
      throw new PaymentError(`${METHOD_LABELS[method]} needs an account title and a valid account number`, 400);
    }
    update[method] = account;
  }
  const settings = await paymentSettingsModel
    .findOneAndUpdate({ key: 'clinic' }, { $set: update }, { returnDocument: 'after', upsert: true })
    .lean();
  // Changing where patients send money is worth a precise trail.
  const accounts = Object.entries(update).map(([method, account]) =>
    account.enabled ? `${METHOD_LABELS[method]} ${account.accountNumber}` : `${METHOD_LABELS[method]} off`
  );
  await logAudit(req.actor, 'settings.payment_accounts', `Payment accounts saved: ${accounts.join(', ')}`);
  res.json({ success: true, message: 'Payment accounts saved', settings: settingsView(settings) });
});

export const getAuditLog = route(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const pageSize = 40;
  const filter = ['payment', 'drawer', 'discount', 'charge', 'visit', 'lab', 'pharmacy', 'expense', 'staff', 'security', 'settings'].includes(req.query.area)
    ? { action: { $regex: `^${req.query.area}\\.` } }
    : {};
  const [entries, total] = await Promise.all([
    auditLogModel.find(filter).sort({ createdAt: -1 }).skip((page - 1) * pageSize).limit(pageSize),
    auditLogModel.countDocuments(filter),
  ]);
  res.json({ success: true, entries, total, page, pages: Math.max(1, Math.ceil(total / pageSize)) });
});
