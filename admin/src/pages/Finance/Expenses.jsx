import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import DateRange from '../../components/DateRange';
import { Field, inputClass, Modal, PageHeader, Pager, primaryButton, quietButton } from '../../components/finance/ui';
import useFinanceApi from '../../utils/useFinanceApi';
import { daysAgo, EXPENSE_LABELS, formatRs, formatVisitDate, newRequestId } from '../../utils/finance';

const Expenses = () => {
  const api = useFinanceApi();
  const [range, setRange] = useState(() => ({ from: daysAgo(29), to: daysAgo(0) }));
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [data, setData] = useState(null);
  const [form, setForm] = useState(null);
  const [voiding, setVoiding] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    api.get('/expenses', { ...range, category, page }).then((result) => active && setData(result)).catch((error) => {
      if (!active) return;
      setData((current) => current || { expenses: [], amount: 0, page: 1, pages: 1, total: 0 });
      toast.error(error.message);
    });
    return () => {
      active = false;
    };
  }, [api, category, page, range, version]);

  const change = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));
  const send = async (path, body, done) => {
    if (busy) return;
    setBusy(true);
    try {
      toast.success((await api.post(path, body)).message);
      setVersion((count) => count + 1);
      done();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="m-5 w-full max-w-5xl">
      <PageHeader title="Expenses" subtitle="What the clinic spends. The Income Report takes this off what you collect.">
        <button type="button" className={primaryButton} onClick={() => setForm({ date: daysAgo(0), category: 'supplies', amount: '', paidTo: '', note: '', requestId: newRequestId() })}>Add expense</button>
      </PageHeader>
      <DateRange range={range} onChange={(next) => { setPage(1); setRange(next); }} />
      <section className="rounded-xl border bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
          <p className="text-sm text-gray-600">Spent <strong className="text-lg text-gray-900">{data ? formatRs(data.amount) : '—'}</strong></p>
          <select aria-label="Show" className={`${inputClass} !w-auto`} value={category} onChange={(event) => { setPage(1); setCategory(event.target.value); }}>
            <option value="">Everything</option>
            {Object.entries(EXPENSE_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </div>
        {!data ? (
          <p className="p-10 text-center text-sm text-gray-500">Loading expenses…</p>
        ) : data.expenses.length === 0 ? (
          <p className="p-10 text-center text-sm text-gray-500">No expenses in these dates.</p>
        ) : (
          <ul className="divide-y text-sm">
            {data.expenses.map((row) => (
              <li key={row._id} className="flex flex-wrap items-center justify-between gap-x-5 gap-y-1 px-5 py-3.5">
                <div className="min-w-0 flex-1 basis-60">
                  <p className={`font-medium ${row.voidedAt ? 'text-gray-500 line-through' : 'text-gray-900'}`}>{EXPENSE_LABELS[row.category]}{row.paidTo && `, ${row.paidTo}`}</p>
                  <p className="break-words text-gray-500">{[formatVisitDate(row.date), row.note, `added by ${row.addedByName}`].filter(Boolean).join(' · ')}</p>
                  {row.voidedAt && <p className="text-gray-500">Voided: {row.voidReason}</p>}
                </div>
                <span className={`font-semibold ${row.voidedAt ? 'text-gray-500 line-through' : 'text-gray-900'}`}>{formatRs(row.amount)}</span>
                {!row.voidedAt && <button type="button" aria-label={`Void ${EXPENSE_LABELS[row.category]} ${formatRs(row.amount)}`} className="text-gray-500 hover:text-red-600" onClick={() => setVoiding({ ...row, reason: '' })}>Void</button>}
              </li>
            ))}
          </ul>
        )}
        {data && <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
      </section>
      {form && (
        <Modal title="Add expense" onClose={() => setForm(null)}>
          <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); send('/expenses', form, () => setForm(null)); }}>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Amount (Rs.)"><input required type="number" min="0.01" step="0.01" className={inputClass} value={form.amount} onChange={change('amount')} /></Field>
              <Field label="Date"><input required type="date" max={daysAgo(0)} className={inputClass} value={form.date} onChange={change('date')} /></Field>
            </div>
            <Field label="For"><select className={inputClass} value={form.category} onChange={change('category')}>{Object.entries(EXPENSE_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Field>
            <Field label="Paid to (optional)"><input maxLength={100} className={inputClass} value={form.paidTo} onChange={change('paidTo')} /></Field>
            <Field label="Note (optional)" hint="If you paid from a cash drawer, record it there too with Cash in / out."><input maxLength={300} className={inputClass} value={form.note} onChange={change('note')} /></Field>
            <button disabled={busy} className={`${primaryButton} w-full`}>{busy ? 'Saving…' : 'Save expense'}</button>
          </form>
        </Modal>
      )}
      {voiding && (
        <Modal title={`Void ${formatRs(voiding.amount)}?`} onClose={() => setVoiding(null)}>
          <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); send(`/expenses/${voiding._id}/void`, { reason: voiding.reason }, () => setVoiding(null)); }}>
            <p className="text-sm text-gray-600">It stays on the list, crossed out, and no longer counts.</p>
            <Field label="Reason"><input required minLength={3} maxLength={200} className={inputClass} value={voiding.reason} onChange={(event) => setVoiding({ ...voiding, reason: event.target.value })} placeholder="Entered twice" /></Field>
            <div className="flex gap-2">
              <button disabled={busy} className={`${primaryButton} flex-1`}>Void expense</button>
              <button type="button" className={quietButton} onClick={() => setVoiding(null)}>Keep</button>
            </div>
          </form>
        </Modal>
      )}
    </main>
  );
};

export default Expenses;
