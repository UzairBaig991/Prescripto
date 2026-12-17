import { formatMoment, formatRs, METHOD_LABELS } from '../../utils/finance';
import { primaryButton, quietButton } from './ui';

const ink = '#0f172a';
const faint = '#64748b';

/** Printable white-paper slip for a payment or refund. */
const PaymentSlip = ({ payment, balance, onClose }) => {
  const refund = payment.kind === 'refund';
  const rows = [
    ['Date', formatMoment(payment.confirmedAt || payment.createdAt)],
    ['Patient', payment.patientName],
    ['Booking ref', payment.bookingRef || '—'],
    ['Doctor', payment.doctorName],
    ['Method', METHOD_LABELS[payment.method]],
    ...(payment.reference && payment.method !== 'card_online' ? [['Reference', payment.reference]] : []),
    ...(payment.cashTendered !== null && payment.cashTendered !== undefined
      ? [
          ['Cash received', formatRs(payment.cashTendered)],
          ['Change given', formatRs(payment.changeGiven)],
        ]
      : []),
    ...(balance !== undefined ? [['Balance remaining', formatRs(balance)]] : []),
    ...(payment.handledByName ? [[refund ? 'Refunded by' : 'Received by', payment.handledByName]] : []),
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/70 p-4 sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Receipt ${payment.receiptNo}`}
        className="paper-receipt-sheet paper-receipt-print-area w-full max-w-sm overflow-hidden rounded-xl shadow-2xl"
        style={{ backgroundColor: '#ffffff', color: ink }}
      >
        <div className="h-2" style={{ backgroundColor: refund ? '#b45309' : '#059669' }} />
        <div className="p-6">
          <p className="text-lg font-extrabold tracking-tight">PRESCRIPTO HEALTHCARE</p>
          <p className="text-xs" style={{ color: faint }}>
            {refund ? 'Refund slip' : 'Payment receipt'} · <span className="font-mono">{payment.receiptNo}</span>
          </p>
          <p className="mt-4 text-3xl font-bold">{formatRs(payment.amount)}</p>
          <dl className="mt-4 divide-y text-sm" style={{ borderColor: '#e2e8f0' }}>
            {rows.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 py-2">
                <dt style={{ color: faint }}>{label}</dt>
                <dd className="text-right font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          {payment.status === 'voided' && (
            <p className="mt-3 rounded border-2 border-red-600 p-2 text-center text-sm font-bold text-red-700">VOIDED</p>
          )}
          <div className="no-print mt-5 flex justify-end gap-2">
            <button type="button" className={quietButton} onClick={() => window.print()}>
              Print
            </button>
            <button type="button" className={primaryButton} onClick={onClose} autoFocus>
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PaymentSlip;
