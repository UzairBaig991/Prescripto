import { useCallback, useContext, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { AdminContext } from '../../context/AdminContext';
import PaymentSlip from '../../components/finance/PaymentSlip';
import { Field, inputClass, Modal, PageHeader, Pager, Pill, primaryButton, quietButton } from '../../components/finance/ui';
import useFinanceApi from '../../utils/useFinanceApi';
import { dateKey, downloadCsv, formatMoment, formatRs, METHOD_LABELS, PAYMENT_STATUS } from '../../utils/finance';

const BLANK = { q: '', status: '', method: '', from: '', to: '' };
const linkButton = 'whitespace-nowrap rounded border border-gray-300 px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50';

/** Shows the patient's transfer details and screenshot side by side with the decision. */
const ReviewDialog = ({ payment, onClose, onDone }) => {
  const api = useFinanceApi();
  const [proofUrl, setProofUrl] = useState('');
  const [proofError, setProofError] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!payment.hasProof) return undefined;
    let url = '';
    let active = true;
    api
      .blob(`/payments/${payment._id}/proof`)
      .then((blob) => {
        if (!active) return;
        url = URL.createObjectURL(blob);
        setProofUrl(url);
      })
      .catch(() => active && setProofError('The screenshot could not be loaded.'));
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [api, payment]);

  const decide = async (action, body) => {
    if (busy) return;
    setBusy(true);
    try {
      const data = await api.post(`/payments/${payment._id}/${action}`, body);
      toast.success(data.message);
      onDone();
    } catch (error) {
      toast.error(error.message);
      setBusy(false);
    }
  };

  return (
    <Modal title="Check this transfer" onClose={onClose} wide>
      <div className="grid gap-5 sm:grid-cols-2">
        <dl className="space-y-3 text-sm">
          {[
            ['Amount', formatRs(payment.amount)],
            ['Method', METHOD_LABELS[payment.method]],
            ['Transaction ID', payment.reference],
            ['Sent by', payment.senderName || 'Not given'],
            ['Patient', payment.patientName],
            ['Booking ref', payment.bookingRef],
            ['Reported', formatMoment(payment.createdAt)],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-gray-500">{label}</dt>
              <dd className="break-all font-medium text-gray-900">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="flex min-h-40 items-center justify-center rounded-lg border bg-gray-50 p-2 text-sm text-gray-500">
          {proofUrl ? (
            <a href={proofUrl} target="_blank" rel="noreferrer" title="Open full size">
              <img src={proofUrl} alt="Payment screenshot from the patient" className="max-h-80 rounded object-contain" />
            </a>
          ) : (
            proofError || (payment.hasProof ? 'Loading screenshot…' : 'No screenshot attached')
          )}
        </div>
      </div>
      <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-700">
        Approve only after you see this amount and transaction ID in the clinic&apos;s own account. A screenshot can be edited.
      </p>
      {rejecting ? (
        <form
          className="mt-4 space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            decide('reject', { reason });
          }}
        >
          <Field label="Why is it rejected? The patient will see this.">
            <input autoFocus required minLength={3} maxLength={200} className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-2">
            <button type="button" className={quietButton} onClick={() => setRejecting(false)}>Back</button>
            <button disabled={busy} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">Reject payment</button>
          </div>
        </form>
      ) : (
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" className={quietButton} disabled={busy} onClick={() => setRejecting(true)}>Reject</button>
          <button type="button" className={primaryButton} disabled={busy} onClick={() => decide('approve')}>
            {busy ? 'Saving…' : `Approve ${formatRs(payment.amount)}`}
          </button>
        </div>
      )}
    </Modal>
  );
};

