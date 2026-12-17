import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { inputClass, PageHeader, Pager } from '../../components/finance/ui';
import useFinanceApi from '../../utils/useFinanceApi';
import { formatMoment } from '../../utils/finance';

const AREAS = [
  ['', 'Everything'],
  ['payment', 'Payments and refunds'],
  ['discount', 'Discounts'],
  ['drawer', 'Cash drawers'],
  ['charge', 'Extras on bills'],
  ['visit', 'Front desk'],
  ['lab', 'Lab'],
  ['pharmacy', 'Pharmacy'],
  ['expense', 'Expenses'],
  ['staff', 'Staff accounts'],
  ['security', 'Sign-in security'],
  ['settings', 'Prices and payment methods'],
];

const ActivityLog = () => {
  const api = useFinanceApi();
  const [area, setArea] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);

  useEffect(() => {
    let active = true;
    api
      .get('/audit', { area, page })
      .then((result) => active && setData(result))
      .catch((error) => {
        if (!active) return;
        setData((current) => current || { entries: [], pages: 1, total: 0 });
        toast.error(error.message);
      });
    return () => {
      active = false;
    };
  }, [api, area, page]);

  return (
    <main className="m-5 w-full max-w-5xl">
      <PageHeader title="Activity Log" subtitle="Who did what at the desk and with the clinic's money. Entries cannot be edited or deleted here.">
        <select aria-label="Show" className={`${inputClass} !w-auto`} value={area} onChange={(event) => { setPage(1); setArea(event.target.value); }}>
          {AREAS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </PageHeader>
      <section className="rounded-xl border bg-white shadow-sm">
        {!data ? (
          <p className="p-10 text-center text-sm text-gray-500">Loading activity…</p>
        ) : data.entries.length === 0 ? (
          <p className="p-10 text-center text-sm text-gray-500">Nothing has been recorded yet.</p>
        ) : (
          <ul className="divide-y">
            {data.entries.map((entry) => (
              <li key={entry._id} className="px-5 py-3 text-sm">
                <p className="text-gray-800">{entry.summary}</p>
                <p className="mt-0.5 text-xs text-gray-500">{entry.actorName} ({entry.actorRole}) · {formatMoment(entry.createdAt)}</p>
              </li>
            ))}
          </ul>
        )}
        {data && <Pager page={page} pages={data.pages} total={data.total} onPage={setPage} />}
      </section>
    </main>
  );
};

export default ActivityLog;
