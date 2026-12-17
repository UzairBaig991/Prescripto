import { useState } from 'react';
import { toast } from 'react-toastify';
import DispenseDialog from '../components/DispenseDialog';
import { inputClass, PageHeader, Pager, primaryButton, quietButton } from '../components/finance/ui';
import { useStaffApi } from '../utils/useFinanceApi';
import usePagedList from '../utils/usePagedList';
import { formatMoment, formatRs } from '../utils/finance';

const VIEWS = [['todo', 'To do'], ['done', 'Finished']];

const Pharmacy = () => {
  const api = useStaffApi('pharmacy');
  const [view, setView] = useState('todo');
  const [search, setSearch] = useState('');
  // Goes up after each change, which loads the list again.
  const [version, setVersion] = useState(0);
  const { items: prescriptions, loading, page, pages, total, setPage } = usePagedList(api, '/prescriptions', 'prescriptions', { view, q: search, v: version });
  const [giving, setGiving] = useState(null);
  const [askId, setAskId] = useState('');
  const [busy, setBusy] = useState(false);

  const act = async (path) => {
    setBusy(true);
    try {
      toast.success((await api.post(path)).message);
      setVersion((count) => count + 1);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
      setAskId('');
    }
  };

  return (
    <main className="m-5 w-full max-w-5xl">
      <PageHeader title="Pharmacy" subtitle="Prescriptions from the last 7 days. What you give joins the patient's bill." />
      <section className="rounded-xl border bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-3 border-b p-4">
          <div className="flex gap-2">
            {VIEWS.map(([key, label]) => (
              <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)}
                className={`rounded-full px-4 py-1.5 text-sm font-medium ${view === key ? 'bg-primary text-white' : 'border border-gray-300 text-gray-600 hover:bg-gray-50'}`}>
                {label}
              </button>
            ))}
          </div>
          <input type="search" aria-label="Search prescriptions" placeholder="Patient, phone or booking ref" className={`${inputClass} sm:!w-64 sm:ml-auto`} value={search} onChange={(event) => setSearch(event.target.value)} />
        </div>
        {loading && prescriptions.length === 0 ? (
          <p className="p-10 text-center text-sm text-gray-500">Loading prescriptions…</p>
        ) : prescriptions.length === 0 ? (
          <p className="p-10 text-center text-sm text-gray-500">{search ? 'No prescriptions match.' : view === 'todo' ? 'No prescriptions are waiting.' : 'Nothing finished yet.'}</p>
        ) : (
          <ul className="divide-y">
            {prescriptions.map((row) => (
              <li key={row._id} className="flex flex-wrap items-start gap-x-5 gap-y-3 px-5 py-4 text-sm">
                <div className="min-w-0 flex-1 basis-72">
                  <p className="break-words text-base font-medium text-gray-900">{row.patientName}</p>
                  <p className="text-gray-500">{[row.patientPhone, row.doctorName, formatMoment(row.issuedAt)].filter(Boolean).join(' · ')}</p>
                  {row.allergies && <p className="font-medium text-red-600">Allergies: {row.allergies}{row.allergyConfirmed && '. The doctor was warned and confirmed.'}</p>}
                  <ul className="ml-5 mt-2 list-disc text-gray-800">{row.medicines.map((line, index) => <li key={index}>{line}</li>)}</ul>
                  {row.given.map((item) => (
                    <div key={item._id} className="mt-2 flex flex-wrap items-center gap-x-3 rounded-lg bg-gray-50 px-3 py-2 text-gray-700">
                      <span className="flex-1">Given by {item.byName}: {item.items.map((medicine) => `${medicine.name} x${medicine.quantity}`).join(', ')} ({formatRs(item.total)})</span>
                      {askId === item._id ? (
                        <span className="flex gap-3 font-medium">
                          <button type="button" disabled={busy} className="text-red-600 hover:underline" onClick={() => act(`/dispenses/${item._id}/undo`)}>Return to stock</button>
                          <button type="button" className="text-gray-600 hover:underline" onClick={() => setAskId('')}>Keep</button>
                        </span>
                      ) : (
                        <button type="button" className="font-medium text-gray-500 hover:text-red-600" onClick={() => setAskId(item._id)}>Undo</button>
                      )}
                    </div>
                  ))}
                  {row.pharmacyStatus === 'skipped' && <p className="mt-2 text-gray-500">Did not buy here.</p>}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={view === 'todo' ? primaryButton : quietButton} onClick={() => setGiving(row)}>{row.given.length ? 'Give more' : 'Give medicines'}</button>
                  {view === 'todo' && <button type="button" disabled={busy} className={quietButton} onClick={() => act(`/prescriptions/${row._id}/skip`)}>Buying elsewhere</button>}
                </div>
              </li>
            ))}
          </ul>
        )}
        <Pager page={page} pages={pages} total={total} onPage={setPage} />
      </section>
      {giving && <DispenseDialog api={api} prescription={giving} onClose={() => setGiving(null)} onDone={() => { setGiving(null); setVersion((count) => count + 1); }} />}
    </main>
  );
};

export default Pharmacy;
