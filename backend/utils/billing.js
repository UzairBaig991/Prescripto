// Money rules shared by every payment path. Amounts are rupees with at most two
// decimals; the appointment stores running totals and the ledger explains them.

export const MAX_AMOUNT = 10_000_000;

export const METHOD_LABELS = {
  cash: 'Cash',
  card_terminal: 'Card machine',
  card_online: 'Online card',
  easypaisa: 'Easypaisa',
  jazzcash: 'JazzCash',
  bank_transfer: 'Bank transfer',
  insurance: 'Insurance',
};
export const TRANSFER_METHODS = ['easypaisa', 'jazzcash', 'bank_transfer'];
export const DESK_METHODS = ['cash', 'card_terminal', ...TRANSFER_METHODS, 'insurance'];

/** A transaction ID typed with different spacing or case is still the same one. */
export const normalizeReference = (value) =>
  String(value ?? '').replace(/\s+/g, '').toUpperCase().slice(0, 80);

export const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100;

/** Parse a positive money amount, or null when it isn't one. */
export const parseAmount = (value, { allowZero = false } = {}) => {
  const text = String(value ?? '').trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const amount = Number(text);
  if (amount > MAX_AMOUNT || (amount === 0 && !allowZero)) return null;
  return amount;
};

export const formatRs = (value) => `Rs. ${round2(value).toLocaleString('en-US')}`;

/**
 * What an appointment costs, what has been received and what is still owed.
 * A refund closes the bill (it does not become owed again); a payment recorded
 * by mistake is voided instead, which does reopen it.
 */
export const billingSummary = (appointment) => {
  const fee = round2(appointment?.amount);
  const discount = Math.min(fee, round2(appointment?.discountAmount));
  const net = round2(fee - discount);
  const extras = round2((appointment?.charges || []).reduce((sum, charge) => sum + charge.amount, 0));
  const refunded = round2(appointment?.amountRefunded);
  let paid = round2(appointment?.amountPaid);
  // Visits marked paid before the ledger existed only carry the flag.
  if (appointment?.payment && paid === 0) paid = net;

  const held = round2(paid - refunded);
  const cancelled = Boolean(appointment?.cancelled);
  const balance = cancelled ? 0 : Math.max(0, round2(net - paid));

  let status;
  // When a patient doesn't turn up, the clinic decides whether to keep the fee,
  // so money held isn't reported as a refund that must be made.
  if (appointment?.noShow) status = held > 0 ? 'paid' : refunded > 0 ? 'refunded' : 'void';
  else if (cancelled) status = held > 0 ? 'refund_due' : refunded > 0 ? 'refunded' : 'void';
  else if (balance > 0) status = paid > 0 ? 'partial' : 'unpaid';
  else status = refunded > 0 && held <= 0 ? 'refunded' : 'paid';

  return {
    // Everything on the bill: the consultation plus any extras.
    fee,
    consultation: round2(fee - extras),
    extras,
    discount,
    net,
    paid,
    refunded,
    held,
    balance,
    overpaid: cancelled ? 0 : Math.max(0, round2(held - net)),
    status,
  };
};

// ---------- MongoDB expressions for the same rules ----------
const paidExpr = { $ifNull: ['$amountPaid', 0] };
const refundedExpr = { $ifNull: ['$amountRefunded', 0] };
const netExpr = { $round: [{ $subtract: ['$amount', { $ifNull: ['$discountAmount', 0] }] }, 2] };

const refreshPaidFlag = {
  $set: {
    payment: {
      $and: [
        { $gte: ['$amountPaid', netExpr] },
        { $or: [{ $lte: [netExpr, 0] }, { $gt: ['$amountPaid', '$amountRefunded'] }] },
      ],
    },
  },
};

const changeTotals = (paidDelta, refundedDelta, extra = {}) => [
  {
    $set: {
      amountPaid: { $round: [{ $add: [paidExpr, paidDelta] }, 2] },
      amountRefunded: { $round: [{ $add: [refundedExpr, refundedDelta] }, 2] },
      ...extra,
    },
  },
  refreshPaidFlag,
];

const appliedExpr = { $ifNull: ['$appliedPayments', []] };

/** Credit a payment once: the ledger id is remembered, so repeats do nothing. */
export const creditUpdate = (paymentId, amount) =>
  changeTotals(amount, 0, { appliedPayments: { $concatArrays: [appliedExpr, [String(paymentId)]] } });

export const creditFilter = (appointmentId, paymentId) => ({
  _id: appointmentId,
  appliedPayments: { $ne: String(paymentId) },
});

