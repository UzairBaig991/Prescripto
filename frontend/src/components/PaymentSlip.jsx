import { formatMoment, formatRs, METHOD_LABELS } from '../utils/billing';

const faint = { color: '#64748b' };

/** Printable white-paper receipt for one payment or refund. */
const PaymentSlip = ({ payment, onClose }) => {
  const refund = payment.kind === 'refund';
  const rows = [
    ['Date', formatMoment(payment.confirmedAt || payment.createdAt)],
    ['Patient', payment.patientName],
    ['Booking ref', payment.bookingRef || '—'],
    ['Doctor', payment.doctorName],
    ['Method', METHOD_LABELS[payment.method]],
    ...(payment.reference && payment.method !== 'card_online' ? [['Reference', payment.reference]] : []),
  ];
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/70 p-4 sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Receipt ${payment.receiptNo}`}
        onKeyDown={(event) => event.key === 'Escape' && onClose()}
        className="paper-receipt-sheet paper-receipt-print-area w-full max-w-sm overflow-hidden rounded-xl shadow-2xl"
        style={{ backgroundColor: '#ffffff', color: '#0f172a' }}
      >
        <div className="h-2" style={{ backgroundColor: refund ? '#b45309' : '#059669' }} />
        <div className="p-6">
          <p className="text-lg font-extrabold tracking-tight">PRESCRIPTO HEALTHCARE</p>
          <p className="text-xs" style={faint}>
            {refund ? 'Refund slip' : 'Payment receipt'} · <span className="font-mono">{payment.receiptNo}</span>
          </p>
          <p className="mt-4 text-3xl font-bold">{formatRs(payment.amount)}</p>
          <dl className="mt-4 divide-y text-sm">
            {rows.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 py-2">
                <dt style={faint}>{label}</dt>
                <dd className="text-right font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          {payment.status === 'voided' && (
            <p className="mt-3 rounded border-2 border-red-600 p-2 text-center text-sm font-bold text-red-700">VOIDED</p>
          )}
          <div className="no-print mt-5 flex justify-end gap-2">
            <button type="button" onClick={() => window.print()} className="rounded-full border border-slate-300 px-4 py-2 text-sm font-medium">
              Print
            </button>
            <button type="button" autoFocus onClick={onClose} className="rounded-full bg-primary px-5 py-2 text-sm font-medium text-white">
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PaymentSlip;
