import { useEffect, useState } from 'react';
import BarChart from '../../components/BarChart';
import DateRange from '../../components/DateRange';
import { PageHeader } from '../../components/finance/ui';
import useFinanceApi from '../../utils/useFinanceApi';
import { daysAgo } from '../../utils/finance';

const card = 'rounded-xl border bg-white p-5 shadow-sm';
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const minutes = (value) => (value === null ? '—' : `${value} min`);
const percent = (value) => (value === null ? '—' : `${value}%`);

const Performance = () => {
  const api = useFinanceApi();
  const [range, setRange] = useState(() => ({ from: daysAgo(29), to: daysAgo(0) }));
  const [report, setReport] = useState(null);
  const [failed, setFailed] = useState('');

  useEffect(() => {
    if (!range.from || !range.to) return undefined;
    let active = true;
    api
      .get('/performance', range)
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

  return (
    <main className="m-5 w-full max-w-6xl">
      <PageHeader title="Clinic Performance" subtitle="How busy the clinic is, how long patients wait and how many don't come." />
      <DateRange range={range} onChange={setRange} />
      {failed && <p className="mb-5 rounded-xl border bg-white p-5 text-sm text-red-600">{failed}</p>}
      {!report ? (
        !failed && <p className="py-12 text-center text-gray-500">Loading report…</p>
      ) : report.booked === 0 ? (
        <p className={`${card} py-12 text-center text-sm text-gray-500`}>No visits in this period.</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[
              ['Visits booked', report.booked, `${report.completed} completed, ${report.cancelled} cancelled`],
              ['Average wait', minutes(report.averageWait), 'From check-in to being called'],
              ['Average time with doctor', minutes(report.averageConsult), 'From being called to finishing'],
              ['Missed', percent(report.missedRate), `${report.missed} of ${report.missed + report.completed} expected patients`],
            ].map(([label, value, hint]) => (
              <article key={label} className={card}>
                <p className="text-sm text-gray-500">{label}</p>
                <p className="mt-1 text-3xl font-semibold text-gray-900">{value}</p>
                <p className="mt-1 text-xs text-gray-500">{hint}</p>
              </article>
            ))}
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            <section className={card}>
              <h2 className="mb-4 font-semibold text-gray-800">Visits by hour of day</h2>
              <BarChart bars={report.byHour.map(({ hour, visits }) => ({ label: String(hour).padStart(2, '0'), title: `${hour}:00 to ${hour + 1}:00`, value: visits }))} />
            </section>
            <section className={card}>
              <h2 className="mb-4 font-semibold text-gray-800">Visits by day of week</h2>
              <BarChart bars={[1, 2, 3, 4, 5, 6, 0].map((day) => ({ label: DAYS[day].slice(0, 3), title: DAYS[day], value: report.byWeekday[day] }))} />
            </section>
          </div>

          <div className="mt-5 grid items-start gap-5 lg:grid-cols-3">
            <section className={`${card} overflow-x-auto lg:col-span-2`}>
              <h2 className="font-semibold text-gray-800">By doctor</h2>
              <table className="mt-3 w-full min-w-[480px] text-left text-sm text-gray-700">
                <thead className="text-xs text-gray-500">
                  <tr>{['Doctor', 'Booked', 'Completed', 'Missed', 'Wait', 'With doctor'].map((heading) => <th key={heading} className="py-2 pr-3 font-medium">{heading}</th>)}</tr>
                </thead>
                <tbody className="divide-y">
                  {report.byDoctor.map((row) => (
                    <tr key={row.docId}>
                      <td className="py-2.5 pr-3 font-medium text-gray-900">{row.name}</td>
                      <td>{row.booked}</td><td>{row.completed}</td><td>{percent(row.missedRate)}</td>
                      <td>{minutes(row.averageWait)}</td><td>{minutes(row.averageConsult)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
            <section className={card}>
              <h2 className="font-semibold text-gray-800">Where they come from</h2>
              <dl className="mt-3 divide-y text-sm text-gray-700">
                {[
                  ['Booked online', report.sources.online],
                  ['Walk-ins', report.sources.walk_in],
                  ['By phone', report.sources.phone],
                  ['New patients', report.patients.new],
                  ['Returning patients', report.patients.returning],
                ].map(([label, value]) => (
                  <div key={label} className="flex justify-between py-2"><dt>{label}</dt><dd className="font-medium">{value}</dd></div>
                ))}
              </dl>
            </section>
          </div>
        </>
      )}
    </main>
  );
};

export default Performance;
