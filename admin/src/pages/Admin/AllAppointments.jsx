import { useContext, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { AdminContext } from '../../context/AdminContext';
import { getPatientReminderWhatsAppInfo } from '../../utils/whatsapp';

const formatDate = (date) => {
  if (!date) return '—';
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

const getStatus = (appointment) => {
  if (appointment.cancelled) return 'Cancelled';
  if (appointment.isCompleted) return 'Completed';
  return 'Upcoming';
};

const AllAppointments = () => {
  const { backendUrl, aToken } = useContext(AdminContext);
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('All');
  const [modeFilter, setModeFilter] = useState('All');
  const [sortByPriority, setSortByPriority] = useState(false);
  const [search, setSearch] = useState('');
  const [updatingId, setUpdatingId] = useState('');
  const [confirmCancelId, setConfirmCancelId] = useState('');
  const [receiptTarget, setReceiptTarget] = useState(null);

  useEffect(() => {
    let active = true;
    axios
      .get(`${backendUrl}/api/admin/appointments`, { headers: { atoken: aToken } })
      .then(({ data }) => {
        if (!active) return;
        if (data.success) {
          setAppointments(data.appointments);
        } else {
          toast.error(data.message || 'Unable to load appointments.');
        }
      })
      .catch((error) => {
        if (active) toast.error(error.response?.data?.message || 'Unable to load appointments.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [aToken, backendUrl]);

  const runAction = async (appointmentId, endpoint, updater) => {
    setUpdatingId(appointmentId);
    try {
      const { data } = await axios.patch(
        `${backendUrl}/api/admin/appointments/${appointmentId}/${endpoint}`,
        {},
        { headers: { atoken: aToken } }
      );
      if (!data.success) {
        toast.error(data.message || 'Unable to update appointment.');
        return;
      }
      setAppointments((current) =>
        current.map((appointment) =>
          appointment._id === appointmentId ? updater(appointment) : appointment
        )
      );
      toast.success(data.message);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to update appointment.');
    } finally {
      setUpdatingId('');
    }
  };

  const sendEmailReminder = async (appointmentId) => {
    setUpdatingId(appointmentId);
    try {
      const { data } = await axios.post(
        `${backendUrl}/api/admin/appointments/${appointmentId}/remind-email`,
        {},
        { headers: { atoken: aToken } }
      );
      if (data.success) {
        toast.success(data.message);
      } else {
        toast.error(data.message || 'Unable to send reminder.');
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to send reminder.');
    } finally {
      setUpdatingId('');
    }
  };

  const visibleAppointments = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = appointments.filter((appointment) => {
      const status = getStatus(appointment);
      const matchesStatus = statusFilter === 'All' || status === statusFilter;
      const isVideo = appointment.consultationType === 'video';
      const matchesMode =
        modeFilter === 'All' ||
        (modeFilter === 'Video' && isVideo) ||
        (modeFilter === 'In-Clinic' && !isVideo);
      const matchesSearch =
        !query ||
        [
          appointment.bookingRef,
          appointment.userData?.name,
          appointment.userData?.email,
          appointment.userData?.phone,
          appointment.docData?.name,
          appointment.docData?.speciality,
        ].some((value) => value?.toLowerCase().includes(query));
      return matchesStatus && matchesMode && matchesSearch;
    });
    if (sortByPriority) {
      const rank = { urgent: 3, priority: 2, routine: 1 };
      return [...filtered].sort(
        (a, b) =>
          (rank[b.priorityLevel] || 1) - (rank[a.priorityLevel] || 1) ||
          (b.triageScore || 0) - (a.triageScore || 0)
      );
    }
    return filtered;
  }, [appointments, modeFilter, search, sortByPriority, statusFilter]);

  const exportCsv = () => {
    if (!visibleAppointments.length) {
      toast.info('No appointments to export.');
      return;
    }
    const escapeCell = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const headers = ['Patient', 'Patient Email', 'Doctor', 'Speciality', 'Date', 'Time', 'Fee (Rs.)', 'Payment', 'Status'];
    const rows = visibleAppointments.map((a) => [
      a.userData?.name || 'Patient',
      a.userData?.email || '',
      a.docData?.name || 'Doctor',
      a.docData?.speciality || '',
      a.slotDate || '',
      a.slotTime || '',
      a.amount ?? 0,
      a.payment ? 'Paid' : 'At clinic',
      getStatus(a),
    ]);
    const csv = [headers, ...rows].map((row) => row.map(escapeCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `prescripto-appointments-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="m-5 w-full max-w-6xl">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-gray-800">Appointments</h1>
          <p className="mt-1 text-sm text-gray-500">Review patient bookings, record clinic payments, and update visit status.</p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
        >
          Export CSV
        </button>
      </header>

      <section className="rounded-xl border bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center sm:justify-between">
          <label className="sr-only" htmlFor="appointment-search">Search appointments</label>
          <input
            id="appointment-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search patient, doctor, phone, or Ref…"
            className="w-full rounded-lg border px-3 py-2 text-sm sm:max-w-xs"
          />
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs font-medium text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                checked={sortByPriority}
                onChange={(e) => setSortByPriority(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              Urgent / Priority First
            </label>
            <label className="flex items-center gap-2 text-sm text-gray-600">
              Mode
              <select
                value={modeFilter}
                onChange={(event) => setModeFilter(event.target.value)}
                className="rounded-lg border px-3 py-2"
              >
                {['All', 'In-Clinic', 'Video'].map((mode) => (
                  <option key={mode} value={mode}>
                    {mode}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm text-gray-600">
              Status
              <select
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                className="rounded-lg border px-3 py-2"
              >
                {['All', 'Upcoming', 'Completed', 'Cancelled'].map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {loading ? (
          <p className="py-12 text-center text-sm text-gray-500">Loading appointments…</p>
        ) : visibleAppointments.length === 0 ? (
          <p className="py-12 text-center text-sm text-gray-500">
            {appointments.length ? 'No appointments match these filters.' : 'No appointments have been booked yet.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Patient</th>
                  <th className="px-5 py-3 font-medium">Doctor</th>
                  <th className="px-5 py-3 font-medium">Appointment</th>
                  <th className="px-5 py-3 font-medium">Fee</th>
                  <th className="px-5 py-3 font-medium">Payment</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {visibleAppointments.map((appointment) => {
                  const status = getStatus(appointment);
                  const isBusy = updatingId === appointment._id;
                  const waInfo = getPatientReminderWhatsAppInfo(appointment);
                  return (
                    <tr key={appointment._id} className="text-gray-700">
                      <td className="px-5 py-4">
                        <p className="font-medium text-gray-900">{appointment.userData?.name || 'Patient'}</p>
                        <p className="text-xs text-gray-500">{appointment.userData?.email || '—'}</p>
                      </td>
                      <td className="px-5 py-4">
                        <p className="font-medium text-gray-900">{appointment.docData?.name || 'Doctor'}</p>
                        <p className="text-xs text-gray-500">{appointment.docData?.speciality || '—'}</p>
                      </td>
                      <td className="px-5 py-4">
                        {formatDate(appointment.slotDate)}
                        <br />
                        <span className="text-xs text-gray-500">{appointment.slotTime}</span>
                        {appointment.visitTiming?.doctorStartTime && (
                          <span className="block text-[10px] text-gray-400">
                            Intake {appointment.visitTiming.intakeStartTime} → Dr {appointment.visitTiming.doctorStartTime}
                          </span>
                        )}
                        <div className="mt-1 flex flex-wrap gap-1">
                          {appointment.consultationType === 'video' && (
                            <span className="rounded bg-purple-50 px-1.5 py-0.5 text-[10px] font-semibold text-purple-700">
                              Video Call
                            </span>
                          )}
                          {appointment.priorityLevel === 'urgent' && (
                            <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
                              URGENT ({appointment.triageScore})
                            </span>
                          )}
                          {appointment.priorityLevel === 'priority' && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                              PRIORITY ({appointment.triageScore})
                            </span>
                          )}
                          {appointment.coverageStatus === 'flagged_for_coverage' && (
                            <span className="rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-semibold text-orange-800">
                              Needs Coverage
                            </span>
                          )}
                          {appointment.coverageStatus === 'reassigned' && (
                            <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                              Reassigned
                            </span>
                          )}
                          {appointment.preVisitIntake?.intakeCompleted && (
                            <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                              ✓ Intake Ready
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-4">Rs. {appointment.amount}</td>
                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            appointment.payment
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {appointment.payment ? 'Paid' : 'At clinic'}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                            status === 'Cancelled'
                              ? 'bg-red-50 text-red-700'
                              : status === 'Completed'
                                ? 'bg-green-50 text-green-700'
                                : 'bg-blue-50 text-blue-700'
                          }`}
                        >
                          {status}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex flex-wrap gap-2">
                          {status === 'Upcoming' && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(appointment._id, 'complete', (a) => ({ ...a, isCompleted: true }))
                                }
                                disabled={isBusy}
                                className="whitespace-nowrap rounded bg-primary px-2.5 py-1 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
                              >
                                Complete
                              </button>
                              <a
                                href={waInfo.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={
                                  waInfo.hasValidPhone
                                    ? `Send WhatsApp reminder to +${waInfo.phone}`
                                    : 'No valid phone on file — opens WhatsApp to choose contact'
                                }
                                className="whitespace-nowrap rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                              >
                                {waInfo.hasValidPhone ? 'Remind (WA)' : 'Share (WA)'}
                              </a>
                              <button
                                type="button"
                                onClick={() => sendEmailReminder(appointment._id)}
                                disabled={isBusy}
                                title="Send email and in-app reminder to patient"
                                className="whitespace-nowrap rounded border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-primary hover:bg-indigo-100 disabled:opacity-50"
                              >
                                Email
                              </button>
                              {confirmCancelId === appointment._id ? (
                                <span className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setConfirmCancelId('');
                                      runAction(appointment._id, 'cancel', (a) => ({ ...a, cancelled: true }));
                                    }}
                                    disabled={isBusy}
                                    className="whitespace-nowrap rounded bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmCancelId('')}
                                    className="whitespace-nowrap rounded border px-2 py-1 text-xs text-gray-600 hover:bg-gray-50"
                                  >
                                    Keep
                                  </button>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmCancelId(appointment._id)}
                                  disabled={isBusy}
                                  className="whitespace-nowrap rounded border border-red-200 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                                >
                                  Cancel
                                </button>
                              )}
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => setReceiptTarget(appointment)}
                            className="whitespace-nowrap rounded border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
                          >
                            Receipt
                          </button>
                          {!appointment.cancelled && !appointment.payment && (
                            <button
                              type="button"
                              onClick={() =>
                                runAction(appointment._id, 'pay', (a) => ({ ...a, payment: true }))
                              }
                              disabled={isBusy}
                              className="whitespace-nowrap rounded border border-emerald-200 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
                            >
                              Mark Paid
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Front-Desk White-Paper Confirmation Receipt Modal */}
      {receiptTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="paper-receipt-sheet w-full max-w-lg rounded-xl overflow-hidden shadow-2xl border border-slate-300" style={{ backgroundColor: '#ffffff', color: '#0f172a' }}>
            <div className="h-2 bg-slate-900" />
            <div className="h-1 bg-emerald-600" />
            <div className="p-6">
              <div className="flex items-start justify-between border-b border-slate-200 pb-3">
                <div>
                  <h2 className="text-lg font-extrabold tracking-tight" style={{ color: '#0f172a' }}>
                    PRESCRIPTO HEALTHCARE
                  </h2>
                  <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: '#64748b' }}>
                    Front-Desk Official Appointment Receipt
                  </p>
                </div>
                <span
                  className="rounded border-2 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider"
                  style={{ borderColor: '#059669', color: '#047857', backgroundColor: '#ecfdf5' }}
                >
                  {getStatus(receiptTarget)}
                </span>
              </div>

              <dl className="mt-4 divide-y divide-slate-200 rounded-lg border border-slate-200 text-xs">
                <div className="grid grid-cols-3 px-3.5 py-2" style={{ backgroundColor: '#f8fafc' }}>
                  <dt className="font-semibold" style={{ color: '#64748b' }}>Booking Ref</dt>
                  <dd className="col-span-2 font-mono font-bold" style={{ color: '#0f172a' }}>
                    {receiptTarget.bookingRef || String(receiptTarget._id).slice(-8).toUpperCase()}
                    {receiptTarget.verificationCode && (
                      <span className="ml-2 font-normal" style={{ color: '#64748b' }}>
                        · Verify code {receiptTarget.verificationCode.slice(0, 4)}-{receiptTarget.verificationCode.slice(4)}
                      </span>
                    )}
                  </dd>
                </div>
                <div className="grid grid-cols-3 px-3.5 py-2">
                  <dt className="font-semibold" style={{ color: '#64748b' }}>Patient</dt>
                  <dd className="col-span-2 font-semibold" style={{ color: '#0f172a' }}>
                    {receiptTarget.userData?.name} ({receiptTarget.userData?.phone || 'No phone'})
                  </dd>
                </div>
                <div className="grid grid-cols-3 px-3.5 py-2" style={{ backgroundColor: '#f8fafc' }}>
                  <dt className="font-semibold" style={{ color: '#64748b' }}>Doctor</dt>
                  <dd className="col-span-2 font-semibold" style={{ color: '#0f172a' }}>
                    {receiptTarget.docData?.name} — {receiptTarget.docData?.speciality}
                  </dd>
                </div>
                <div className="grid grid-cols-3 px-3.5 py-2">
                  <dt className="font-semibold" style={{ color: '#64748b' }}>Schedule</dt>
                  <dd className="col-span-2 font-bold" style={{ color: '#4338ca' }}>
                    {formatDate(receiptTarget.slotDate)} at {receiptTarget.slotTime}
                  </dd>
                </div>
                <div className="grid grid-cols-3 px-3.5 py-2" style={{ backgroundColor: '#f8fafc' }}>
                  <dt className="font-semibold" style={{ color: '#64748b' }}>Fee &amp; Payment</dt>
                  <dd className="col-span-2 font-bold" style={{ color: '#0f172a' }}>
                    Rs. {receiptTarget.amount ?? 0} ({receiptTarget.payment ? 'PAID' : 'Pay at clinic'})
                  </dd>
                </div>
              </dl>

              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="rounded-full border border-slate-300 px-4 py-1.5 text-xs font-semibold"
                  style={{ color: '#0f172a', backgroundColor: '#ffffff' }}
                >
                  Print Slip
                </button>
                <button
                  type="button"
                  onClick={() => setReceiptTarget(null)}
                  className="rounded-full bg-primary px-5 py-1.5 text-xs font-semibold text-white"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};

export default AllAppointments;
