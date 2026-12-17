import { useCallback, useContext, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { AdminContext } from '../../context/AdminContext';
import useFinanceApi from '../../utils/useFinanceApi';
import {
  BILL_STATUS,
  cashSuggestions,
  changeDue,
  formatMoment,
  formatRs,
  formatVisitDate,
  METHOD_LABELS,
  newRequestId,
  PAYMENT_STATUS,
} from '../../utils/finance';
import { dangerButton, Field, inputClass, Modal, Pill, primaryButton, quietButton } from './ui';
import PaymentSlip from './PaymentSlip';

const COLLECT_METHODS = ['cash', 'card_terminal', 'easypaisa', 'jazzcash', 'bank_transfer', 'insurance'];
const REFERENCE_LABELS = {
  card_terminal: 'Card slip number',
  insurance: 'Claim or policy number',
};

const CollectForm = ({ visit, drawerOpen, onDone }) => {
  const api = useFinanceApi();
  const { balance } = visit.billing;
  const [method, setMethod] = useState(visit.paymentPreference === 'insurance' ? 'insurance' : 'cash');
  const [amount, setAmount] = useState(String(balance));
  const [received, setReceived] = useState('');
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  // Kept until the payment succeeds, so pressing the button again can't charge twice.
  const [requestId, setRequestId] = useState(newRequestId);

  const edit = (setter) => (value) => {
    setter(value);
    setRequestId(newRequestId());
  };
  const isCash = method === 'cash';
  const change = received === '' ? 0 : changeDue(received, amount);

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const data = await api.post(`/visits/${visit._id}/collect`, {
        method,
        amount,
        ...(isCash ? { cashTendered: received || amount } : { reference }),
        requestId,
      });
      toast.success(data.message);
      onDone(data);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="group" aria-label="Payment method">
        {COLLECT_METHODS.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={method === option}
            onClick={() => edit(setMethod)(option)}
            className={`rounded-lg border px-3 py-2 text-sm font-medium ${
              method === option ? 'border-primary bg-primary text-white' : 'border-gray-300 text-gray-700 hover:bg-gray-50'
            }`}
          >
            {METHOD_LABELS[option]}
          </button>
        ))}
      </div>
      <Field label="Amount (Rs.)" hint={Number(amount) < balance ? `Part payment. ${formatRs(balance - Number(amount))} will stay owed.` : undefined}>
        <input type="number" min="0.01" max={balance} step="0.01" required className={inputClass} value={amount} onChange={(e) => edit(setAmount)(e.target.value)} />
      </Field>
      {isCash ? (
        <>
          <Field label="Cash received (Rs.)">
            <input type="number" min="0" step="0.01" placeholder={amount} className={inputClass} value={received} onChange={(e) => edit(setReceived)(e.target.value)} />
          </Field>
          <div className="flex flex-wrap gap-2">
            {cashSuggestions(amount).map((value) => (
              <button key={value} type="button" onClick={() => edit(setReceived)(String(value))} className="rounded-full border border-gray-300 px-3 py-1 text-xs text-gray-700 hover:bg-gray-50">
                {value === Number(amount) ? 'Exact' : formatRs(value)}
              </button>
            ))}
          </div>
          <p className="flex items-center justify-between rounded-lg bg-gray-50 px-4 py-3 text-sm text-gray-600">
            Change to give
            <strong className={`text-xl ${change === null ? 'text-red-600' : 'text-gray-900'}`}>
              {change === null ? 'Not enough cash' : formatRs(change)}
            </strong>
          </p>
        </>
      ) : (
        <Field label={REFERENCE_LABELS[method] || 'Transaction ID'}>
          <input required minLength={3} maxLength={80} className={inputClass} value={reference} onChange={(e) => edit(setReference)(e.target.value)} />
        </Field>
      )}
      {isCash && !drawerOpen && <p className="text-sm text-amber-700">Open your cash drawer above to take cash.</p>}
      <button disabled={busy || (isCash && (!drawerOpen || change === null))} className={`${primaryButton} w-full py-3 text-base`}>
        {busy ? 'Recording…' : `Receive ${formatRs(amount)}`}
      </button>
    </form>
  );
};

