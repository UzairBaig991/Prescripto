export const METHOD_LABELS = {
  cash: 'Cash',
  card_terminal: 'Card machine',
  card_online: 'Online card',
  easypaisa: 'Easypaisa',
  jazzcash: 'JazzCash',
  bank_transfer: 'Bank transfer',
  insurance: 'Insurance',
};

export const EXPENSE_LABELS = {
  salaries: 'Salaries',
  rent: 'Rent',
  medicines: 'Medicines',
  supplies: 'Supplies',
  utilities: 'Electricity, water and internet',
  equipment: 'Equipment and repairs',
  marketing: 'Advertising',
  other: 'Other',
};

export const BILL_STATUS = {
  unpaid: { label: 'Unpaid', tone: 'bg-gray-100 text-gray-700' },
  partial: { label: 'Part paid', tone: 'bg-amber-50 text-amber-700' },
  paid: { label: 'Paid', tone: 'bg-emerald-50 text-emerald-700' },
  refunded: { label: 'Refunded', tone: 'bg-indigo-50 text-indigo-700' },
  refund_due: { label: 'Refund due', tone: 'bg-red-50 text-red-700' },
  void: { label: 'No charge', tone: 'bg-gray-100 text-gray-600' },
};

export const PAYMENT_STATUS = {
  pending: { label: 'Needs review', tone: 'bg-amber-50 text-amber-700' },
  processing: { label: 'Processing', tone: 'bg-amber-50 text-amber-700' },
  confirmed: { label: 'Confirmed', tone: 'bg-emerald-50 text-emerald-700' },
  rejected: { label: 'Rejected', tone: 'bg-red-50 text-red-700' },
  voided: { label: 'Voided', tone: 'bg-gray-100 text-gray-600' },
};

export const formatRs = (value) =>
  `Rs. ${(Number(value) || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;

export const formatVisitDate = (date) =>
  date
    ? new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
    : '—';

export const formatMoment = (value) =>
  value ? new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—';

/** Change to hand back, or null when the cash received is not enough. */
export const changeDue = (received, amount) => {
  const change = Math.round((Number(received) - Number(amount)) * 100) / 100;
  return Number.isFinite(change) && change >= 0 ? change : null;
};

/** Handy "cash received" choices: the exact amount, then the next round notes. */
export const cashSuggestions = (amount) => {
  const due = Number(amount);
  if (!(due > 0)) return [];
  const rounded = [100, 500, 1000, 5000].map((note) => Math.ceil(due / note) * note);
  return [...new Set([due, ...rounded])].sort((a, b) => a - b).slice(0, 4);
};

/** Key that lets the server recognise a repeated click. Works without HTTPS too. */
export const newRequestId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');

/** One CSV cell. Text that a spreadsheet would run as a formula is neutralised. */
export const csvCell = (value) => {
  const text = String(value ?? '');
  const safe = typeof value === 'string' && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
};

export const downloadCsv = (name, rows) => {
  const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`;
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${name}.csv`;
  link.click();
  URL.revokeObjectURL(url);
};

export const dateKey = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export const daysAgo = (count) => {
  const date = new Date();
  date.setDate(date.getDate() - count);
  return dateKey(date);
};
