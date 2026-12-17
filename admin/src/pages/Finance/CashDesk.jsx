import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import DrawerBar from '../../components/finance/DrawerBar';
import VisitBill from '../../components/finance/VisitBill';
import { inputClass, PageHeader, Pill } from '../../components/finance/ui';
import useFinanceApi from '../../utils/useFinanceApi';
import { BILL_STATUS, formatRs, formatVisitDate } from '../../utils/finance';

const VIEWS = [
  ['today', 'Today'],
  ['due', 'Unpaid'],
  ['refund', 'Refunds due'],
];
const EMPTY = {
  today: 'No visits are booked for today.',
  due: 'Nobody owes anything. All visits up to today are paid.',
  refund: 'No refunds are waiting.',
};

const CashDesk = () => {
  const api = useFinanceApi();
  const [params, setParams] = useSearchParams();
  const selectedId = params.get('visit') || '';
  const [view, setView] = useState('today');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [visits, setVisits] = useState(null);
  const [shift, setShift] = useState(undefined);
  const billRef = useRef(null);

  // On a phone the bill sits below the list, so bring it into view.
  useEffect(() => {
    if (selectedId && window.matchMedia('(max-width: 1023px)').matches) {
      billRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [selectedId]);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const loadShift = useCallback(() => {
    api
      .get('/shifts/current')
      .then((data) => setShift(data.shift))
      .catch((error) => toast.error(error.message));
  }, [api]);

  const loadVisits = useCallback(
    () => api.get('/visits', { view, q: query }).then((data) => data.visits),
    [api, query, view]
  );

  useEffect(() => {
    loadShift();
  }, [loadShift]);

  useEffect(() => {
    let active = true;
    setVisits(null);
    loadVisits()
      .then((list) => active && setVisits(list))
      .catch((error) => {
        if (!active) return;
        setVisits([]);
        toast.error(error.message);
      });
    return () => {
      active = false;
    };
  }, [loadVisits]);

  const refresh = () => {
    loadShift();
    loadVisits().then(setVisits).catch(() => {});
  };

  return (
    <main className="m-5 w-full max-w-6xl">
      <PageHeader title="Cash Desk" subtitle="Find a visit, take the payment and print the receipt." />
      {shift !== undefined && <DrawerBar shift={shift} onChange={setShift} />}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <section className="rounded-xl border bg-white shadow-sm">
          <div className="space-y-3 border-b p-4">
            <input
              aria-label="Search visits"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Patient, phone, doctor or booking ref"
              className={inputClass}
            />
            <div className="flex flex-wrap gap-2">
              {VIEWS.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={!query && view === key}
                  onClick={() => {
                    setView(key);
                    setSearch('');
                    setQuery('');
                  }}
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    !query && view === key ? 'bg-primary text-white' : 'border border-gray-300 text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {visits === null ? (
            <p className="p-8 text-center text-sm text-gray-500">Loading visits…</p>
          ) : visits.length === 0 ? (
            <p className="p-8 text-center text-sm text-gray-500">{query ? `Nothing matches “${query}”.` : EMPTY[view]}</p>
          ) : (
            <ul className="max-h-[65vh] divide-y overflow-y-auto">
              {visits.map((visit) => (
                <li key={visit._id}>
                  <button
                    type="button"
                    aria-current={selectedId === visit._id}
                    onClick={() => setParams({ visit: visit._id })}
                    className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left ${
                      selectedId === visit._id ? 'bg-indigo-50' : 'hover:bg-gray-50'
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-gray-900">{visit.patientName}</span>
                      <span className="block truncate text-xs text-gray-500">
                        {visit.doctorName} · {formatVisitDate(visit.slotDate)}, {visit.slotTime}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-sm font-semibold text-gray-900">
                        {formatRs(visit.billing.status === 'refund_due' ? visit.billing.held : visit.billing.balance || visit.billing.net)}
                      </span>
                      <Pill status={visit.billing.status} map={BILL_STATUS} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {selectedId ? (
          <div ref={billRef} className="min-w-0 scroll-mt-20">
            <VisitBill key={selectedId} visitId={selectedId} drawerOpen={Boolean(shift)} onChanged={refresh} />
          </div>
        ) : (
          <p className="rounded-xl border border-dashed border-gray-300 p-10 text-center text-sm text-gray-500">
            Choose a visit to see its bill.
          </p>
        )}
      </div>
    </main>
  );
};

export default CashDesk;