const RefundDialog = ({ visit, payments, drawerOpen, onClose, onDone }) => {
  const api = useFinanceApi();
  const { held, overpaid, balance } = visit.billing;
  const cardLeft = Math.max(
    0,
    ...payments
      .filter((row) => row.kind === 'payment' && row.method === 'card_online' && row.status === 'confirmed')
      .map((row) => row.amount - (row.refundedAmount || 0))
  );
  const methods = [...(cardLeft > 0 ? ['card_online'] : []), 'cash', 'easypaisa', 'jazzcash', 'bank_transfer', 'card_terminal'];
  const [method, setMethod] = useState(methods[0]);
  const [amount, setAmount] = useState(String(!visit.cancelled && overpaid > 0 ? overpaid : held));
  const [reference, setReference] = useState('');
  const [reason, setReason] = useState(visit.cancelled ? 'Visit cancelled' : '');
  const [busy, setBusy] = useState(false);
  const [requestId, setRequestId] = useState(newRequestId);
  const edit = (setter) => (event) => {
    setter(event.target.value);
    setRequestId(newRequestId());
  };

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const data = await api.post(`/visits/${visit._id}/refund`, { method, amount, reference, reason, requestId });
      toast.success(data.message);
      onDone(data);
    } catch (error) {
      toast.error(error.message);
      // A refused card refund may still have left an entry to show.
      onDone(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Refund patient" onClose={onClose}>
      {balance > 0 ? (
        <p className="text-sm text-gray-600">
          This visit is only part-paid. Cancel the visit first, or void the payment if it was recorded by mistake.
        </p>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <p className="text-sm text-gray-600">
            The clinic holds <strong className="text-gray-900">{formatRs(held)}</strong> for this visit.
          </p>
          <Field label="Refund by" hint={method === 'card_online' ? `Sent back to the patient's card by Stripe (up to ${formatRs(cardLeft)}).` : undefined}>
            <select className={inputClass} value={method} onChange={edit(setMethod)}>
              {methods.map((option) => (
                <option key={option} value={option}>{METHOD_LABELS[option]}</option>
              ))}
            </select>
          </Field>
          {method === 'cash' && !drawerOpen && <p className="text-sm text-amber-700">Open your cash drawer before refunding cash.</p>}
          <Field label="Amount (Rs.)">
            <input type="number" min="0.01" max={held} step="0.01" required className={inputClass} value={amount} onChange={edit(setAmount)} />
          </Field>
          {!['cash', 'card_online'].includes(method) && (
            <Field label="Transaction number of the refund">
              <input required minLength={3} maxLength={80} className={inputClass} value={reference} onChange={edit(setReference)} />
            </Field>
          )}
          <Field label="Reason">
            <input required minLength={3} maxLength={200} className={inputClass} value={reason} onChange={edit(setReason)} />
          </Field>
          <button disabled={busy || (method === 'cash' && !drawerOpen)} className={`${primaryButton} w-full`}>
            {busy ? 'Refunding…' : `Refund ${formatRs(amount)}`}
          </button>
        </form>
      )}
    </Modal>
  );
};

const DiscountDialog = ({ visit, onClose, onDone }) => {
  const api = useFinanceApi();
  const [discount, setDiscount] = useState(String(visit.billing.discount || ''));
  const [reason, setReason] = useState(visit.discountReason || '');
  const [busy, setBusy] = useState(false);
  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const data = await api.post(`/visits/${visit._id}/discount`, { discount: discount || 0, reason });
      toast.success(data.message);
      onDone(data);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title="Discount" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label={`Discount on ${formatRs(visit.billing.fee)} (Rs.)`} hint="Set to 0 to remove the discount.">
          <input type="number" min="0" max={visit.billing.fee - visit.billing.paid} step="0.01" className={inputClass} value={discount} onChange={(e) => setDiscount(e.target.value)} />
        </Field>
        <Field label="Reason">
          <input required={Number(discount) > 0} minLength={3} maxLength={200} className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <button disabled={busy} className={`${primaryButton} w-full`}>{busy ? 'Saving…' : 'Save discount'}</button>
      </form>
    </Modal>
  );
};

