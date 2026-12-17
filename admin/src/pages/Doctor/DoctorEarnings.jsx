import { useContext, useEffect, useState } from 'react';
import axios from 'axios';
import { DoctorContext } from '../../context/DoctorContext';
import { PageHeader, Pill } from '../../components/finance/ui';
import { BILL_STATUS, formatRs, formatVisitDate } from '../../utils/finance';

const monthName = (key) =>
  new Date(`${key}-15T12:00:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

const DoctorEarnings = () => {
  const { backendUrl, dToken } = useContext(DoctorContext);
  const [earnings, setEarnings] = useState(null);
  const [failed, setFailed] = useState('');

  useEffect(() => {
    let active = true;
    axios
      .get(`${backendUrl}/api/doctor/earnings`, { headers: { dtoken: dToken } })
      .then(({ data }) => active && setEarnings(data.earnings))
      .catch((error) => active && setFailed(error.response?.data?.message || 'Unable to load earnings.'));
    return () => {
      active = false;
    };
  }, [backendUrl, dToken]);

  return (
    <main className="m-5 w-full max-w-5xl">
      <PageHeader title="My Earnings" subtitle="Fees the clinic has received for your visits, before any share or deductions." />
      {failed && <p className="rounded-xl border bg-white p-5 text-sm text-red-600">{failed}</p>}
      {!earnings ? (
        !failed && <p className="py-12 text-center text-gray-500">Loading earnings…</p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            {[
              ['Received', earnings.totals.received, `${earnings.totals.paidVisits} paid visits`],
              ['Still owed', earnings.totals.owed, 'Completed visits not fully paid'],
              ['Refunded', earnings.totals.refunded, 'Returned to patients'],
            ].map(([label, value, hint]) => (
              <article key={label} className="rounded-xl border bg-white p-5 shadow-sm">
                <p className="text-sm text-gray-500">{label}</p>
                <p className="mt-1 text-3xl font-semibold text-gray-900">{formatRs(value)}</p>
                <p className="mt-1 text-xs text-gray-500">{hint}</p>
              </article>
            ))}
          </div>
          <div className="mt-5 grid items-start gap-5 lg:grid-cols-[1fr_1.6fr]">
            <section className="rounded-xl border bg-white p-5 shadow-sm">
              <h2 className="font-semibold text-gray-800">By visit month</h2>
              {earnings.months.length === 0 && <p className="mt-3 text-sm text-gray-500">No income yet.</p>}
              <ul className="mt-2 divide-y text-sm">
                {earnings.months.map((month) => (
                  <li key={month.month} className="flex justify-between gap-3 py-2.5 text-gray-700">
                    <span>{monthName(month.month)}<span className="block text-xs text-gray-500">{month.visits} visits</span></span>
                    <span className="text-right font-medium text-gray-900">{formatRs(month.received)}{month.owed > 0 && <span className="block text-xs font-normal text-gray-500">{formatRs(month.owed)} owed</span>}</span>
                  </li>
                ))}
              </ul>
            </section>
            <section className="rounded-xl border bg-white p-5 shadow-sm">
              <h2 className="font-semibold text-gray-800">Recent visits</h2>
              {earnings.visits.length === 0 && <p className="mt-3 text-sm text-gray-500">Paid and completed visits will appear here.</p>}
              <ul className="mt-2 divide-y text-sm">
                {earnings.visits.map((visit) => (
                  <li key={visit._id} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="text-gray-800">{visit.patientName}<span className="block text-xs text-gray-500">{formatVisitDate(visit.slotDate)} · {visit.bookingRef}</span></span>
                    <span className="flex items-center gap-3"><Pill status={visit.status} map={BILL_STATUS} /><span className="whitespace-nowrap font-medium text-gray-900">{formatRs(visit.net)}</span></span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </>
      )}
    </main>
  );
};

export default DoctorEarnings;
