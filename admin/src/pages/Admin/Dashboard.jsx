import { useContext, useEffect, useState } from 'react';
import axios from 'axios';
import CountUp from '../../components/CountUp';
import { toast } from 'react-toastify';
import { AdminContext } from '../../context/AdminContext';

const formatDate = (date) => {
  if (!date) return '—';
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

const Dashboard = () => {
  const { backendUrl, aToken } = useContext(AdminContext);
  const [dashboardData, setDashboardData] = useState(null);
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    axios
      .get(`${backendUrl}/api/health`)
      .then(({ data }) => {
        if (active && data) setHealth(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [backendUrl]);

  useEffect(() => {
    let active = true;
    axios
      .get(`${backendUrl}/api/admin/dashboard`, { headers: { atoken: aToken } })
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
  }, [aToken, backendUrl]);

  const cards = dashboardData
    ? [
        {
          label: 'Total Revenue',
          value: <>Rs. <CountUp value={dashboardData.revenue || 0} /></>,
          sub: `Rs. ${(dashboardData.collected || 0).toLocaleString('en-US')} received · Rs. ${(dashboardData.outstanding || 0).toLocaleString('en-US')} owed`,
        },
        {
          label: 'Doctors',
          value: <CountUp value={dashboardData.doctors} />,
          sub: `${dashboardData.availableDoctors ?? dashboardData.doctors} available`,
        },
        {
          label: 'Patients',
          value: <CountUp value={dashboardData.patients} />,
          sub: 'Registered accounts',
        },
        {
          label: 'Appointments',
          value: <CountUp value={dashboardData.appointments} />,
          sub: `${dashboardData.upcomingAppointments || 0} upcoming · ${dashboardData.completedAppointments || 0} done`,
        },
      ]
    : [];

  const maxSpecCount = Math.max(
    1,
    ...(dashboardData?.specialityBreakdown?.map((item) => item.count) || [1])
  );

  return (
    <main className="m-5 w-full max-w-6xl">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-gray-800">Clinic <span className="fx-text">Analytics</span> Dashboard</h1>
          <p className="mt-1 text-sm text-gray-500">Live overview of bookings, doctors, revenue, and specialities.</p>
        </div>
        {dashboardData?.averageRating > 0 && (
          <div className="rounded-full border bg-white px-4 py-1.5 text-sm font-medium text-gray-700 shadow-sm">
            Avg Doctor Rating: <span className="text-amber-500">★ {dashboardData.averageRating}</span>
          </div>
        )}
      </header>

      {loading ? (
        <p className="py-12 text-center text-gray-500">Loading dashboard…</p>
      ) : dashboardData ? (
        <>
          <section className="fx-stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {cards.map((card) => (
              <article key={card.label} className="fx-card rounded-2xl border bg-white p-5 shadow-sm">
                <p className="text-xs font-medium uppercase tracking-wide text-gray-500">{card.label}</p>
                <p className="mt-2 text-3xl font-semibold text-gray-900">{card.value}</p>
                <p className="mt-1 text-xs text-gray-500">{card.sub}</p>
              </article>
            ))}
          </section>

          {health && (
            <section className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white px-5 py-3.5 text-xs shadow-sm">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5 font-semibold text-gray-800">
                  <span className={`h-2 w-2 rounded-full ${health.database === 'connected' ? 'bg-emerald-500' : 'bg-red-500'}`} />
                  System: {health.status === 'ok' ? 'Operational' : 'Degraded'}
                </span>
                <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-gray-600">
                  DB: {health.database}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 font-medium ${
                    health.channels?.emailConfigured ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                  }`}
                >
                  Email SMTP: {health.channels?.emailConfigured ? 'Active' : 'Not Configured'}
                </span>
                <span className={`rounded-full px-2.5 py-0.5 font-medium ${health.channels?.cardPayments ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-600'}`}>
                  Online cards: {health.channels?.cardPayments ? 'Active' : 'Off'}
                </span>
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-indigo-700 font-medium">
                  WhatsApp: {health.channels?.whatsappMode || 'direct_link'}
                </span>
              </div>
              <span className="text-gray-500">
                Uptime: {Math.floor((health.uptimeSeconds || 0) / 60)}m · RAM: {health.memoryMb || 0} MB
              </span>
            </section>
          )}

          <section className="mt-7 grid gap-6 lg:grid-cols-2">
            {/* Speciality Demand Breakdown */}
            <div className="rounded-xl border bg-white p-5 shadow-sm">
              <h2 className="font-semibold text-gray-800">Appointments by Speciality</h2>
              <p className="mt-1 text-xs text-gray-500">Most requested departments across all bookings.</p>
              {dashboardData.specialityBreakdown?.length ? (
                <div className="mt-5 space-y-3">
                  {dashboardData.specialityBreakdown.map((item) => (
                    <div key={item.speciality}>
                      <div className="flex justify-between text-xs font-medium text-gray-700">
                        <span>{item.speciality}</span>
                        <span>{item.count}</span>
                      </div>
                      <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-gray-100">
                        <div
                          className="fx-bar h-full rounded-full bg-primary"
                          style={{ width: `${Math.round((item.count / maxSpecCount) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="py-8 text-center text-sm text-gray-500">No appointment data yet.</p>
              )}
            </div>

            {/* Top Doctors */}
            <div className="rounded-xl border bg-white p-5 shadow-sm">
              <h2 className="font-semibold text-gray-800">Most Booked Doctors</h2>
              <p className="mt-1 text-xs text-gray-500">Top doctors by total patient appointments.</p>
              {dashboardData.topDoctors?.length ? (
                <ul className="mt-4 divide-y">
                  {dashboardData.topDoctors.map((doc, idx) => (
                    <li key={doc.docId} className="flex items-center justify-between py-3 text-sm">
                      <div className="flex items-center gap-3">
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-primary">
                          {idx + 1}
                        </span>
                        <div>
                          <p className="font-medium text-gray-900">{doc.name}</p>
                          <p className="text-xs text-gray-500">{doc.speciality}</p>
                        </div>
                      </div>
                      <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-700">
                        {doc.bookings} {doc.bookings === 1 ? 'booking' : 'bookings'}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="py-8 text-center text-sm text-gray-500">No doctor bookings yet.</p>
              )}
            </div>
          </section>

          <section className="mt-7 rounded-xl border bg-white shadow-sm">
            <div className="border-b px-5 py-4">
              <h2 className="font-semibold text-gray-800">Recent appointments</h2>
              <p className="mt-1 text-sm text-gray-500">Latest bookings across all doctors.</p>
            </div>
            {dashboardData.recentAppointments.length ? (
              <div className="divide-y">
                {dashboardData.recentAppointments.map((appointment) => (
                  <div
                    key={appointment._id}
                    className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="font-medium text-gray-800">{appointment.userData?.name || 'Patient'}</p>
                      <p className="text-sm text-gray-500">with {appointment.docData?.name || 'Doctor'}</p>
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
              <p className="px-5 py-10 text-center text-sm text-gray-500">
                No appointments have been booked yet.
              </p>
            )}
          </section>
        </>
      ) : (
        <p className="rounded-lg border bg-white p-5 text-sm text-gray-600">
          Dashboard data could not be loaded. Please refresh to try again.
        </p>
      )}
    </main>
  );
};

export default Dashboard;