const VoidDialog = ({ payment, onClose, onDone }) => {
  const api = useFinanceApi();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const data = await api.post(`/payments/${payment._id}/void`, { reason });
      toast.success(data.message);
      onDone();
    } catch (error) {
      toast.error(error.message);
      setBusy(false);
    }
  };
  return (
    <Modal title={`Void ${payment.receiptNo}?`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-gray-600">
          Use this only when the payment was recorded by mistake. {formatRs(payment.amount)} becomes owed again. To return real money,
          use Refund on the Cash Desk.
        </p>
        <Field label="Reason">
          <input required minLength={3} maxLength={200} className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <button disabled={busy} className="w-full rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
          {busy ? 'Voiding…' : 'Void payment'}
        </button>
      </form>
    </Modal>
  );
};

const Payments = () => {
  const api = useFinanceApi();
  const { canManageMoney } = useContext(AdminContext);
  const [filters, setFilters] = useState(BLANK);
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [busyId, setBusyId] = useState('');

  const load = useCallback(
    () => api.get('/payments', { ...Object.fromEntries(Object.entries(filters).filter(([, value]) => value)), page }),
    [api, filters, page]
  );

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      load()
        .then((result) => active && setData(result))
        .catch((error) => {
          if (!active) return;
          setData((current) => current || { payments: [], total: 0, pages: 1, pendingCount: 0 });
          toast.error(error.message);
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [load]);

  const change = (field) => (event) => {
    setPage(1);
    setFilters((current) => ({ ...current, [field]: event.target.value }));
  };
  const finish = () => {
    setDialog(null);
    load().then(setData).catch(() => {});
  };

  const retryRefund = async (payment) => {
    setBusyId(payment._id);
    try {
      toast.success((await api.post(`/payments/${payment._id}/retry-refund`)).message);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusyId('');
      finish();
    }
  };

  const exportCsv = async () => {
    try {
      const rows = [];
      let pages = 1;
      for (let next = 1; next <= pages; next += 1) {
        const result = await api.get('/payments', { ...Object.fromEntries(Object.entries(filters).filter(([, value]) => value)), page: next, limit: 1000 });
        rows.push(...result.payments);
        pages = result.pages;
      }
      if (!rows.length) return toast.info('There is nothing to export.');
      return downloadCsv(`prescripto-payments-${dateKey(new Date())}`, [
        ['Receipt', 'Date', 'Type', 'Method', 'Status', 'Amount (Rs.)', 'Patient', 'Doctor', 'Booking ref', 'Reference', 'Handled by', 'Note'],
        ...rows.map((row) => [
          row.receiptNo || '',
          formatMoment(row.confirmedAt || row.createdAt),
          row.kind === 'refund' ? 'Refund' : 'Payment',
          METHOD_LABELS[row.method],
          PAYMENT_STATUS[row.status]?.label || row.status,
          row.kind === 'refund' ? -row.amount : row.amount,
          row.patientName,
          row.doctorName,
          row.bookingRef,
          row.reference,
          row.handledByName,
          row.note || row.rejectionReason,
        ]),
      ]);
    } catch (error) {
      return toast.error(error.message);
    }
  };

  return (
    <main className="m-5 w-full max-w-6xl">
      <PageHeader title="Payments" subtitle={canManageMoney ? 'Every payment and refund, with patient transfers to check.' : 'Payments and refunds you have handled.'}>
        <button type="button" className={quietButton} onClick={exportCsv}>Export CSV</button>
      </PageHeader>

      {data?.pendingCount > 0 && filters.status !== 'pending' && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-5 py-3 text-sm text-amber-800">
          <span>{data.pendingCount} {data.pendingCount === 1 ? 'transfer needs' : 'transfers need'} checking.</span>
          <button type="button" className="font-semibold underline" onClick={() => { setPage(1); setFilters({ ...BLANK, status: 'pending' }); }}>
            Review now
          </button>
        </div>
      )}

      <section className="rounded-xl border bg-white shadow-sm">
        <div className="grid gap-3 border-b p-4 sm:grid-cols-2 lg:grid-cols-5">
          <input type="search" aria-label="Search payments" placeholder="Receipt, patient, transaction" className={inputClass} value={filters.q} onChange={change('q')} />
          <select aria-label="Status" className={inputClass} value={filters.status} onChange={change('status')}>
            <option value="">Any status</option>
            {Object.entries(PAYMENT_STATUS).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}
          </select>
          <select aria-label="Method" className={inputClass} value={filters.method} onChange={change('method')}>
            <option value="">Any method</option>
            {Object.entries(METHOD_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
          <input type="date" aria-label="From date" className={inputClass} value={filters.from} max={filters.to || undefined} onChange={change('from')} />
          <input type="date" aria-label="To date" className={inputClass} value={filters.to} min={filters.from || undefined} onChange={change('to')} />
        </div>
        {!data ? (
          <p className="p-10 text-center text-sm text-gray-500">Loading payments…</p>
        ) : data.payments.length === 0 ? (
          <p className="p-10 text-center text-sm text-gray-500">No payments match these filters.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm text-gray-700">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  {['Receipt', 'Patient', 'Method', 'Amount', 'Status', 'Handled by', ''].map((heading, index) => (
                    <th key={index} className="px-5 py-3 font-medium">{heading}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {data.payments.map((row) => (
                  <tr key={row._id}>
                    <td className="px-5 py-3">
                      <span className="block whitespace-nowrap font-mono text-xs text-gray-900">{row.receiptNo || '—'}</span>
                      <span className="text-xs text-gray-500">{formatMoment(row.confirmedAt || row.createdAt)}</span>
                    </td>
                    <td className="px-5 py-3">
                      <span className="block font-medium text-gray-900">{row.patientName}</span>
                      <span className="text-xs text-gray-500">{row.doctorName}</span>
                    </td>
                    <td className="px-5 py-3">
                      {METHOD_LABELS[row.method]}
                      {row.reference && row.method !== 'card_online' && <span className="block break-all text-xs text-gray-500">{row.reference}</span>}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 font-semibold text-gray-900">
                      {row.kind === 'refund' && '− '}{formatRs(row.amount)}
                      {row.kind === 'refund' && <span className="block text-xs font-normal text-gray-500">Refund</span>}
                    </td>
                    <td className="px-5 py-3">
                      <Pill status={row.status} map={PAYMENT_STATUS} />
                      {row.rejectionReason && <span className="mt-1 block max-w-40 text-xs text-gray-500">{row.rejectionReason}</span>}
                    </td>
                    <td className="px-5 py-3">{row.handledByName || '—'}</td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-2">
                        {row.receiptNo && <button type="button" className={linkButton} onClick={() => setDialog({ type: 'slip', payment: row })}>Receipt</button>}
                        {canManageMoney && row.status === 'pending' && (
                          <button type="button" className="rounded bg-primary px-2.5 py-1 text-xs font-medium text-white" onClick={() => setDialog({ type: 'review', payment: row })}>Review</button>
                        )}
                        {canManageMoney && row.status === 'processing' && (
                          <button type="button" className={linkButton} disabled={busyId === row._id} onClick={() => retryRefund(row)}>Retry refund</button>
                        )}
                        {canManageMoney && row.status === 'confirmed' && row.kind === 'payment' && row.channel !== 'online' && (
                          <button type="button" className={linkButton} onClick={() => setDialog({ type: 'void', payment: row })}>Void</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && <Pager page={page} pages={data.pages} total={data.total} onPage={setPage} />}
      </section>

      {dialog?.type === 'slip' && <PaymentSlip payment={dialog.payment} onClose={() => setDialog(null)} />}
      {dialog?.type === 'review' && <ReviewDialog payment={dialog.payment} onClose={() => setDialog(null)} onDone={finish} />}
      {dialog?.type === 'void' && <VoidDialog payment={dialog.payment} onClose={() => setDialog(null)} onDone={finish} />}
    </main>
  );
};

export default Payments;
