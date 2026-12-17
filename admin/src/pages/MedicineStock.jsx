import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { Field, inputClass, Modal, PageHeader, primaryButton, quietButton } from '../components/finance/ui';
import { useStaffApi } from '../utils/useFinanceApi';
import { daysAgo, downloadCsv, formatRs, formatVisitDate } from '../utils/finance';

const FILTERS = [
  ['all', 'All', () => true],
  ['low', 'Running low', (row) => row.active && row.low],
  ['expiring', 'Expiring soon', (row) => row.expiring > 0],
  ['expired', 'Expired', (row) => row.expired > 0],
];
const BLANK = { name: '', unit: 'tablet', price: '', reorderLevel: 10 };

const Badge = ({ tone, children }) => <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${tone}`}>{children}</span>;

const MedicineStock = () => {
  const api = useStaffApi('pharmacy');
  const [medicines, setMedicines] = useState(null);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [dialog, setDialog] = useState(null);
  const [form, setForm] = useState(BLANK);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get('/medicines').then((data) => setMedicines(data.medicines)).catch((error) => {
      setMedicines([]);
      toast.error(error.message);
    });
  }, [api]);

  const open = (type, fields, extra = {}) => {
    setForm(fields);
    setDialog({ type, ...extra });
  };
  const change = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));
  const run = async (action) => {
    if (busy) return;
    setBusy(true);
    try {
      const { medicine, message } = await action();
      setMedicines((list) => [...list.filter((row) => row._id !== medicine._id), medicine].sort((a, b) => a.name.localeCompare(b.name)));
      toast.success(message);
      setDialog(null);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  };
  const submit = (event) => {
    event.preventDefault();
    const { type, medicine, batch } = dialog;
    if (type === 'add') run(() => api.post('/medicines', form));
    else if (type === 'edit') run(() => api.patch(`/medicines/${medicine._id}`, form));
    else if (type === 'receive') run(() => api.post(`/medicines/${medicine._id}/batches`, form));
    else run(() => api.patch(`/medicines/${medicine._id}/batches/${batch._id}`, { ...form, seen: batch.quantity }));
  };

  const query = search.trim().toLowerCase();
  const matches = FILTERS.find(([key]) => key === filter)[2];
  const shown = (medicines || []).filter((row) => matches(row) && row.name.toLowerCase().includes(query));
  const exportCsv = () =>
    downloadCsv(`prescripto-medicine-stock-${daysAgo(0)}`, [
      ['Medicine', 'Batch', 'Expires', 'Quantity', 'Unit', 'Price (Rs.)'],
      ...medicines.flatMap((row) => row.batches.map((batch) => [row.name, batch.batchNo, batch.expiry, batch.quantity, row.unit, row.price])),
    ]);
  const titles = { add: 'Add medicine', edit: 'Edit medicine', receive: `Receive ${dialog?.medicine?.name}`, correct: `Correct ${dialog?.medicine?.name}` };

  return (
    <main className="m-5 w-full max-w-5xl">
      <PageHeader title="Medicine Stock" subtitle="Medicines are given out from the batch that expires first. Expired ones are never given.">
        <div className="flex gap-2">
          {medicines?.length > 0 && <button type="button" className={quietButton} onClick={exportCsv}>Export CSV</button>}
          <button type="button" className={primaryButton} onClick={() => open('add', BLANK)}>Add medicine</button>
        </div>
      </PageHeader>
      <section className="rounded-xl border bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-3 border-b p-4">
          <div className="flex flex-wrap gap-2">
            {FILTERS.map(([key, label, test]) => {
              const count = key === 'all' ? 0 : (medicines || []).filter(test).length;
              return (
                <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}
                  className={`rounded-full px-4 py-1.5 text-sm font-medium ${filter === key ? 'bg-primary text-white' : 'border border-gray-300 text-gray-600 hover:bg-gray-50'}`}>
                  {label}{count > 0 && ` (${count})`}
                </button>
              );
            })}
          </div>
          <input type="search" aria-label="Search medicines" placeholder="Medicine name" className={`${inputClass} sm:!w-56 sm:ml-auto`} value={search} onChange={(event) => setSearch(event.target.value)} />
        </div>
        {!medicines ? (
          <p className="p-10 text-center text-sm text-gray-500">Loading stock…</p>
        ) : shown.length === 0 ? (
          <p className="p-10 text-center text-sm text-gray-500">{medicines.length ? 'Nothing here.' : 'No medicines yet. Add the first one, then receive its stock.'}</p>
        ) : (
          <ul className="divide-y text-sm">
            {shown.map((row) => (
              <li key={row._id} className="px-5 py-4">
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                  <div className="min-w-0 flex-1 basis-56">
                    <p className={`break-words text-base font-medium ${row.active ? 'text-gray-900' : 'text-gray-500'}`}>{row.name}{!row.active && ' (hidden)'}</p>
                    <p className="text-gray-500">{row.stock} in stock · {formatRs(row.price)} a {row.unit}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {row.active && row.low && <Badge tone="bg-amber-50 text-amber-700">{row.stock ? 'Running low' : 'Out of stock'}</Badge>}
                    {row.expiring > 0 && <Badge tone="bg-amber-50 text-amber-700">{row.expiring} expiring soon</Badge>}
                    {row.expired > 0 && <Badge tone="bg-red-50 text-red-700">{row.expired} expired</Badge>}
                  </div>
                  <div className="flex gap-2">
                    <button type="button" aria-label={`Receive ${row.name}`} className={primaryButton} onClick={() => open('receive', { quantity: '', expiry: '', batchNo: '' }, { medicine: row })}>Receive</button>
                    <button type="button" aria-label={`Edit ${row.name}`} className={quietButton} onClick={() => open('edit', { name: row.name, unit: row.unit, price: row.price, reorderLevel: row.reorderLevel }, { medicine: row })}>Edit</button>
                  </div>
                </div>
                {row.batches.length > 0 && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-gray-600">{row.batches.length} {row.batches.length === 1 ? 'batch' : 'batches'}</summary>
                    <ul className="mt-1 max-w-xl divide-y rounded-lg border">
                      {row.batches.map((batch) => (
                        <li key={batch._id} className="flex flex-wrap items-center justify-between gap-3 px-3 py-2">
                          <span className="text-gray-700">{batch.batchNo || 'No batch number'} · expires {formatVisitDate(batch.expiry)}</span>
                          <span className="flex gap-3">
                            <span className="font-medium text-gray-900">{batch.quantity}</span>
                            <button type="button" className="font-medium text-primary hover:underline" onClick={() => open('correct', { quantity: batch.quantity, reason: '' }, { medicine: row, batch })}>Correct</button>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      {dialog && (
        <Modal title={titles[dialog.type]} onClose={() => setDialog(null)}>
          <form onSubmit={submit} className="space-y-4">
            {(dialog.type === 'add' || dialog.type === 'edit') && (
              <>
                <Field label="Name and strength"><input required minLength={2} maxLength={100} className={inputClass} value={form.name} onChange={change('name')} placeholder="Paracetamol 500mg" /></Field>
                <div className="grid grid-cols-2 gap-4">
                  <Field label="Sold by the"><input required maxLength={20} className={inputClass} value={form.unit} onChange={change('unit')} placeholder="tablet, bottle" /></Field>
                  <Field label="Price each (Rs.)"><input required type="number" min="0" step="0.01" className={inputClass} value={form.price} onChange={change('price')} /></Field>
                </div>
                <Field label="Warn me at" hint="Shows as running low at this many or fewer."><input required type="number" min="0" step="1" className={inputClass} value={form.reorderLevel} onChange={change('reorderLevel')} /></Field>
              </>
            )}
            {dialog.type === 'receive' && (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <Field label="Quantity"><input required type="number" min="1" step="1" className={inputClass} value={form.quantity} onChange={change('quantity')} /></Field>
                  <Field label="Expires on"><input required type="date" min={daysAgo(-1)} className={inputClass} value={form.expiry} onChange={change('expiry')} /></Field>
                </div>
                <Field label="Batch number (optional)"><input maxLength={40} className={inputClass} value={form.batchNo} onChange={change('batchNo')} /></Field>
              </>
            )}
            {dialog.type === 'correct' && (
              <>
                <Field label="Correct count" hint="Enter 0 when you throw a batch away."><input required type="number" min="0" step="1" className={inputClass} value={form.quantity} onChange={change('quantity')} /></Field>
                <Field label="Reason"><input required minLength={3} maxLength={200} className={inputClass} value={form.reason} onChange={change('reason')} placeholder="Expired, broken or counted again" /></Field>
              </>
            )}
            <div className="flex gap-2">
              <button disabled={busy} className={`${primaryButton} flex-1`}>{busy ? 'Saving…' : 'Save'}</button>
              {dialog.type === 'edit' && (
                <button type="button" disabled={busy} className={quietButton} onClick={() => run(() => api.patch(`/medicines/${dialog.medicine._id}`, { active: !dialog.medicine.active }))}>
                  {dialog.medicine.active ? 'Hide' : 'Show again'}
                </button>
              )}
            </div>
          </form>
        </Modal>
      )}
    </main>
  );
};

export default MedicineStock;
