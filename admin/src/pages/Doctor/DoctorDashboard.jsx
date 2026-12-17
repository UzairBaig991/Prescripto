import { useContext, useEffect, useState } from 'react';
import axios from 'axios';
import CountUp from '../../components/CountUp';
import { toast } from 'react-toastify';
import { DoctorContext } from '../../context/DoctorContext';

const formatDate = (date) => {
  if (!date) return '—';
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

const DoctorDashboard = () => {
  const { backendUrl, dToken } = useContext(DoctorContext);
  const [dashboardData, setDashboardData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    axios
      .get(`${backendUrl}/api/doctor/dashboard`, { headers: { dtoken: dToken } })
      .then(({ data }) => {
        if (!active) return;
        if (data.success) {
          setDashboardData(data.dashboardData);
        } else {
          toast.error(data.message || 'Unable to load dashboard.');
        }
      })
      .catch((error) => {
        if (active) toast.error(error.response?.data?.message || 'Unable to load dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [backendUrl, dToken]);

  const cards = dashboardData
    ? [
        { label: 'Earnings', value: <>Rs. <CountUp value={dashboardData.earnings} /></> },
        { label: 'Upcoming Visits', value: <CountUp value={dashboardData.upcoming} /> },
        { label: 'Completed Visits', value: <CountUp value={dashboardData.completed} /> },
        { label: 'Total Patients', value: <CountUp value={dashboardData.patients} /> },
        {
          label: 'Patient Rating',
          value: dashboardData.reviewCount
            ? `${dashboardData.rating} ★ (${dashboardData.reviewCount})`
            : 'No reviews yet',
        },
      ]
    : [];

  return (
    <main className="m-5 w-full max-w-6xl">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-gray-800">
            {dashboardData ? `Welcome, ${dashboardData.doctorName}` : 'Doctor Dashboard'}
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            {dashboardData?.speciality || 'Overview of your schedule, patients, and earnings.'}
          </p>
        </div>
        {dashboardData && (
          <span
            className={`rounded-full px-3 py-1 text-xs font-medium ${
              dashboardData.available
                ? 'bg-green-50 text-green-700 border border-green-200'
                : 'bg-gray-100 text-gray-600 border border-gray-200'
            }`}
          >
            {dashboardData.available ? 'Accepting Appointments' : 'Unavailable'}
          </span>
        )}
      </header>

      {loading ? (
        <p className="py-12 text-center text-gray-500">Loading dashboard…</p>
      ) : dashboardData ? (
        <>
          <section className="fx-stagger grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {cards.map((card) => (
              <article key={card.label} className="fx-card rounded-2xl border bg-white p-5 shadow-sm">
                <p className="text-xs font-medium uppercase tracking-wide text-gray-500">{card.label}</p>
                <p className="mt-2 text-2xl font-semibold text-gray-900">{card.value}</p>
              </article>
            ))}
          </section>

          <section className="mt-7 rounded-xl border bg-white shadow-sm">
            <div className="border-b px-5 py-4">
              <h2 className="font-semibold text-gray-800">Latest Appointments</h2>
              <p className="mt-1 text-sm text-gray-500">Your most recent patient bookings.</p>
            </div>
            {dashboardData.latestAppointments?.length ? (
              <div className="divide-y">
                {dashboardData.latestAppointments.map((appointment) => (
                  <div
                    key={appointment._id}
                    className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="font-medium text-gray-900">{appointment.userData?.name || 'Patient'}</p>
                      <p className="text-xs text-gray-500">
                        {appointment.reason ? `Reason: ${appointment.reason}` : appointment.userData?.email || '—'}
                      </p>
                    </div>
                    <div className="text-sm text-gray-600 sm:text-right">
                      <p>
                        {formatDate(appointment.slotDate)} · {appointment.slotTime}
                      </p>
                      <span
                        className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          appointment.cancelled
                            ? 'bg-red-50 text-red-700'
                            : appointment.isCompleted
                              ? 'bg-green-50 text-green-700'
                              : 'bg-blue-50 text-blue-700'
                        }`}
                      >
                        {appointment.noShow ? 'Missed' : appointment.cancelled ? 'Cancelled' : appointment.isCompleted ? 'Completed' : 'Upcoming'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="px-5 py-10 text-center text-sm text-gray-500">No appointments yet.</p>
            )}
          </section>
        </>
      ) : (
        <p className="rounded-lg border bg-white p-5 text-sm text-gray-600">
          Dashboard data could not be loaded.
        </p>
      )}
    </main>
  );
};

export default DoctorDashboard;
