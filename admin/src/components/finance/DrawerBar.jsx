import { useState } from 'react';
import { toast } from 'react-toastify';
import useFinanceApi from '../../utils/useFinanceApi';
import { formatMoment, formatRs } from '../../utils/finance';
import { Field, inputClass, Modal, primaryButton, quietButton } from './ui';

const NOTES = [5000, 1000, 500, 100, 50, 20, 10];

const CashCounter = ({ onTotal }) => {
  const [counts, setCounts] = useState({});
  const change = (note, value) => {
    const next = { ...counts, [note]: value };
    setCounts(next);
    onTotal(String(NOTES.reduce((sum, item) => sum + item * (parseInt(next[item], 10) || 0), 0)));
  };
  return (
    <details className="rounded-lg border px-3 py-2 text-sm">
      <summary className="cursor-pointer font-medium text-gray-700">Count by note</summary>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {NOTES.map((note) => (
          <label key={note} className="flex items-center justify-between gap-2 text-gray-600">
            Rs. {note} ×
            <input
              type="number"
              min="0"
              step="1"
              value={counts[note] || ''}
              onChange={(event) => change(note, event.target.value)}
              className="w-20 rounded border border-gray-300 bg-white px-2 py-1 text-right"
            />
          </label>
        ))}
      </div>
    </details>
  );
};

/** Shows the signed-in person's cash drawer and opens, adjusts or closes it. */
const DrawerBar = ({ shift, onChange }) => {
  const api = useFinanceApi();
  const [dialog, setDialog] = useState('');
  const [busy, setBusy] = useState(false);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [type, setType] = useState('out');

  const show = (name) => {
    setAmount('');
    setReason('');
    setType('out');
    setDialog(name);
  };

  const run = async (event, action) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const data = await action();
      toast.success(data.message);
      onChange(data.shift.status === 'open' ? data.shift : null);
      setDialog('');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  };

  const difference = shift && amount !== '' ? Math.round((Number(amount) - shift.expectedCash) * 100) / 100 : null;

  return (
    <>
      <section className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-white px-5 py-4 shadow-sm">
        {shift ? (
          <>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Cash in your drawer</p>
              <p className="text-2xl font-semibold text-gray-900">{formatRs(shift.expectedCash)}</p>
              <p className="text-xs text-gray-500">Open since {formatMoment(shift.createdAt)}</p>
            </div>
            <dl className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-gray-500">
              {[
                ['Opening', shift.openingFloat],
                ['Cash taken', shift.cashSales],
                ['Refunded', shift.cashRefunds],
                ['Added', shift.paidIn],
                ['Taken out', shift.paidOut],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd className="text-sm font-medium text-gray-800">{formatRs(value)}</dd>
                </div>
              ))}
            </dl>
            <div className="flex gap-2">
              <button type="button" className={quietButton} onClick={() => show('move')}>
                Cash in / out
              </button>
              <button type="button" className={primaryButton} onClick={() => show('close')}>
                Close drawer
              </button>
            </div>
          </>
        ) : (
          <>
            <div>
              <p className="font-semibold text-gray-800">Your cash drawer is closed</p>
              <p className="text-sm text-gray-500">Open it to take or refund cash. Card and transfer payments work without it.</p>
            </div>
            <button type="button" className={primaryButton} onClick={() => show('open')}>
              Open cash drawer
            </button>
          </>
        )}
      </section>

      {dialog === 'open' && (
        <Modal title="Open cash drawer" onClose={() => setDialog('')}>
          <form className="space-y-4" onSubmit={(event) => run(event, () => api.post('/shifts', { openingFloat: amount || 0 }))}>
            <Field label="Cash already in the drawer (Rs.)" hint="Leave empty if the drawer starts empty.">
              <input type="number" min="0" step="0.01" className={inputClass} value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
            <button disabled={busy} className={`${primaryButton} w-full`}>{busy ? 'Opening…' : 'Open drawer'}</button>
          </form>
        </Modal>
      )}

      {dialog === 'move' && (
        <Modal title="Cash in / out" onClose={() => setDialog('')}>
          <form
            className="space-y-4"
            onSubmit={(event) => run(event, () => api.post('/shifts/current/movements', { type, amount, reason }))}
          >
            <Field label="What happened?">
              <select className={inputClass} value={type} onChange={(e) => setType(e.target.value)}>
                <option value="out">Cash taken out (expense, bank deposit)</option>
                <option value="in">Cash added (change, float)</option>
              </select>
            </Field>
            <Field label="Amount (Rs.)">
              <input type="number" min="0.01" step="0.01" required className={inputClass} value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
            <Field label="Reason">
              <input required minLength={3} maxLength={200} className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} />
            </Field>
            <button disabled={busy} className={`${primaryButton} w-full`}>{busy ? 'Saving…' : 'Save'}</button>
          </form>
        </Modal>
      )}

      {dialog === 'close' && shift && (
        <Modal title="Close cash drawer" onClose={() => setDialog('')}>
          <form
            className="space-y-4"
            onSubmit={(event) => run(event, () => api.post(`/shifts/${shift._id}/close`, { countedCash: amount, note: reason }))}
          >
            <p className="text-sm text-gray-600">
              The drawer should hold <strong className="text-gray-900">{formatRs(shift.expectedCash)}</strong>. Count the cash and enter
              what you find.
            </p>
            <Field label="Cash counted (Rs.)">
              <input type="number" min="0" step="0.01" required className={inputClass} value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
            <CashCounter onTotal={setAmount} />
            {difference !== null && (
              <p className={`rounded-lg px-3 py-2 text-sm font-medium ${difference === 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                {difference === 0 ? 'The drawer balances.' : `${formatRs(Math.abs(difference))} ${difference > 0 ? 'over' : 'short'}`}
              </p>
            )}
            <Field label="Note (optional)">
              <input maxLength={300} className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} />
            </Field>
            <button disabled={busy} className={`${primaryButton} w-full`}>{busy ? 'Closing…' : 'Close drawer'}</button>
          </form>
        </Modal>
      )}
    </>
  );
};

export default DrawerBar;