const ChargeDialog = ({ visit, onClose, onDone }) => {
  const api = useFinanceApi();
  const [services, setServices] = useState(null);
  const [busy, setBusy] = useState(false);
  const [requestId] = useState(newRequestId);
  useEffect(() => {
    api.get('/services', { kind: 'service', active: 1 }).then((data) => setServices(data.services)).catch((error) => {
      setServices([]);
      toast.error(error.message);
    });
  }, [api]);
  const add = async (service) => {
    if (busy) return;
    setBusy(true);
    try {
      const data = await api.post(`/visits/${visit._id}/charges`, { serviceId: service._id, requestId: `${requestId.slice(0, 30)}-${service._id}` });
      toast.success(data.message);
      onDone(data);
    } catch (error) {
      toast.error(error.message);
      setBusy(false);
    }
  };
  return (
    <Modal title="Add to bill" onClose={onClose}>
      {!services ? (
        <p className="text-sm text-gray-500">Loading…</p>
      ) : services.length === 0 ? (
        <p className="text-sm text-gray-600">No services yet. A manager can add them under Price List.</p>
      ) : (
        <ul className="max-h-80 divide-y overflow-y-auto rounded-lg border text-sm">
          {services.map((service) => (
            <li key={service._id}>
              <button type="button" disabled={busy} onClick={() => add(service)} className="flex w-full justify-between gap-3 px-3 py-2.5 text-left hover:bg-gray-50 disabled:opacity-50">
                <span className="text-gray-900">{service.name}</span><span className="text-gray-600">{formatRs(service.price)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
};

/** One visit's bill: what is owed, a form to collect it, and its payment history. */
const VisitBill = ({ visitId, drawerOpen, onChanged }) => {
  const api = useFinanceApi();
  const { canManageMoney } = useContext(AdminContext);
  const [visit, setVisit] = useState(null);
  const [payments, setPayments] = useState([]);
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState('');
  const [slip, setSlip] = useState(null);

  const load = useCallback(async () => {
    try {
      const data = await api.get(`/visits/${visitId}`);
      setVisit(data.visit);
      setPayments(data.payments);
      setError('');
    } catch (problem) {
      setError(problem.message);
    }
  }, [api, visitId]);

  useEffect(() => {
    load();
  }, [load]);

  const finish = (data) => {
    setDialog('');
    if (data?.visit) setVisit(data.visit);
    if (data?.payment?.receiptNo) setSlip({ payment: data.payment, balance: data.visit.billing.balance });
    load();
    onChanged();
  };

  const removeCharge = async (charge) => {
    try {
      const data = await api.remove(`/visits/${visit._id}/charges/${charge._id}`);
      toast.success(data.message);
      finish(data);
    } catch (problem) {
      toast.error(problem.message);
      load();
    }
  };

  if (error) return <p className="rounded-xl border bg-white p-6 text-sm text-red-600">{error}</p>;
  if (!visit) return <p className="rounded-xl border bg-white p-6 text-sm text-gray-500">Loading bill…</p>;

  const { billing } = visit;
  const reviewing = payments.some((row) => row.status === 'pending');

  return (
    <section className="rounded-xl border bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">{visit.patientName}</h2>
          <p className="text-sm text-gray-500">
            {visit.doctorName} · {formatVisitDate(visit.slotDate)}, {visit.slotTime}
          </p>
          <p className="font-mono text-xs text-gray-500">{visit.bookingRef}</p>
        </div>
        <Pill status={billing.status} map={BILL_STATUS} />
      </div>

      <dl className="my-4 space-y-1.5 border-b border-t py-4 text-sm text-gray-600">
        <div className="flex justify-between"><dt>Consultation fee</dt><dd>{formatRs(billing.consultation)}</dd></div>
        {visit.charges.map((charge) => (
          <div key={charge._id} className="flex justify-between gap-3">
            <dt className="min-w-0 break-words">{charge.label}</dt>
            <dd className="flex shrink-0 gap-3">
              {charge.kind === 'service' && !visit.cancelled && billing.balance >= charge.amount && (
                <button type="button" aria-label={`Remove ${charge.label}`} onClick={() => removeCharge(charge)} className="text-xs text-red-600 hover:underline">Remove</button>
              )}
              {formatRs(charge.amount)}
            </dd>
          </div>
        ))}
        {billing.discount > 0 && (
          <div className="flex justify-between"><dt>Discount{visit.discountReason && ` (${visit.discountReason})`}</dt><dd>− {formatRs(billing.discount)}</dd></div>
        )}
        {billing.paid > 0 && <div className="flex justify-between"><dt>Paid</dt><dd>− {formatRs(billing.paid)}</dd></div>}
        {billing.refunded > 0 && <div className="flex justify-between"><dt>Refunded to patient</dt><dd>{formatRs(billing.refunded)}</dd></div>}
        <div className="flex items-baseline justify-between pt-1 font-semibold text-gray-900">
          <dt>{billing.status === 'refund_due' ? 'To refund' : 'Balance due'}</dt>
          <dd className="text-2xl">{formatRs(billing.status === 'refund_due' ? billing.held : billing.balance)}</dd>
        </div>
      </dl>
      {!visit.cancelled && billing.refunded === 0 && (
        <button type="button" onClick={() => setDialog('charge')} className="mb-4 text-sm font-medium text-primary hover:underline">+ Add a service</button>
      )}

      {billing.overpaid > 0 && (
        <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-700">
          Overpaid by {formatRs(billing.overpaid)}. Refund the extra to the patient.
        </p>
      )}
      {reviewing && (
        <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-700">
          The patient has reported a transfer for this visit. Check it under Payments before taking more money.
        </p>
      )}

      {billing.balance > 0 && (
        <CollectForm key={`${visit._id}-${billing.balance}`} visit={visit} drawerOpen={drawerOpen} onDone={finish} />
      )}

      {canManageMoney && (billing.held > 0 || (!visit.cancelled && (billing.balance > 0 || billing.discount > 0))) && (
        <div className="mt-4 flex flex-wrap gap-2">
          {!visit.cancelled && (billing.balance > 0 || billing.discount > 0) && (
            <button type="button" className={quietButton} onClick={() => setDialog('discount')}>
              {billing.discount > 0 ? 'Change discount' : 'Give discount'}
            </button>
          )}
          {billing.held > 0 && (
            <button type="button" className={dangerButton} onClick={() => setDialog('refund')}>Refund</button>
          )}
        </div>
      )}

      {payments.length > 0 && (
        <div className="mt-5">
          <h3 className="text-sm font-semibold text-gray-800">History</h3>
          <ul className="mt-2 divide-y text-sm">
            {payments.map((row) => (
              <li key={row._id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="font-medium text-gray-800">
                    {row.kind === 'refund' ? 'Refund' : 'Payment'} · {METHOD_LABELS[row.method]}
                  </p>
                  <p className="truncate text-xs text-gray-500">{formatMoment(row.confirmedAt || row.createdAt)}{row.handledByName && ` · ${row.handledByName}`}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {row.status !== 'confirmed' && <Pill status={row.status} map={PAYMENT_STATUS} />}
                  {row.receiptNo ? (
                    <button type="button" onClick={() => setSlip({ payment: row })} title={`Open ${row.receiptNo}`} className="font-medium text-primary hover:underline">
                      {row.kind === 'refund' ? '− ' : ''}{formatRs(row.amount)}
                    </button>
                  ) : (
                    <span className="font-medium text-gray-800">{formatRs(row.amount)}</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {dialog === 'refund' && <RefundDialog visit={visit} payments={payments} drawerOpen={drawerOpen} onClose={() => setDialog('')} onDone={finish} />}
      {dialog === 'charge' && <ChargeDialog visit={visit} onClose={() => setDialog('')} onDone={finish} />}
      {dialog === 'discount' && <DiscountDialog visit={visit} onClose={() => setDialog('')} onDone={finish} />}
      {slip && <PaymentSlip payment={slip.payment} balance={slip.balance} onClose={() => setSlip(null)} />}
    </section>
  );
};

export default VisitBill;
