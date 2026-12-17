export const METHOD_LABELS = {
  cash: 'Cash',
  card_terminal: 'Card machine',
  card_online: 'Online card',
  easypaisa: 'Easypaisa',
  jazzcash: 'JazzCash',
  bank_transfer: 'Bank transfer',
  insurance: 'Insurance',
};

export const PAYMENT_STATUS = {
  pending: { label: 'Being checked', tone: 'bg-amber-50 text-amber-700' },
  processing: { label: 'Processing', tone: 'bg-amber-50 text-amber-700' },
  confirmed: { label: 'Confirmed', tone: 'bg-emerald-50 text-emerald-700' },
  rejected: { label: 'Not accepted', tone: 'bg-red-50 text-red-700' },
  voided: { label: 'Voided', tone: 'bg-gray-100 text-gray-600' },
};

export const formatRs = (value) =>
  `Rs. ${(Number(value) || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;

export const formatMoment = (value) =>
  value ? new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—';

/** One plain sentence about where a visit's bill stands, with a text colour. */
export const describeBill = (billing, underReview = false) => {
  if (!billing) return { text: '', tone: 'text-gray-500' };
  if (underReview) return { text: 'Payment being checked', tone: 'text-amber-700' };
  switch (billing.status) {
    case 'paid':
      return { text: 'Paid', tone: 'text-green-700' };
    case 'partial':
      return { text: `${formatRs(billing.balance)} left to pay`, tone: 'text-amber-700' };
    case 'refunded':
      return { text: 'Refunded', tone: 'text-gray-500' };
    case 'refund_due':
      return { text: `${formatRs(billing.held)} refund on its way`, tone: 'text-amber-700' };
    case 'void':
      return { text: 'No charge', tone: 'text-gray-500' };
    default:
      return { text: 'Not paid yet', tone: 'text-gray-500' };
  }
};

/** What the patient has paid, owes, and is due back across all visits. */
export const summarizeBills = (appointments) =>
  appointments.reduce(
    (sum, { billing }) => ({
      owed: sum.owed + (billing?.balance || 0),
      paid: sum.paid + Math.max(0, (billing?.paid || 0) - (billing?.refunded || 0)),
      refundDue: sum.refundDue + (billing?.status === 'refund_due' ? billing.held : 0),
    }),
    { owed: 0, paid: 0, refundDue: 0 }
  );
