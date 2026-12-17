import { useContext, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { AppContext } from '../Context/AppContext';
import { formatRs } from '../utils/billing';

const inputClass =
  'mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 focus:border-primary focus:outline-none';

/** Pay a visit from home: by card on Stripe's page, or by reporting a transfer. */
const PaymentDialog = ({ appointment, onClose, onSubmitted }) => {
  const { backendUrl, token } = useContext(AppContext);
  const balance = appointment.billing.balance;
  const [options, setOptions] = useState(null);
  const [failed, setFailed] = useState('');
  const [choice, setChoice] = useState('');
  const [form, setForm] = useState({ amount: String(balance), reference: '', senderName: '' });
  const [proof, setProof] = useState(null);
  const [busy, setBusy] = useState(false);
  const panelRef = useRef(null);
  const closeRef = useRef(onClose);
  const headers = { Authorization: `Bearer ${token}` };

  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    panelRef.current?.focus();
    const onKey = (event) => event.key === 'Escape' && closeRef.current();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    let active = true;
    axios
      .get(`${backendUrl}/api/payments/methods`, { headers: { Authorization: `Bearer ${token}` } })
      .then(({ data }) => {
        if (!active) return;
        setOptions(data);
        setChoice(data.onlineCard ? 'card' : data.transfers[0]?.method || '');
      })
      .catch((error) => active && setFailed(error.response?.data?.message || 'Payment options could not be loaded.'));
    return () => {
      active = false;
    };
  }, [backendUrl, token]);

  const account = options?.transfers.find((option) => option.method === choice);

  const payByCard = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const { data } = await axios.post(`${backendUrl}/api/payments/checkout`, { appointmentId: appointment._id }, { headers });
      window.location.assign(data.url);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Card payment could not be started.');
      setBusy(false);
    }
  };

  const submitTransfer = async (event) => {
    event.preventDefault();
    if (busy) return;
    if (proof && proof.size > 5 * 1024 * 1024) {
      toast.error('The screenshot must be 5 MB or smaller.');
      return;
    }
    setBusy(true);
    try {
      const body = new FormData();
      body.append('appointmentId', appointment._id);
      body.append('method', choice);
      Object.entries(form).forEach(([key, value]) => body.append(key, value));
      if (proof) body.append('proof', proof);
      const { data } = await axios.post(`${backendUrl}/api/payments/transfer`, body, { headers });
      toast.success(data.message);
      onSubmitted();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Your payment could not be submitted.');
      setBusy(false);
    }
  };

  const copyNumber = async () => {
    try {
      await navigator.clipboard.writeText(account.accountNumber);
      toast.success('Account number copied.');
    } catch {
      toast.error('Please copy the number by hand.');
    }
  };
  const change = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 sm:items-center">
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Pay for your visit"
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl focus:outline-none"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Pay for your visit</h2>
            <p className="text-sm text-gray-500">{appointment.docData?.name} · {appointment.slotDate}, {appointment.slotTime}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full px-2 text-gray-500 hover:bg-gray-100">✕</button>
        </div>
        <p className="mt-4 text-3xl font-semibold text-gray-900">{formatRs(balance)}</p>

        {failed && <p className="mt-4 text-sm text-red-600">{failed}</p>}
        {!options && !failed && <p className="mt-4 text-sm text-gray-500">Loading payment options…</p>}
        {options && !choice && (
          <p className="mt-4 text-sm text-gray-600">This clinic does not take payments online yet. Please pay at the reception when you arrive.</p>
        )}

        {choice && (
          <>
            <div className="mt-4 grid grid-cols-2 gap-2" role="group" aria-label="Payment method">
              {[...(options.onlineCard ? [{ method: 'card', label: 'Card' }] : []), ...options.transfers].map(({ method, label }) => (
                <button
                  key={method}
                  type="button"
                  aria-pressed={choice === method}
                  onClick={() => setChoice(method)}
                  className={`rounded-lg border px-3 py-2 text-sm font-medium ${
                    choice === method ? 'border-primary bg-primary text-white' : 'border-gray-300 text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {choice === 'card' ? (
              <>
                <p className="mt-4 text-sm text-gray-600">You will enter your card on Stripe&apos;s secure page. Prescripto never sees your card number.</p>
                <button type="button" disabled={busy} onClick={payByCard} className="mt-4 w-full rounded-full bg-primary py-3 font-medium text-white disabled:opacity-60">
                  {busy ? 'Opening secure page…' : `Pay ${formatRs(balance)} by card`}
                </button>
              </>
            ) : (
              <form onSubmit={submitTransfer} className="mt-4 space-y-4">
                <div className="rounded-lg bg-gray-50 p-4 text-sm text-gray-600">
                  <p className="font-medium text-gray-800">1. Send the money to</p>
                  <p className="mt-1 flex items-center justify-between gap-2">
                    <span className="break-all text-lg font-semibold text-gray-900">{account.accountNumber}</span>
                    <button type="button" onClick={copyNumber} className="text-sm font-medium text-primary hover:underline">Copy</button>
                  </p>
                  <p>{account.accountTitle}{account.bankName && `, ${account.bankName}`}</p>
                  {account.instructions && <p className="mt-1">{account.instructions}</p>}
                </div>
                <p className="text-sm font-medium text-gray-800">2. Tell us about your transfer</p>
                <label className="block text-sm text-gray-700">
                  Transaction ID
                  <input required minLength={4} maxLength={80} className={inputClass} value={form.reference} onChange={change('reference')} placeholder="From your payment message" />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-sm text-gray-700">
                    Amount sent (Rs.)
                    <input type="number" required min="0.01" max={balance} step="0.01" className={inputClass} value={form.amount} onChange={change('amount')} />
                  </label>
                  <label className="block text-sm text-gray-700">
                    Sent from (name)
                    <input maxLength={80} className={inputClass} value={form.senderName} onChange={change('senderName')} />
                  </label>
                </div>
                <label className="block text-sm text-gray-700">
                  Screenshot (optional, helps us check faster)
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="mt-1 block w-full text-sm text-gray-600" onChange={(event) => setProof(event.target.files?.[0] || null)} />
                </label>
                <button disabled={busy} className="w-full rounded-full bg-primary py-3 font-medium text-white disabled:opacity-60">
                  {busy ? 'Submitting…' : 'Submit payment'}
                </button>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default PaymentDialog;
