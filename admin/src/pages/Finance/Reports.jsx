import { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import DailyChart from '../../components/finance/DailyChart';
import { Field, inputClass, Modal, PageHeader, primaryButton, quietButton } from '../../components/finance/ui';
import useFinanceApi from '../../utils/useFinanceApi';
import { dateKey, downloadCsv, formatMoment, formatRs, formatVisitDate } from '../../utils/finance';

const daysAgo = (count) => {
  const date = new Date();
  date.setDate(date.getDate() - count);
  return dateKey(date);
};
const monthStart = () => dateKey(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
const PRESETS = [
  ['Today', () => daysAgo(0)],
  ['7 days', () => daysAgo(6)],
  ['30 days', () => daysAgo(29)],
  ['This month', monthStart],
];
const card = 'rounded-xl border bg-white p-5 shadow-sm';

const Shifts = () => {
  const api = useFinanceApi();
  const [shifts, setShifts] = useState(null);
  const [closing, setClosing] = useState(null);
  const [counted, setCounted] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api
      .get('/shifts')
      .then((data) => setShifts(data.shifts))
      .catch((error) => {
        setShifts([]);
        toast.error(error.message);
      });
  }, [api]);
  useEffect(() => {
    load();
  }, [load]);

  const close = async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      toast.success((await api.post(`/shifts/${closing._id}/close`, { countedCash: counted })).message);
      setClosing(null);
      load();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mt-6 rounded-xl border bg-white shadow-sm">
      <div className="border-b px-5 py-4">
        <h2 className="font-semibold text-gray-800">Cash drawers</h2>
        <p className="mt-1 text-sm text-gray-500">Each drawer session and whether the cash matched when it closed.</p>
      </div>
      {!shifts ? (
        <p className="p-8 text-center text-sm text-gray-500">Loading drawers…</p>
      ) : shifts.length === 0 ? (
        <p className="p-8 text-center text-sm text-gray-500">No cash drawer has been opened yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm text-gray-700">
            <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
              <tr>
                {['Staff', 'Opened', 'Closed', 'Cash taken', 'Expected', 'Counted', 'Difference'].map((heading) => (
                  <th key={heading} className="px-5 py-3 font-medium">{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {shifts.map((shift) => (
                <tr key={shift._id}>
                  <td className="px-5 py-3 font-medium text-gray-900">{shift.openedByName}</td>
                  <td className="px-5 py-3">{formatMoment(shift.createdAt)}</td>
                  <td className="px-5 py-3">
                    {shift.status === 'open' ? (
                      <button type="button" className="text-sm font-medium text-primary hover:underline" onClick={() => { setCounted(''); setClosing(shift); }}>
                        Open now · Close
                      </button>
                    ) : (
                      <>
                        {formatMoment(shift.closedAt)}
                        {shift.closingNote && <span className="block text-xs text-gray-500">{shift.closingNote}</span>}
                      </>
                    )}
                  </td>
                  <td className="px-5 py-3">{formatRs(shift.cashSales)}</td>
                  <td className="px-5 py-3">{formatRs(shift.expectedCash)}</td>
                  <td className="px-5 py-3">{shift.status === 'open' ? '—' : formatRs(shift.countedCash)}</td>
                  <td className="whitespace-nowrap px-5 py-3">
                    {shift.status === 'open' ? '—' : shift.variance === 0 ? (
                      <span className="text-emerald-700">✓ Balanced</span>
                    ) : (
                      <span className="text-amber-700">⚠ {formatRs(Math.abs(shift.variance))} {shift.variance > 0 ? 'over' : 'short'}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {closing && (
        <Modal title={`Close ${closing.openedByName}'s drawer`} onClose={() => setClosing(null)}>
          <form onSubmit={close} className="space-y-4">
            <p className="text-sm text-gray-600">It should hold {formatRs(closing.expectedCash)}.</p>
            <Field label="Cash counted (Rs.)">
              <input type="number" min="0" step="0.01" required className={inputClass} value={counted} onChange={(e) => setCounted(e.target.value)} />
            </Field>
            <button disabled={busy} className={`${primaryButton} w-full`}>Close drawer</button>
          </form>
        </Modal>
      )}
    </section>
  );
};

const Reports = () => {
  const api = useFinanceApi();
  const [range, setRange] = useState(() => ({ from: daysAgo(29), to: daysAgo(0) }));
  const [report, setReport] = useState(null);
  const [failed, setFailed] = useState('');

  useEffect(() => {
    if (!range.from || !range.to) return undefined;
    let active = true;
    api
      .get('/report', range)
      .then((data) => {
        if (!active) return;
        setReport(data.report);
        setFailed('');
      })
      .catch((error) => active && setFailed(error.message));
    return () => {
      active = false;
    };
  }, [api, range]);

  const exportCsv = () =>
    downloadCsv(`prescripto-daily-income-${report.from}-to-${report.to}`, [
      ['Date', 'Collected (Rs.)', 'Refunded (Rs.)', 'Net (Rs.)'],
      ...report.byDay.map((day) => [day.date, day.collected, day.refunded, Math.round((day.collected - day.refunded) * 100) / 100]),
    ]);

  const largest = Math.max(1, ...(report?.byMethod.map((row) => row.collected) || []));

  return (
    <main className="m-5 w-full max-w-6xl">
      <PageHeader title="Income Report" subtitle="Money received and returned, from the payment records.">
        {report && <button type="button" className={quietButton} onClick={exportCsv}>Export CSV</button>}
      </PageHeader>

      <div className="mb-5 flex flex-wrap items-center gap-2">
        {PRESETS.map(([label, from]) => {
          const selected = range.from === from() && range.to === daysAgo(0);
          return (
            <button
              key={label}
              type="button"
              aria-pressed={selected}
              onClick={() => setRange({ from: from(), to: daysAgo(0) })}
              className={`rounded-full px-4 py-1.5 text-sm font-medium ${selected ? 'bg-primary text-white' : 'border border-gray-300 text-gray-600 hover:bg-gray-50'}`}
            >
              {label}
            </button>
          );
        })}
        <input type="date" aria-label="From date" className={`${inputClass} !w-auto`} value={range.from} max={range.to} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} />
        <span className="text-sm text-gray-500">to</span>
        <input type="date" aria-label="To date" className={`${inputClass} !w-auto`} value={range.to} min={range.from} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} />
      </div>

      {failed && <p className="mb-5 rounded-xl border bg-white p-5 text-sm text-red-600">{failed}</p>}
      {!report ? (
        !failed && <p className="py-12 text-center text-gray-500">Loading report…</p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <article className={card}>
              <p className="text-sm text-gray-500">Net income</p>
              <p className="mt-1 text-3xl font-semibold text-gray-900">{formatRs(report.net)}</p>
            </article>
            <article className={card}>
              <p className="text-sm text-gray-500">Collected</p>
              <p className="mt-1 text-3xl font-semibold text-gray-900">{formatRs(report.collected)}</p>
              <p className="mt-1 text-xs text-gray-500">{report.receipts} {report.receipts === 1 ? 'payment' : 'payments'}</p>
            </article>
            <article className={card}>
              <p className="text-sm text-gray-500">Refunded</p>
              <p className="mt-1 text-3xl font-semibold text-gray-900">{formatRs(report.refunded)}</p>
            </article>
          </div>

          <section className={`${card} mt-5`}>
            <h2 className="font-semibold text-gray-800">Collected per day (Rs.)</h2>
            <p className="mb-5 text-sm text-gray-500">{formatVisitDate(report.from)} to {formatVisitDate(report.to)}</p>
            {report.collected > 0 ? (
              <>
                <DailyChart days={report.byDay} />
                <details className="mt-4 text-sm">
                  <summary className="cursor-pointer text-gray-600">Show as table</summary>
                  <table className="mt-2 w-full max-w-md text-left text-gray-700">
                    <thead className="text-xs text-gray-500"><tr><th className="py-1">Date</th><th>Collected</th><th>Refunded</th></tr></thead>
                    <tbody className="divide-y">
                      {report.byDay.filter((day) => day.collected || day.refunded).map((day) => (
                        <tr key={day.date}><td className="py-1.5">{formatVisitDate(day.date)}</td><td>{formatRs(day.collected)}</td><td>{formatRs(day.refunded)}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </details>
              </>
            ) : (
              <p className="py-10 text-center text-sm text-gray-500">No payments were received in this period.</p>
            )}
          </section>

          <div className="mt-5 grid gap-5 lg:grid-cols-3">
            <section className={card}>
              <h2 className="font-semibold text-gray-800">By payment method</h2>
              {report.byMethod.length === 0 && <p className="mt-4 text-sm text-gray-500">Nothing yet.</p>}
              <ul className="mt-4 space-y-3">
                {report.byMethod.map((row) => (
                  <li key={row.method} className="text-sm">
                    <span className="flex justify-between text-gray-700"><span>{row.label}</span><span className="font-medium">{formatRs(row.collected)}</span></span>
                    <span className="mt-1 block h-2 overflow-hidden rounded-full bg-gray-100">
                      <span className="block h-full rounded-full bg-primary" style={{ width: `${(row.collected / largest) * 100}%` }} />
                    </span>
                  </li>
                ))}
              </ul>
            </section>
            <section className={card}>
              <h2 className="font-semibold text-gray-800">By doctor</h2>
              {report.byDoctor.length === 0 && <p className="mt-4 text-sm text-gray-500">Nothing yet.</p>}
              <ul className="mt-3 divide-y text-sm">
                {report.byDoctor.map((row) => (
                  <li key={row.docId} className="flex justify-between gap-3 py-2 text-gray-700"><span>{row.name}</span><span className="whitespace-nowrap font-medium">{formatRs(row.net)}</span></li>
                ))}
              </ul>
            </section>
            <section className={card}>
              <h2 className="font-semibold text-gray-800">Right now</h2>
              <dl className="mt-3 divide-y text-sm">
                {[
                  ['Owed by patients', report.outstanding],
                  ['Refunds to give', report.refundsDue],
                  ['Transfers to check', report.awaitingReview],
                ].map(([label, item]) => (
                  <div key={label} className="flex justify-between gap-3 py-2 text-gray-700">
                    <dt>{label} ({item.count})</dt>
                    <dd className="whitespace-nowrap font-medium">{formatRs(item.total)}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </div>
        </>
      )}
      <Shifts />
    </main>
  );
};

export default Reports;
