import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { AppContext } from '../Context/AppContext';
import getAssetUrl from '../utils/imageUrl';
import {
  buildAppointmentWhatsAppUrl,
  buildPrescriptionWhatsAppUrl,
  formatAppointmentSummaryText,
  formatPrescriptionSummaryText,
} from '../utils/whatsapp';
import { buildGoogleCalendarUrl, downloadAppointmentIcs } from '../utils/calendar';
import WhatsAppConfirmationReceipt from '../components/WhatsAppConfirmationReceipt';
import { assets } from '../assets/assets_frontend/assets';

const formatAppointmentDate = (date) => {
  if (!date) return 'Date not available';
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
};

const formatDateKey = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getStatus = (appointment) => {
  if (appointment.cancelled) return 'Cancelled';
  if (appointment.isCompleted) return 'Completed';
  return 'Upcoming';
};

const MyAppointments = () => {
  const { backendUrl, token, currencySymbol, getDoctorsData } = useContext(AppContext);
  const navigate = useNavigate();

  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('Upcoming');
  const [receiptTarget, setReceiptTarget] = useState(null);
  const [cancellingId, setCancellingId] = useState('');
  const [cancelTarget, setCancelTarget] = useState(null);

  // Reschedule modal state
  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [rescheduleDayIdx, setRescheduleDayIdx] = useState(0);
  const [rescheduleTime, setRescheduleTime] = useState('');
  const [bookedSlots, setBookedSlots] = useState({});
  const [rescheduling, setRescheduling] = useState(false);

  // Prescription modal state
  const [prescriptionTarget, setPrescriptionTarget] = useState(null);

  // Review modal state
  const [reviewTarget, setReviewTarget] = useState(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [savingReview, setSavingReview] = useState(false);

  // Care Handoff: mode switch & follow-up chat state
  const [switchingModeId, setSwitchingModeId] = useState('');
  const [chatTarget, setChatTarget] = useState(null);
  const [chatMessage, setChatMessage] = useState('');
  const [sendingChat, setSendingChat] = useState(false);

  const handleSwitchMode = async (appointmentId) => {
    setSwitchingModeId(appointmentId);
    try {
      const { data } = await axios.patch(
        `${backendUrl}/api/user/appointments/${appointmentId}/switch-mode`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (data.success && data.appointment) {
        setAppointments((prev) => prev.map((a) => (a._id === appointmentId ? data.appointment : a)));
        toast.success(data.message);
      } else {
        toast.error(data.message || 'Unable to switch mode.');
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to switch mode.');
    } finally {
      setSwitchingModeId('');
    }
  };

  const handleSendChat = async (event) => {
    event.preventDefault();
    if (!chatTarget || !chatMessage.trim()) return;
    setSendingChat(true);
    try {
      const { data } = await axios.post(
        `${backendUrl}/api/user/appointments/${chatTarget._id}/messages`,
        { text: chatMessage },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (data.success) {
        const updatedMsgs = data.followUpMessages || [];
        setAppointments((prev) =>
          prev.map((a) => (a._id === chatTarget._id ? { ...a, followUpMessages: updatedMsgs } : a))
        );
        setChatTarget((prev) => ({ ...prev, followUpMessages: updatedMsgs }));
        setChatMessage('');
      }
    } catch {
      toast.error('Unable to send message.');
    } finally {
      setSendingChat(false);
    }
  };

  const days = useMemo(
    () =>
      Array.from({ length: 7 }, (_, index) => {
        const date = new Date();
        date.setHours(0, 0, 0, 0);
        date.setDate(date.getDate() + index);
        return date;
      }),
    []
  );

  const loadAppointments = useCallback(async () => {
    if (!token) {
      navigate('/login');
      return;
    }

    setLoading(true);
    try {
      const { data } = await axios.get(`${backendUrl}/api/user/my-appointments`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (data.success) {
        setAppointments(data.appointments);
      } else {
        toast.error(data.message || 'Unable to load appointments.');
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to load appointments.');
    } finally {
      setLoading(false);
    }
  }, [backendUrl, navigate, token]);

  useEffect(() => {
    loadAppointments();
  }, [loadAppointments]);

  const counts = useMemo(() => {
    const summary = { All: appointments.length, Upcoming: 0, Completed: 0, Cancelled: 0, Prescriptions: 0 };
    for (const appt of appointments) {
      summary[getStatus(appt)] += 1;
      if (
        appt.prescription?.diagnosis ||
        appt.prescription?.medicines?.length ||
        appt.prescription?.notes
      ) {
        summary.Prescriptions += 1;
      }
    }
    return summary;
  }, [appointments]);

  const visibleAppointments = useMemo(() => {
    if (activeTab === 'All') return appointments;
    if (activeTab === 'Prescriptions') {
      return appointments.filter(
        (appt) =>
          appt.prescription?.diagnosis ||
          appt.prescription?.medicines?.length ||
          appt.prescription?.notes
      );
    }
    return appointments.filter((appt) => getStatus(appt) === activeTab);
  }, [activeTab, appointments]);

  const cancelAppointment = async (appointmentId) => {
    setCancellingId(appointmentId);
    try {
      const { data } = await axios.post(
        `${backendUrl}/api/user/cancel-appointment`,
        { appointmentId },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!data.success) {
        toast.error(data.message || 'Unable to cancel this appointment.');
        return;
      }
      toast.success('Appointment cancelled.');
      setAppointments((current) =>
        current.map((appointment) =>
          appointment._id === appointmentId ? { ...appointment, cancelled: true } : appointment
        )
      );
      setCancelTarget(null);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to cancel this appointment.');
    } finally {
      setCancellingId('');
    }
  };

  const openRescheduleModal = async (appointment) => {
    setRescheduleTarget(appointment);
    setRescheduleDayIdx(0);
    setRescheduleTime('');
    try {
      const { data } = await axios.get(`${backendUrl}/api/doctor/get-slots/${appointment.docId}`);
      if (data.success) {
        setBookedSlots(data.slots_booked || {});
      }
    } catch {
      setBookedSlots({});
    }
  };

  const rescheduleDateKey = days[rescheduleDayIdx] ? formatDateKey(days[rescheduleDayIdx]) : '';
  const availableRescheduleTimes = useMemo(() => {
    if (!rescheduleDateKey) return [];
    const now = new Date();
    const booked = bookedSlots[rescheduleDateKey] || [];
    return Array.from({ length: 14 }, (_, index) => {
      const hour = 10 + Math.floor(index / 2);
      const minute = index % 2 === 0 ? '00' : '30';
      return `${String(hour).padStart(2, '0')}:${minute}`;
    }).filter((time) => {
      const [hour, minute] = time.split(':').map(Number);
      const slotDateTime = new Date(days[rescheduleDayIdx]);
      slotDateTime.setHours(hour, minute, 0, 0);
      return !booked.includes(time) && slotDateTime > now;
    });
  }, [bookedSlots, days, rescheduleDateKey, rescheduleDayIdx]);

  const confirmReschedule = async () => {
    if (!rescheduleTarget || !rescheduleTime) return;
    setRescheduling(true);
    try {
      const { data } = await axios.post(
        `${backendUrl}/api/user/reschedule-appointment`,
        {
          appointmentId: rescheduleTarget._id,
          slotDate: rescheduleDateKey,
          slotTime: rescheduleTime,
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!data.success) {
        toast.error(data.message || 'Unable to reschedule.');
        return;
      }
      toast.success('Appointment rescheduled.');
      setAppointments((current) =>
        current.map((item) => (item._id === rescheduleTarget._id ? data.appointment : item))
      );
      setRescheduleTarget(null);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to reschedule.');
    } finally {
      setRescheduling(false);
    }
  };

  const handleReviewSubmit = async (event) => {
    event.preventDefault();
    if (!reviewTarget) return;
    setSavingReview(true);
    try {
      const { data } = await axios.post(
        `${backendUrl}/api/user/reviews`,
        { docId: reviewTarget.docId, rating: reviewRating, comment: reviewComment },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!data.success) {
        toast.error(data.message || 'Unable to submit review.');
        return;
      }
      toast.success('Review submitted!');
      setReviewTarget(null);
      setReviewComment('');
      getDoctorsData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to submit review.');
    } finally {
      setSavingReview(false);
    }
  };

  const copyToClipboard = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copied to clipboard.`);
    } catch {
      toast.error('Unable to copy to clipboard.');
    }
  };

  const addMedicineToTracker = async (medicineLine) => {
    try {
      const { data } = await axios.post(
        `${backendUrl}/api/user/medications`,
        { name: medicineLine, frequency: 'Once daily' },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (data.success) {
        toast.success('Added to your Daily Medication Tracker!');
      } else {
        toast.error(data.message || 'Unable to add medication.');
      }
    } catch {
      toast.error('Unable to add medication.');
    }
  };

  return (
    <section className="min-h-[55vh] py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3 border-b pb-3">
        <div>
          <h1 className="text-2xl font-semibold text-gray-800">My appointments</h1>
          <p className="mt-1 text-sm text-gray-500">
            Manage upcoming visits, reschedule slots, and view digital prescriptions.
          </p>
        </div>
        <button type="button" onClick={loadAppointments} className="text-sm font-medium text-primary hover:underline">
          Refresh
        </button>
      </div>

      {/* Status Filter Tabs */}
      <div className="mb-6 flex flex-wrap gap-2">
        {['Upcoming', 'Completed', 'Prescriptions', 'Cancelled', 'All'].map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
              activeTab === tab
                ? 'bg-primary text-white'
                : 'border border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
            }`}
          >
            {tab} ({counts[tab]})
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-4 py-4">
          {[1, 2, 3].map((item) => (
            <div key={item} className="flex flex-col sm:flex-row gap-4 rounded-xl border bg-white p-5 animate-pulse">
              <div className="h-28 w-28 rounded-lg bg-gray-200" />
              <div className="flex-1 space-y-2.5">
                <div className="h-5 w-48 rounded bg-gray-200" />
                <div className="h-4 w-32 rounded bg-gray-100" />
                <div className="h-4 w-64 rounded bg-gray-100" />
              </div>
            </div>
          ))}
        </div>
      ) : visibleAppointments.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-300 px-6 py-14 text-center">
          <h2 className="text-lg font-medium text-gray-800">
            No {activeTab === 'All' ? '' : activeTab.toLowerCase()} appointments
          </h2>
          <p className="mt-2 text-sm text-gray-500">Browse our doctors and book a time that works for you.</p>
          <button
            type="button"
            onClick={() => navigate('/doctors')}
            className="mt-5 rounded-full bg-primary px-6 py-2.5 text-sm font-medium text-white hover:bg-blue-700"
          >
            Browse doctors
          </button>
        </div>
      ) : (
        <div className="divide-y divide-gray-200">
          {visibleAppointments.map((appointment) => {
            const doctor = appointment.docData || {};
            const doctorImage = getAssetUrl(doctor.image, backendUrl) || assets.profile_pic;
            const status = getStatus(appointment);
            const hasPrescription = Boolean(
              appointment.prescription?.diagnosis ||
                appointment.prescription?.medicines?.length ||
                appointment.prescription?.notes
            );

            const copyToClipboard = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copied to clipboard.`);
    } catch {
      toast.error('Unable to copy to clipboard.');
    }
  };

  const addMedicineToTracker = async (medicineLine) => {
    try {
      const { data } = await axios.post(
        `${backendUrl}/api/user/medications`,
        { name: medicineLine, frequency: 'Once daily' },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (data.success) {
        toast.success('Added to your Daily Medication Tracker!');
      } else {
        toast.error(data.message || 'Unable to add medication.');
      }
    } catch {
      toast.error('Unable to add medication.');
    }
  };

  return (
              <article key={appointment._id} className="flex flex-col gap-5 py-6 sm:flex-row sm:items-center">
                <img
                  src={doctorImage}
                  alt={doctor.name || 'Doctor'}
                  className="h-32 w-32 rounded-lg bg-indigo-50 object-cover"
                  onError={(event) => {
                    event.currentTarget.src = assets.profile_pic;
                  }}
                />
                <div className="flex-1 text-sm text-gray-600">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-semibold text-gray-900">{doctor.name || 'Doctor'}</h2>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        status === 'Cancelled'
                          ? 'bg-red-50 text-red-700'
                          : status === 'Completed'
                            ? 'bg-green-50 text-green-700'
                            : 'bg-blue-50 text-blue-700'
                      }`}
                    >
                      {status}
                    </span>
                    {appointment.consultationType === 'video' && (
                      <span className="rounded-full bg-purple-50 px-2.5 py-0.5 text-xs font-medium text-purple-700">
                        Video Call
                      </span>
                    )}
                    {appointment.priorityLevel === 'urgent' && (
                      <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700">
                        Urgent Priority
                      </span>
                    )}
                    {appointment.coverageStatus === 'reassigned' && (
                      <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-primary">
                        Covering Doctor Assigned
                      </span>
                    )}
                    {appointment.preVisitIntake?.intakeCompleted && (
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                        ✓ Express Intake
                      </span>
                    )}
                  </div>
                  <p>{doctor.speciality || 'Medical professional'}</p>
                  <p className="mt-2 font-medium text-gray-800">
                    {formatAppointmentDate(appointment.slotDate)} at {appointment.slotTime}
                  </p>
                  {appointment.visitTiming?.doctorStartTime && (
                    <p className="text-xs text-gray-500">
                      Dual-Phase Timing: Intake {appointment.visitTiming.intakeStartTime} ({appointment.visitTiming.intakeMinutes}m) → Doctor {appointment.visitTiming.doctorStartTime} ({appointment.visitTiming.doctorMinutes}m)
                    </p>
                  )}
                  {appointment.reason && (
                    <p className="mt-1 text-xs text-gray-500">Reason: {appointment.reason}</p>
                  )}
                  <p className="mt-2">
                    Fee:{' '}
                    <span className="font-medium text-gray-800">
                      {currencySymbol} {appointment.amount}
                    </span>{' '}
                    · <span className={appointment.payment ? 'text-green-700' : 'text-gray-500'}>
                      {appointment.payment ? 'Paid' : 'Pay at clinic'}
                    </span>
                  </p>
                </div>

                <div className="flex flex-col gap-2 sm:min-w-52">
                  {status === 'Upcoming' && (
                    <>
                      {appointment.consultationType === 'video' && appointment.meetingLink && (
                        <a
                          href={appointment.meetingLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-lg bg-purple-600 px-4 py-2 text-center text-xs font-medium text-white transition hover:bg-purple-700"
                        >
                          Join Video Call
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => openRescheduleModal(appointment)}
                        className="rounded-lg border border-primary px-4 py-2 text-xs font-medium text-primary transition hover:bg-indigo-50"
                      >
                        Reschedule
                      </button>
                      <button
                        type="button"
                        disabled={switchingModeId === appointment._id}
                        onClick={() => handleSwitchMode(appointment._id)}
                        className="rounded-lg border border-purple-200 bg-purple-50 px-3 py-1.5 text-xs font-medium text-purple-700 transition hover:bg-purple-100 disabled:opacity-50"
                      >
                        {switchingModeId === appointment._id
                          ? 'Switching…'
                          : appointment.consultationType === 'video'
                            ? 'Switch to In-Clinic'
                            : 'Switch to Video Call'}
                      </button>
                      <div className="grid grid-cols-2 gap-1.5">
                        <a
                          href={buildGoogleCalendarUrl(appointment)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-lg border border-gray-200 px-2.5 py-1.5 text-center text-xs text-gray-700 hover:bg-gray-50"
                        >
                          Google Cal
                        </a>
                        <button
                          type="button"
                          onClick={() => downloadAppointmentIcs(appointment)}
                          className="rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs text-gray-700 hover:bg-gray-50"
                        >
                          Save .ics
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setReceiptTarget(appointment)}
                        className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100"
                      >
                        Paper Receipt / WA Letter
                      </button>
                      <div className="grid grid-cols-2 gap-1.5">
                        <a
                          href={buildAppointmentWhatsAppUrl(appointment, currencySymbol)}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Opens WhatsApp so you can share appointment details with yourself or family"
                          className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-center text-xs font-medium text-emerald-700 transition hover:bg-emerald-100"
                        >
                          WhatsApp
                        </a>
                        <button
                          type="button"
                          onClick={() =>
                            copyToClipboard(
                              formatAppointmentSummaryText(appointment, currencySymbol),
                              'Appointment details'
                            )
                          }
                          className="rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs text-gray-700 hover:bg-gray-50"
                        >
                          Copy Details
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setCancelTarget(appointment)}
                        disabled={cancellingId === appointment._id}
                        className="rounded-lg border border-gray-300 px-4 py-2 text-xs text-gray-600 transition hover:border-red-400 hover:bg-red-50 hover:text-red-700 disabled:opacity-60"
                      >
                        {cancellingId === appointment._id ? 'Cancelling…' : 'Cancel appointment'}
                      </button>
                    </>
                  )}

                  {status === 'Completed' && (
                    <>
                      {hasPrescription && (
                        <button
                          type="button"
                          onClick={() => setPrescriptionTarget(appointment)}
                          className="rounded bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                        >
                          View Prescription
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setReviewTarget(appointment);
                          setReviewRating(5);
                          setReviewComment('');
                        }}
                        className="rounded border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-medium text-amber-800 hover:bg-amber-100"
                      >
                        Rate Doctor
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setChatTarget(appointment)}
                    className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                  >
                    Follow-Up Chat ({appointment.followUpMessages?.length || 0})
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Reschedule Modal */}
      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-semibold text-gray-900">Reschedule Appointment</h2>
            <p className="mt-1 text-xs text-gray-500">
              {rescheduleTarget.docData?.name} · Current: {formatAppointmentDate(rescheduleTarget.slotDate)} at{' '}
              {rescheduleTarget.slotTime}
            </p>

            <div className="mt-4 flex gap-2 overflow-x-auto pb-2">
              {days.map((day, idx) => (
                <button
                  key={formatDateKey(day)}
                  type="button"
                  onClick={() => {
                    setRescheduleDayIdx(idx);
                    setRescheduleTime('');
                  }}
                  className={`flex h-16 min-w-14 flex-col items-center justify-center rounded-xl text-xs transition ${
                    rescheduleDayIdx === idx ? 'bg-primary text-white' : 'bg-gray-100 text-gray-800'
                  }`}
                >
                  <span>{day.toLocaleDateString(undefined, { weekday: 'short' })}</span>
                  <span className="text-base font-semibold">{day.getDate()}</span>
                </button>
              ))}
            </div>

            <div className="mt-4 flex flex-wrap gap-2 max-h-40 overflow-y-auto">
              {availableRescheduleTimes.length ? (
                availableRescheduleTimes.map((time) => (
                  <button
                    key={time}
                    type="button"
                    onClick={() => setRescheduleTime(time)}
                    className={`rounded-full border px-3 py-1.5 text-xs ${
                      rescheduleTime === time
                        ? 'border-primary bg-primary text-white'
                        : 'border-gray-300 text-gray-700 hover:border-primary'
                    }`}
                  >
                    {time}
                  </button>
                ))
              ) : (
                <p className="text-xs text-gray-500">No slots available on this date.</p>
              )}
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="rounded-lg border px-4 py-2 text-sm text-gray-600"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!rescheduleTime || rescheduling}
                onClick={confirmReschedule}
                className="rounded-lg bg-primary px-5 py-2 text-sm font-medium text-white disabled:opacity-50"
              >
                {rescheduling ? 'Saving…' : 'Confirm new time'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Digital Prescription Modal */}
      {prescriptionTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between border-b pb-3">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Digital Prescription</h2>
                <p className="text-xs text-gray-500">
                  Dr. {prescriptionTarget.docData?.name} · {prescriptionTarget.docData?.speciality}
                </p>
              </div>
              <span className="text-xs text-gray-500">
                {formatAppointmentDate(prescriptionTarget.slotDate)}
              </span>
            </div>

            <div className="mt-4 space-y-4 text-sm text-gray-700">
              {prescriptionTarget.prescription?.diagnosis && (
                <div>
                  <p className="text-xs font-semibold uppercase text-gray-500">Diagnosis</p>
                  <p className="mt-1 font-medium text-gray-900">{prescriptionTarget.prescription.diagnosis}</p>
                </div>
              )}

              {prescriptionTarget.prescription?.medicines?.length > 0 && (
                <div>
                  <p className="text-xs font-semibold uppercase text-gray-500">Prescribed Medicines</p>
                  <ul className="mt-1.5 space-y-1.5">
                    {prescriptionTarget.prescription.medicines.map((med, idx) => (
                      <li key={idx} className="flex items-center justify-between gap-2 rounded-lg bg-gray-50 px-3 py-1.5">
                        <span>{med}</span>
                        <button
                          type="button"
                          onClick={() => addMedicineToTracker(med)}
                          className="shrink-0 rounded-full border border-indigo-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-primary hover:bg-indigo-50"
                        >
                          + Track
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {prescriptionTarget.prescription?.notes && (
                <div>
                  <p className="text-xs font-semibold uppercase text-gray-500">Doctor Advice</p>
                  <p className="mt-1 whitespace-pre-line">{prescriptionTarget.prescription.notes}</p>
                </div>
              )}

              {prescriptionTarget.prescription?.followUpDate && (
                <div>
                  <p className="text-xs font-semibold uppercase text-gray-500">Recommended Follow-up</p>
                  <p className="mt-1 font-medium text-primary">
                    {formatAppointmentDate(prescriptionTarget.prescription.followUpDate)}
                  </p>
                </div>
              )}
            </div>

            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <a
                href={buildPrescriptionWhatsAppUrl(prescriptionTarget)}
                target="_blank"
                rel="noopener noreferrer"
                title="Share prescription summary via WhatsApp"
                className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-700 hover:bg-emerald-100"
              >
                Share on WhatsApp
              </a>
              <button
                type="button"
                onClick={() =>
                  copyToClipboard(
                    formatPrescriptionSummaryText(prescriptionTarget),
                    'Prescription'
                  )
                }
                className="rounded-lg border px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
              >
                Copy
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="rounded-lg border px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
              >
                Print
              </button>
              <button
                type="button"
                onClick={() => setPrescriptionTarget(null)}
                className="rounded-lg bg-primary px-5 py-2 text-sm font-medium text-white"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rate Doctor Modal */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleReviewSubmit} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-semibold text-gray-900">Rate {reviewTarget.docData?.name}</h2>
            <p className="mt-1 text-xs text-gray-500">How was your consultation?</p>
            <div className="mt-4 flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setReviewRating(star)}
                  className={`text-3xl leading-none ${star <= reviewRating ? 'text-amber-400' : 'text-gray-300'}`}
                >
                  ★
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              maxLength={600}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="Write a brief review (optional)…"
              className="mt-4 w-full rounded-lg border px-3 py-2 text-sm"
            />
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="rounded-lg border px-4 py-2 text-sm text-gray-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingReview}
                className="rounded-lg bg-primary px-5 py-2 text-sm font-medium text-white disabled:opacity-60"
              >
                {savingReview ? 'Submitting…' : 'Submit Review'}
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Care Handoff & Follow-Up Chat Modal */}
      {chatTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h2 className="text-base font-semibold text-gray-900">Care Handoff &amp; Follow-Up Chat</h2>
                <p className="text-xs text-gray-500">
                  {chatTarget.docData?.name} · {chatTarget.slotDate}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setChatTarget(null)}
                className="rounded-full px-2 py-0.5 text-sm text-gray-500 hover:bg-gray-100"
              >
                ✕
              </button>
            </div>
            <div className="mt-3 max-h-60 overflow-y-auto space-y-2.5 text-xs">
              {!chatTarget.followUpMessages?.length ? (
                <p className="py-6 text-center text-gray-400">
                  No messages yet. Ask a quick pre-visit or follow-up question.
                </p>
              ) : (
                chatTarget.followUpMessages.map((msg, i) => (
                  <div
                    key={msg._id || i}
                    className={`rounded-xl px-3 py-2 ${
                      msg.senderRole === 'patient'
                        ? 'ml-6 bg-indigo-50 text-gray-900'
                        : 'mr-6 bg-gray-100 text-gray-800'
                    }`}
                  >
                    <p className="font-semibold text-[11px]">{msg.senderName}</p>
                    <p className="mt-0.5">{msg.text}</p>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={handleSendChat} className="mt-3 flex gap-2">
              <input
                type="text"
                value={chatMessage}
                onChange={(e) => setChatMessage(e.target.value)}
                placeholder="Write a message to your doctor…"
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

      {/* White-Paper Confirmation Letter & Receipt Modal */}
      {receiptTarget && (
        <WhatsAppConfirmationReceipt
          appointment={receiptTarget}
          bookingRef={receiptTarget.bookingRef}
          currencySymbol={currencySymbol}
          emailRecipient={receiptTarget.userData?.email || ''}
          primaryActionLabel="Close Receipt"
          onPrimaryAction={() => setReceiptTarget(null)}
          onClose={() => setReceiptTarget(null)}
        />
      )}

      {/* Calm Cancel Confirmation Modal */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-semibold text-gray-900">Cancel appointment?</h2>
            <p className="mt-2 text-sm text-gray-600">
              Your slot with <span className="font-medium text-gray-900">{cancelTarget.docData?.name}</span> on{' '}
              {formatAppointmentDate(cancelTarget.slotDate)} at {cancelTarget.slotTime} will be released.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="rounded-lg border px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
              >
                Keep Visit
              </button>
              <button
                type="button"
                disabled={cancellingId === cancelTarget._id}
                onClick={() => cancelAppointment(cancelTarget._id)}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60"
              >
                {cancellingId === cancelTarget._id ? 'Cancelling…' : 'Yes, Cancel'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export default MyAppointments;