/** Money taken by staff must fit the open balance of a live visit. */
export const withinBalanceFilter = (amount) => ({
  cancelled: false,
  payment: { $ne: true },
  $expr: { $lte: [{ $round: [{ $add: [paidExpr, amount] }, 2] }, netExpr] },
});

export const uncreditUpdate = (paymentId, amount) =>
  changeTotals(-amount, 0, {
    appliedPayments: { $filter: { input: appliedExpr, cond: { $ne: ['$$this', String(paymentId)] } } },
  });

export const uncreditFilter = (appointmentId, paymentId, amount) => ({
  _id: appointmentId,
  appliedPayments: String(paymentId),
  $expr: { $gte: [{ $round: [{ $subtract: [{ $subtract: [paidExpr, refundedExpr] }, amount] }, 2] }, 0] },
});

export const refundUpdate = (amount) => changeTotals(0, amount);

/** Refund only money we hold, and only once the visit is cancelled or settled. */
export const refundFilter = (appointmentId, amount) => ({
  _id: appointmentId,
  $expr: {
    $and: [
      { $gte: [{ $round: [{ $subtract: [paidExpr, refundedExpr] }, 2] }, amount] },
      { $or: ['$cancelled', { $gte: [paidExpr, netExpr] }] },
    ],
  },
});

export const discountUpdate = (discount, reason) => [
  {
    $set: {
      discountAmount: discount,
      // $literal: a reason starting with "$" must not be read as a field path.
      discountReason: { $literal: reason },
      amountPaid: paidExpr,
      amountRefunded: refundedExpr,
    },
  },
  refreshPaidFlag,
];

/** A discount may not push the bill below what has already been paid. */
export const discountFilter = (appointmentId, discount) => ({
  _id: appointmentId,
  cancelled: false,
  $or: [{ payment: { $ne: true } }, { discountAmount: { $gt: 0 } }],
  $expr: {
    $and: [
      { $eq: [refundedExpr, 0] },
      { $gte: [{ $round: [{ $subtract: ['$amount', discount] }, 2] }, paidExpr] },
    ],
  },
});

const chargesExpr = { $ifNull: ['$charges', []] };

/** Extras can join any live bill that hasn't been refunded, even one already paid. */
export const addChargeFilter = (appointmentId, chargeId) => ({
  _id: appointmentId,
  cancelled: false,
  amountRefunded: { $in: [0, null] },
  'charges._id': { $ne: chargeId },
});
export const addChargeUpdate = (charge) => [
  {
    $set: {
      amount: { $round: [{ $add: ['$amount', charge.amount] }, 2] },
      charges: { $concatArrays: [chargesExpr, [{ $literal: charge }]] },
      amountPaid: paidExpr,
      amountRefunded: refundedExpr,
    },
  },
  refreshPaidFlag,
];

/** Taking one off may not leave the patient having paid more than the bill. */
export const removeChargeFilter = (appointmentId, charge) => ({
  _id: appointmentId,
  cancelled: false,
  'charges._id': charge._id,
  $expr: {
    $and: [
      { $eq: [refundedExpr, 0] },
      { $gte: [{ $round: [{ $subtract: [netExpr, charge.amount] }, 2] }, paidExpr] },
    ],
  },
});
export const removeChargeUpdate = (charge) => [
  {
    $set: {
      amount: { $round: [{ $subtract: ['$amount', charge.amount] }, 2] },
      charges: { $filter: { input: chargesExpr, cond: { $ne: ['$$this._id', charge._id] } } },
      amountPaid: paidExpr,
      amountRefunded: refundedExpr,
    },
  },
  refreshPaidFlag,
];

/** Give a pre-ledger "paid" visit a real total so it can be refunded. */
export const legacyPaidFilter = (appointmentId) => ({
  _id: appointmentId,
  payment: true,
  amountPaid: { $in: [0, null] },
});
export const legacyPaidUpdate = [{ $set: { amountPaid: netExpr, amountRefunded: refundedExpr } }];

// ---------- Cash drawer ----------
export const drawerExpected = (shift) =>
  round2(
    (shift?.openingFloat || 0) +
      (shift?.cashSales || 0) +
      (shift?.paidIn || 0) -
      (shift?.cashRefunds || 0) -
      (shift?.paidOut || 0)
  );

export const drawerExpectedExpr = {
  $round: [
    {
      $subtract: [
        { $add: ['$openingFloat', '$cashSales', '$paidIn'] },
        { $add: ['$cashRefunds', '$paidOut'] },
      ],
    },
    2,
  ],
};
