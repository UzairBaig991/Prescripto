import { useContext, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { DoctorContext } from '../../context/DoctorContext';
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

const DoctorAppointments = () => {
  const { backendUrl, dToken } = useContext(DoctorContext);
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState('');
  const [confirmCancelId, setConfirmCancelId] = useState('');

  // Prescription / Completion modal state
  const [selectedAppointment, setSelectedAppointment] = useState(null);
  const [diagnosis, setDiagnosis] = useState('');
  const [medicinesText, setMedicinesText] = useState('');
  const [notes, setNotes] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');

  // Follow-Up Care Handoff Chat modal state
  const [chatAppointment, setChatAppointment] = useState(null);
  const [chatText, setChatText] = useState('');
  const [sendingChat, setSendingChat] = useState(false);

  const handleSendFollowUp = async (event) => {
    event.preventDefault();
    if (!chatAppointment || !chatText.trim()) return;
    setSendingChat(true);
    try {
      const { data } = await axios.post(
        `${backendUrl}/api/doctor/appointments/${chatAppointment._id}/messages`,
        { text: chatText },
        { headers: { dtoken: dToken } }
      );
      if (data.success) {
        const updatedMsgs = data.followUpMessages || [];
        setAppointments((prev) =>
          prev.map((a) => (a._id === chatAppointment._id ? { ...a, followUpMessages: updatedMsgs } : a))
        );
        setChatAppointment((prev) => ({ ...prev, followUpMessages: updatedMsgs }));
        setChatText('');
      }
    } catch {
      toast.error('Unable to send message.');
    } finally {
      setSendingChat(false);
    }
  };

  useEffect(() => {
    let active = true;
    axios
      .get(`${backendUrl}/api/doctor/appointments`, { headers: { dtoken: dToken } })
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
  }, [backendUrl, dToken]);

  const openPrescriptionModal = (appointment) => {
    setSelectedAppointment(appointment);
    setDiagnosis(appointment.prescription?.diagnosis || '');
    setMedicinesText((appointment.prescription?.medicines || []).join('\n'));
    setNotes(appointment.prescription?.notes || '');
    setFollowUpDate(appointment.prescription?.followUpDate || '');
  };

  const handleCompleteWithPrescription = async (event) => {
    event.preventDefault();
    if (!selectedAppointment) return;

    setBusyId(selectedAppointment._id);
    try {
      const { data } = await axios.patch(
        `${backendUrl}/api/doctor/appointments/${selectedAppointment._id}/complete`,
        {
          diagnosis,
          medicines: medicinesText
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean),
          notes,
          followUpDate,
        },
        { headers: { dtoken: dToken } }
      );

      if (!data.success) {
        toast.error(data.message || 'Unable to complete appointment.');
        return;
      }

      setAppointments((current) =>
        current.map((item) =>
          item._id === selectedAppointment._id ? data.appointment : item
        )
      );
      toast.success('Appointment completed & prescription saved.');
      setSelectedAppointment(null);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to complete appointment.');
    } finally {
      setBusyId('');
    }
  };

  const handleCancel = async (appointmentId) => {
    setBusyId(appointmentId);
    try {
      const { data } = await axios.patch(
        `${backendUrl}/api/doctor/appointments/${appointmentId}/cancel`,
        {},
        { headers: { dtoken: dToken } }
      );
      if (!data.success) {
        toast.error(data.message || 'Unable to cancel appointment.');
        return;
      }
      setAppointments((current) =>
        current.map((item) =>
          item._id === appointmentId ? { ...item, cancelled: true } : item
        )
      );
      setConfirmCancelId('');
      toast.success('Appointment cancelled.');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to cancel appointment.');
    } finally {
      setBusyId('');
    }
  };

  const sendEmailReminder = async (appointmentId) => {
    setBusyId(appointmentId);
    try {
      const { data } = await axios.post(
        `${backendUrl}/api/doctor/appointments/${appointmentId}/remind-email`,
        {},
        { headers: { dtoken: dToken } }
      );
      if (data.success) {
        toast.success(data.message);
      } else {
        toast.error(data.message || 'Unable to send reminder.');
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to send reminder.');
    } finally {
      setBusyId('');
    }
  };

  const visibleAppointments = useMemo(() => {
    const query = search.trim().toLowerCase();
    return appointments.filter((appointment) => {
      const status = getStatus(appointment);
      const matchesStatus = statusFilter === 'All' || status === statusFilter;
      const matchesSearch =
        !query ||
        [appointment.userData?.name, appointment.userData?.email, appointment.reason].some((val) =>
          val?.toLowerCase().includes(query)
        );
      return matchesStatus && matchesSearch;
    });
  }, [appointments, search, statusFilter]);

  return (
    <main className="m-5 w-full max-w-6xl">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold text-gray-800">My Appointments</h1>
        <p className="mt-1 text-sm text-gray-500">
          Manage patient visits and issue digital prescriptions.
        </p>
      </header>

      <section className="rounded-xl border bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center sm:justify-between">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search patient or symptoms"
            className="w-full rounded-lg border px-3 py-2 text-sm sm:max-w-xs"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border px-3 py-2 text-sm"
          >
            {['All', 'Upcoming', 'Completed', 'Cancelled'].map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <p className="py-12 text-center text-sm text-gray-500">Loading appointments…</p>
        ) : visibleAppointments.length === 0 ? (
          <p className="py-12 text-center text-sm text-gray-500">No appointments found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Patient</th>
                  <th className="px-5 py-3 font-medium">Date & Time</th>
                  <th className="px-5 py-3 font-medium">Reason / Symptoms</th>
                  <th className="px-5 py-3 font-medium">Fee</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {visibleAppointments.map((appointment) => {
                  const status = getStatus(appointment);
                  const waInfo = getPatientReminderWhatsAppInfo(appointment);
                  const hasRx = Boolean(
                    appointment.prescription?.diagnosis ||
                      appointment.prescription?.medicines?.length ||
                      appointment.prescription?.notes
                  );

                  return (
                    <tr key={appointment._id} className="text-gray-700">
                      <td className="px-5 py-4">
                        <p className="font-medium text-gray-900">{appointment.userData?.name || 'Patient'}</p>
                        <p className="text-xs text-gray-500">{appointment.userData?.phone || appointment.userData?.email || '—'}</p>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {appointment.userData?.bloodGroup && (
                            <span className="rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">
                              {appointment.userData.bloodGroup}
                            </span>
                          )}
                          {appointment.userData?.allergies && (
                            <span
                              title={appointment.userData.allergies}
                              className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800"
                            >
                              Allergy Alert
                            </span>
                          )}
                        </div>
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
                              PRIORITY
                            </span>
                          )}
                          {appointment.preVisitIntake?.intakeCompleted && (
                            <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                              ✓ Intake Ready
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-4 max-w-xs">
                        <p className="text-xs text-gray-600 line-clamp-2">
                          {appointment.reason || 'General consultation'}
                        </p>
                      </td>
                      <td className="px-5 py-4">Rs. {appointment.amount}</td>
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
                              {appointment.consultationType === 'video' && appointment.meetingLink && (
                                <a
                                  href={appointment.meetingLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="rounded bg-purple-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-purple-700"
                                >
                                  Join Video
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => openPrescriptionModal(appointment)}
                                disabled={busyId === appointment._id}
                                className="rounded bg-primary px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
                              >
                                Complete & Prescribe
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
                                className="rounded border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                              >
                                {waInfo.hasValidPhone ? 'Remind (WA)' : 'Share (WA)'}
                              </a>
                              <button
                                type="button"
                                onClick={() => sendEmailReminder(appointment._id)}
                                disabled={busyId === appointment._id}
                                title="Send email and in-app reminder to patient"
                                className="rounded border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-primary hover:bg-indigo-100 disabled:opacity-50"
                              >
                                Email
                              </button>
                              {confirmCancelId === appointment._id ? (
                                <span className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleCancel(appointment._id)}
                                    disabled={busyId === appointment._id}
                                    className="rounded bg-red-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmCancelId('')}
                                    className="rounded border px-2 py-1.5 text-xs text-gray-600 hover:bg-gray-50"
                                  >
                                    Keep
                                  </button>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmCancelId(appointment._id)}
                                  disabled={busyId === appointment._id}
                                  className="rounded border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                                >
                                  Cancel
                                </button>
                              )}
                            </>
                          )}
                          {status === 'Completed' && (
                            <button
                              type="button"
                              onClick={() => openPrescriptionModal(appointment)}
                              className="rounded border border-indigo-200 px-3 py-1.5 text-xs font-medium text-primary hover:bg-indigo-50"
                            >
                              {hasRx ? 'Edit Prescription' : 'Add Prescription'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setChatAppointment(appointment)}
                            className="rounded border border-gray-200 px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                          >
                            Chat ({appointment.followUpMessages?.length || 0})
                          </button>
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

      {chatAppointment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h2 className="text-base font-semibold text-gray-900">Care Handoff &amp; Follow-Up Chat</h2>
                <p className="text-xs text-gray-500">Patient: {chatAppointment.userData?.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setChatAppointment(null)}
                className="rounded-full px-2 py-0.5 text-sm text-gray-500 hover:bg-gray-100"
              >
                ✕
              </button>
            </div>
            <div className="mt-3 max-h-60 overflow-y-auto space-y-2.5 text-xs">
              {!chatAppointment.followUpMessages?.length ? (
                <p className="py-6 text-center text-gray-400">No messages yet. Send a pre-visit or follow-up note.</p>
              ) : (
                chatAppointment.followUpMessages.map((msg, i) => (
                  <div
                    key={msg._id || i}
                    className={`rounded-xl px-3 py-2 ${
                      msg.senderRole === 'doctor' ? 'ml-6 bg-indigo-50 text-gray-900' : 'mr-6 bg-gray-100 text-gray-800'
                    }`}
                  >
                    <p className="font-semibold text-[11px]">{msg.senderName}</p>
                    <p className="mt-0.5">{msg.text}</p>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={handleSendFollowUp} className="mt-3 flex gap-2">
              <input
                type="text"
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="Write a follow-up message…"
                className="flex-1 rounded-lg border px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={sendingChat}
                className="rounded-lg bg-primary px-4 py-2 text-xs font-medium text-white disabled:opacity-60"
              >
                Send
              </button>
            </form>
          </div>
        </div>
      )}

      {selectedAppointment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-semibold text-gray-900">
              Digital Prescription & Visit Summary
            </h2>
            <p className="mt-1 text-xs text-gray-500">
              Patient: {selectedAppointment.userData?.name} · {formatDate(selectedAppointment.slotDate)} at{' '}
              {selectedAppointment.slotTime}
            </p>

            <form onSubmit={handleCompleteWithPrescription} className="mt-4 flex flex-col gap-3 text-sm">
              <div>
                <label className="block text-gray-700 font-medium">Diagnosis</label>
                <input
                  type="text"
                  value={diagnosis}
                  onChange={(e) => setDiagnosis(e.target.value)}
                  placeholder="e.g., Seasonal Viral Upper Respiratory Infection"
                  className="mt-1 w-full rounded-lg border px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-gray-700 font-medium">
                  Prescribed Medicines (one per line)
                </label>
                <textarea
                  rows={4}
                  value={medicinesText}
                  onChange={(e) => setMedicinesText(e.target.value)}
                  placeholder={'Paracetamol 500mg — 1 tab twice daily after meals (5 days)\nCetirizine 10mg — 1 tab at night (5 days)'}
                  className="mt-1 w-full rounded-lg border px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-gray-700 font-medium">Doctor Advice / Notes</label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Stay hydrated, rest well, and return if fever persists."
                  className="mt-1 w-full rounded-lg border px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-gray-700 font-medium">Recommended Follow-up Date (optional)</label>
                <input
                  type="date"
                  value={followUpDate}
                  onChange={(e) => setFollowUpDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border px-3 py-2"
                />
              </div>

              <div className="mt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedAppointment(null)}
                  className="rounded-lg border px-4 py-2 text-gray-600 hover:bg-gray-50"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={busyId === selectedAppointment._id}
                  className="rounded-lg bg-primary px-5 py-2 font-medium text-white hover:opacity-95 disabled:opacity-60"
                >
                  {busyId === selectedAppointment._id ? 'Saving…' : 'Save & Complete Visit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
};

export default DoctorAppointments;
