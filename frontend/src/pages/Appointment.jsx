import { useContext, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { AppContext } from '../Context/AppContext';
import getAssetUrl from '../utils/imageUrl';
import { buildWhatsAppUrl, formatAppointmentSummaryText, normalizeWhatsAppPhone } from '../utils/whatsapp';
import { buildGoogleCalendarUrl } from '../utils/calendar';
import RelatedDoctor from '../components/RelatedDoctor';
import { assets } from '../assets/assets_frontend/assets';

const formatDateKey = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const Appointment = () => {
  const { docId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { doctors, doctorsLoading, getDoctorsData, currencySymbol, backendUrl, token, userProfile, favorites, toggleFavorite } = useContext(AppContext);
  const isSaved = favorites.includes(String(docId));

  const [selectedDay, setSelectedDay] = useState(0);
  const [selectedTime, setSelectedTime] = useState('');
  const [consultationType, setConsultationType] = useState('in-person');
  const [reason, setReason] = useState(() => location.state?.prefilledReason || '');
  const [triageScore] = useState(() => Number(location.state?.triageScore) || 0);
  const [priorityLevel] = useState(() => location.state?.priorityLevel || 'routine');
  const [currentMedications, setCurrentMedications] = useState('');
  const [preferredPaymentMethod, setPreferredPaymentMethod] = useState('clinic_pay');
  const [insuranceProvider, setInsuranceProvider] = useState('');
  const [patientName, setPatientName] = useState('');
  const [patientEmail, setPatientEmail] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [autoOpenWhatsApp, setAutoOpenWhatsApp] = useState(true);
  const [confirmedBooking, setConfirmedBooking] = useState(null);
  const [bookedSlots, setBookedSlots] = useState({});
  const [lockedSlots, setLockedSlots] = useState({});
  const [slotHoldUntil, setSlotHoldUntil] = useState(null);
  const [doctorSchedule, setDoctorSchedule] = useState({
    workingDays: [0, 1, 2, 3, 4, 5, 6],
    startHour: 10,
    endHour: 17,
    slotDurationMinutes: 30,
  });
  const [slotsLoading, setSlotsLoading] = useState(true);
  const [booking, setBooking] = useState(false);

  // Reviews state
  const [reviews, setReviews] = useState([]);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const docInfo = doctors.find((doctor) => doctor._id === docId);

  useEffect(() => {
    if (userProfile?.name && !patientName) setPatientName(userProfile.name);
    if (userProfile?.email && !patientEmail) setPatientEmail(userProfile.email);
    if (userProfile?.phone && !whatsappNumber) {
      const normalized = normalizeWhatsAppPhone(userProfile.phone);
      if (normalized) setWhatsappNumber(userProfile.phone);
    }
  }, [userProfile?.name, userProfile?.email, userProfile?.phone]);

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
  const selectedDateKey = days[selectedDay] ? formatDateKey(days[selectedDay]) : '';

  useEffect(() => {
    if (!docInfo) return;

    let active = true;
    setSlotsLoading(true);
    Promise.all([
      axios.get(`${backendUrl}/api/doctor/get-slots/${docId}`),
      axios.get(`${backendUrl}/api/doctor/${docId}/reviews`),
    ])
      .then(([slotsRes, reviewsRes]) => {
        if (!active) return;
        if (slotsRes.data.success) {
          setBookedSlots(slotsRes.data.slots_booked || {});
          setLockedSlots(slotsRes.data.locked_slots || {});
          if (slotsRes.data.schedule) {
            setDoctorSchedule(slotsRes.data.schedule);
          }
        } else {
          toast.error(slotsRes.data.message || 'Unable to load appointment times.');
        }
        if (reviewsRes.data.success) {
          setReviews(reviewsRes.data.reviews || []);
        }
      })
      .catch((error) => {
        if (active) {
          toast.error(error.response?.data?.message || 'Unable to load doctor schedule.');
        }
      })
      .finally(() => {
        if (active) setSlotsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [backendUrl, docId, docInfo]);

  // Live schedule sync polling every 15s to prevent stale availability
  useEffect(() => {
    if (!docInfo) return;
    const syncSlots = () => {
      axios
        .get(`${backendUrl}/api/doctor/get-slots/${docId}`)
        .then(({ data }) => {
          if (data.success) {
            setBookedSlots(data.slots_booked || {});
            setLockedSlots(data.locked_slots || {});
          }
        })
        .catch(() => {});
    };
    const interval = setInterval(syncSlots, 15000);
    window.addEventListener('focus', syncSlots);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', syncSlots);
    };
  }, [backendUrl, docId, docInfo]);

  const handleSelectTime = async (time) => {
    setSelectedTime(time);
    setSlotHoldUntil(null);
    if (!token || !selectedDateKey) return;
    try {
      const { data } = await axios.post(
        `${backendUrl}/api/doctor/${docId}/hold-slot`,
        { slotDate: selectedDateKey, slotTime: time },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (data.success && data.expiresAt) {
        setSlotHoldUntil(data.expiresAt);
      }
    } catch (error) {
      if (error.response?.status === 409) {
        toast.info(error.response?.data?.message || 'That slot is being held by another patient.');
        setSelectedTime('');
      }
    }
  };

  const selectedDayIsWorking = useMemo(() => {
    const dayObj = days[selectedDay];
    if (!dayObj) return false;
    return (doctorSchedule.workingDays || [0, 1, 2, 3, 4, 5, 6]).includes(dayObj.getDay());
  }, [days, doctorSchedule.workingDays, selectedDay]);

  const availableTimes = useMemo(() => {
    if (!selectedDateKey || !selectedDayIsWorking) return [];
    const now = new Date();
    const booked = bookedSlots[selectedDateKey] || [];
    const lockedByOthers = (lockedSlots[selectedDateKey] || [])
      .filter((lock) => lock.userId !== String(userProfile?._id || ''))
      .map((lock) => lock.slotTime);
    const startMin = (doctorSchedule.startHour ?? 10) * 60;
    const endMin = (doctorSchedule.endHour ?? 17) * 60;
    const step = doctorSchedule.slotDurationMinutes || 30;

    const generated = [];
    for (let m = startMin; m < endMin; m += step) {
      const hour = Math.floor(m / 60);
      const minute = m % 60;
      const time = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
      const slotDateTime = new Date(days[selectedDay]);
      slotDateTime.setHours(hour, minute, 0, 0);
      if (!booked.includes(time) && !lockedByOthers.includes(time) && slotDateTime > now) {
        generated.push(time);
      }
    }
    return generated;
  }, [bookedSlots, days, doctorSchedule, lockedSlots, selectedDateKey, selectedDay, selectedDayIsWorking, userProfile?._id]);

  const handleBooking = async () => {
    if (!token) {
      toast.info('Please sign in to book an appointment.');
      navigate('/login', { state: { from: location } });
      return;
    }
    if (!selectedTime || !docInfo || booking) return;

    setBooking(true);
    try {
      const { data } = await axios.post(
        `${backendUrl}/api/user/book-appointment`,
        {
          docId,
          slotDate: selectedDateKey,
          slotTime: selectedTime,
          reason,
          patientName,
          patientEmail,
          whatsappNumber,
          consultationType,
          triageScore,
          priorityLevel,
          preVisitIntake: {
            currentMedications,
            preferredPaymentMethod,
            insuranceProvider,
          },
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (!data.success) {
        toast.error(data.message || 'Unable to book this appointment.');
        return;
      }

      toast.success(
        data.emailSent
          ? `Appointment booked! Confirmation email sent to ${data.emailRecipient}.`
          : 'Appointment booked successfully.'
      );
      setBookedSlots((prev) => ({
        ...prev,
        [selectedDateKey]: [...(prev[selectedDateKey] || []), selectedTime],
      }));
      const apptObj = data.appointment || {
        bookingRef: data.bookingRef || '',
        docData: docInfo,
        userData: { name: patientName, email: patientEmail, phone: whatsappNumber },
        slotDate: selectedDateKey,
        slotTime: selectedTime,
        consultationType,
        amount: docInfo.fees,
        reason,
      };
      const normalizedWa = normalizeWhatsAppPhone(whatsappNumber);
      const waUrl =
        data.whatsappLink ||
        buildWhatsAppUrl(formatAppointmentSummaryText(apptObj, currencySymbol), normalizedWa);
      setConfirmedBooking({
        appointment: apptObj,
        bookingRef: data.bookingRef || apptObj.bookingRef || '',
        emailSent: Boolean(data.emailSent),
        emailRecipient: data.emailRecipient || patientEmail || userProfile?.email || '',
        whatsappUrl: waUrl,
        whatsappPhone: normalizedWa,
        autoSent: Boolean(data.whatsappAutoSent),
      });

      // If user entered a valid WhatsApp number and auto-open is checked (and server didn't already send via Cloud API),
      // launch WhatsApp directly to their number with the full formatted confirmation letter!
      if (autoOpenWhatsApp && normalizedWa && !data.whatsappAutoSent && waUrl) {
        window.open(waUrl, '_blank', 'noopener,noreferrer');
      }

      setSelectedTime('');
      setReason('');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to book this appointment.');
    } finally {
      setBooking(false);
    }
  };

  const handleReviewSubmit = async (event) => {
    event.preventDefault();
    if (!token) {
      toast.info('Please sign in to leave a review.');
      navigate('/login', { state: { from: location } });
      return;
    }
    setSubmittingReview(true);
    try {
      const { data } = await axios.post(
        `${backendUrl}/api/user/reviews`,
        { docId, rating: reviewRating, comment: reviewComment },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!data.success) {
        toast.error(data.message || 'Unable to save review.');
        return;
      }
      toast.success('Thank you for your review!');
      setReviewComment('');
      const refreshed = await axios.get(`${backendUrl}/api/doctor/${docId}/reviews`);
      if (refreshed.data.success) setReviews(refreshed.data.reviews || []);
      getDoctorsData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to save review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  if (doctorsLoading) {
    return <p className="py-16 text-center text-gray-500">Loading doctor details…</p>;
  }

  if (!docInfo) {
    return (
      <div className="py-16 text-center">
        <p className="text-xl font-medium text-gray-800">Doctor not found</p>
        <button type="button" className="mt-4 text-primary underline" onClick={() => navigate('/doctors')}>
          Browse doctors
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto py-8">
      <section className="flex flex-col sm:flex-row gap-6 items-start">
        <img
          src={getAssetUrl(docInfo.image, backendUrl) || assets.profile_pic}
          alt={docInfo.name}
          className="w-full sm:w-64 rounded-xl bg-indigo-50 object-cover"
          onError={(event) => {
            event.currentTarget.src = assets.profile_pic;
          }}
        />
        <div className="flex-1 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-semibold text-gray-900">{docInfo.name}</h1>
              <img src={assets.verified_icon} className="w-5 h-5" alt="Verified doctor" />
            </div>
            <div className="flex items-center gap-2">
              {docInfo.reviewCount > 0 && (
                <span className="rounded-full bg-amber-50 px-3 py-1 text-sm font-medium text-amber-700">
                  ★ {docInfo.rating} ({docInfo.reviewCount} {docInfo.reviewCount === 1 ? 'review' : 'reviews'})
                </span>
              )}
              <button
                type="button"
                onClick={() => toggleFavorite(docInfo._id)}
                className={`rounded-full border px-3.5 py-1 text-xs font-medium transition ${
                  isSaved
                    ? 'border-red-200 bg-red-50 text-red-600'
                    : 'border-gray-300 text-gray-600 hover:border-red-300 hover:text-red-500'
                }`}
              >
                {isSaved ? '♥ Saved' : '♡ Save Doctor'}
              </button>
            </div>
          </div>
          <p className="mt-1 text-gray-600">
            {docInfo.degree} · {docInfo.speciality}
          </p>
          <p className="mt-2 inline-block rounded-full bg-gray-100 px-3 py-1 text-sm text-gray-700">
            {docInfo.experience} experience
          </p>
          <h2 className="mt-5 font-medium text-gray-800">About</h2>
          <p className="mt-1 text-sm leading-6 text-gray-600">
            {docInfo.about || 'More information will be available soon.'}
          </p>
          <p className="mt-5 text-gray-600">
            Consultation fee:{' '}
            <span className="font-semibold text-gray-900">
              {currencySymbol} {docInfo.fees}
            </span>
          </p>
        </div>
      </section>

      <section className="mt-10 rounded-xl border bg-white p-6 shadow-sm">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-medium text-gray-800">Choose an appointment time</h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Live Sync
              </span>
            </div>
            {(priorityLevel === 'urgent' || priorityLevel === 'priority') && (
              <p className="mt-1 text-xs font-medium text-amber-700">
                ⚡ Smart Triage ({triageScore}/100): Earliest available slot is highlighted for priority care.
              </p>
            )}
          </div>
          <div className="inline-flex rounded-full bg-gray-100 p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => setConsultationType('in-person')}
              className={`rounded-full px-3.5 py-1.5 transition ${
                consultationType === 'in-person' ? 'bg-white text-primary shadow-sm' : 'text-gray-600'
              }`}
            >
              In-Clinic Visit
            </button>
            <button
              type="button"
              onClick={() => setConsultationType('video')}
              className={`rounded-full px-3.5 py-1.5 transition ${
                consultationType === 'video' ? 'bg-purple-600 text-white shadow-sm' : 'text-gray-600'
              }`}
            >
              Video Consultation
            </button>
          </div>
        </div>
        <div className="flex gap-3 overflow-x-auto pb-3">
          {days.map((day, index) => {
            const isWorking = (doctorSchedule.workingDays || [0, 1, 2, 3, 4, 5, 6]).includes(day.getDay());
            return (
              <button
                key={formatDateKey(day)}
                type="button"
                onClick={() => {
                  setSelectedDay(index);
                  setSelectedTime('');
                }}
                aria-pressed={selectedDay === index}
                className={`flex h-20 min-w-16 flex-col items-center justify-center rounded-full text-sm transition ${
                  selectedDay === index
                    ? 'bg-primary text-white'
                    : isWorking
                      ? 'bg-gray-100 text-gray-800 hover:bg-gray-200'
                      : 'bg-gray-50 text-gray-400 border border-dashed border-gray-200'
                }`}
              >
                <span>{day.toLocaleDateString(undefined, { weekday: 'short' })}</span>
                <span className="text-lg font-semibold">{day.getDate()}</span>
                {!isWorking && <span className="text-[9px] uppercase">Off</span>}
              </button>
            );
          })}
        </div>

        {slotsLoading ? (
          <p className="py-6 text-sm text-gray-500">Loading available times…</p>
        ) : !docInfo.available ? (
          <p className="py-6 text-sm text-amber-700">This doctor is not currently accepting appointments.</p>
        ) : availableTimes.length ? (
          <div className="mt-4 flex flex-wrap gap-3">
            {availableTimes.map((time, idx) => {
              const isPrioritySlot = idx === 0 && (priorityLevel === 'urgent' || priorityLevel === 'priority');
              return (
                <button
                  type="button"
                  key={time}
                  onClick={() => handleSelectTime(time)}
                  aria-pressed={selectedTime === time}
                  className={`rounded-full border px-4 py-2 text-sm transition ${
                    selectedTime === time
                      ? 'border-primary bg-primary text-white'
                      : isPrioritySlot
                        ? 'border-amber-400 bg-amber-50 text-amber-900 font-medium hover:border-primary'
                        : 'border-gray-300 text-gray-700 hover:border-primary'
                  }`}
                >
                  {time}
                  {isPrioritySlot && <span className="ml-1.5 text-[10px] uppercase">★ Priority</span>}
                </button>
              );
            })}
          </div>
        ) : (
          <p className="py-6 text-sm text-gray-500">
            No appointment times are available on this day. Please choose another date.
          </p>
        )}

        <div className="mt-6 max-w-2xl space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="booking-name" className="block text-sm font-medium text-gray-700">
                Patient Name
              </label>
              <input
                id="booking-name"
                type="text"
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                placeholder="Full name"
                className="mt-1.5 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="booking-email" className="block text-sm font-medium text-gray-700">
                Email Address (for Confirmation Form)
              </label>
              <input
                id="booking-email"
                type="email"
                value={patientEmail}
                onChange={(e) => setPatientEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1.5 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="booking-whatsapp" className="block text-sm font-medium text-gray-700">
              Phone / WhatsApp Number (for Confirmation)
            </label>
            <input
              id="booking-whatsapp"
              type="tel"
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              placeholder="e.g. 0300-1234567 or +923001234567"
              className="mt-1.5 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:outline-none"
            />
            <p className="mt-1 text-xs text-gray-500">
              Your full appointment confirmation letter is automatically emailed and sent to this WhatsApp number.
            </p>
            <label className="mt-2 inline-flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                checked={autoOpenWhatsApp}
                onChange={(e) => setAutoOpenWhatsApp(e.target.checked)}
                className="h-3.5 w-3.5 accent-emerald-600"
              />
              Automatically open WhatsApp with my confirmation letter when I confirm
            </label>
          </div>

          <div>
            <label htmlFor="visit-reason" className="block text-sm font-medium text-gray-700">
              Reason for visit / Symptoms (optional)
            </label>
            <textarea
              id="visit-reason"
              rows={2}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Briefly share symptoms or questions for the doctor…"
              className="mt-1.5 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:outline-none"
            />
          </div>
          {/* Pre-Visit Intake & Payment Method (cuts front-desk delays) */}
          <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-4 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-600">
              Pre-Visit Intake &amp; Express Check-In (Optional)
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="intake-meds" className="block text-xs font-medium text-gray-700">
                  Current Medications / Allergies
                </label>
                <input
                  id="intake-meds"
                  type="text"
                  value={currentMedications}
                  onChange={(e) => setCurrentMedications(e.target.value)}
                  placeholder="e.g., Metformin 500mg, Penicillin allergy"
                  className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label htmlFor="intake-pay" className="block text-xs font-medium text-gray-700">
                  Fee Payment Preference
                </label>
                <select
                  id="intake-pay"
                  value={preferredPaymentMethod}
                  onChange={(e) => setPreferredPaymentMethod(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs"
                >
                  <option value="clinic_pay">Pay at Clinic Reception</option>
                  <option value="upfront_express">Pre-Authorize Upfront (Express Check-In)</option>
                  <option value="insurance">Health Insurance Coverage</option>
                </select>
              </div>
            </div>
            {preferredPaymentMethod === 'insurance' && (
              <div>
                <label htmlFor="intake-ins" className="block text-xs font-medium text-gray-700">
                  Insurance Provider / Policy Note
                </label>
                <input
                  id="intake-ins"
                  type="text"
                  value={insuranceProvider}
                  onChange={(e) => setInsuranceProvider(e.target.value)}
                  placeholder="e.g., State Life / Jubilee Health — Policy #..."
                  className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs"
                />
              </div>
            )}
          </div>
        </div>

        {selectedTime && (
          <div className="mt-6 max-w-2xl rounded-xl border border-indigo-100 bg-indigo-50/60 p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                Booking Summary &amp; Dual-Phase Timing
              </p>
              {slotHoldUntil && (
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800">
                  🔒 Slot locked for you (3 min hold)
                </span>
              )}
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 text-gray-700">
              <span>Doctor: <strong className="text-gray-900">{docInfo.name}</strong></span>
              <span>
                Fee: <strong className="text-gray-900">{currencySymbol} {docInfo.fees}</strong>{' '}
                ({preferredPaymentMethod === 'upfront_express' ? 'Express Pre-Auth' : preferredPaymentMethod === 'insurance' ? 'Insurance' : 'At clinic'})
              </span>
              <span>
                Date:{' '}
                <strong className="text-gray-900">
                  {days[selectedDay]?.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
                </strong>
              </span>
              <span>Time: <strong className="text-gray-900">{selectedTime}</strong></span>
              <span>
                Mode:{' '}
                <strong className={consultationType === 'video' ? 'text-purple-700' : 'text-gray-900'}>
                  {consultationType === 'video' ? 'Video Consultation' : 'In-Clinic Visit'}
                </strong>
              </span>
              <span>
                Visit Split:{' '}
                <strong className="text-gray-900">
                  {Math.min(10, Math.floor((doctorSchedule.slotDurationMinutes || 30) / 3))}m Intake →{' '}
                  {Math.max(10, (doctorSchedule.slotDurationMinutes || 30) - Math.min(10, Math.floor((doctorSchedule.slotDurationMinutes || 30) / 3)))}m Doctor
                </strong>
              </span>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={handleBooking}
          disabled={!selectedTime || booking || slotsLoading || !docInfo.available}
          className="mt-6 rounded-full bg-primary px-8 py-3 font-medium text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-300"
        >
          {booking ? 'Booking…' : 'Confirm appointment'}
        </button>
      </section>

      {/* Patient Reviews */}
      <section className="mt-10 rounded-xl border bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-4">
          <div>
            <h2 className="text-xl font-medium text-gray-800">Patient Reviews</h2>
            <p className="text-sm text-gray-500">
              {reviews.length
                ? `Average rating ${docInfo.rating || 0} / 5 from ${reviews.length} patient ${reviews.length === 1 ? 'review' : 'reviews'}`
                : 'Be the first patient to review this doctor.'}
            </p>
          </div>
        </div>

        <form onSubmit={handleReviewSubmit} className="mt-5 rounded-lg bg-gray-50 p-4">
          <p className="text-sm font-medium text-gray-800">Leave a review</p>
          <div className="mt-2 flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setReviewRating(star)}
                className={`text-2xl leading-none transition ${
                  star <= reviewRating ? 'text-amber-400' : 'text-gray-300'
                }`}
                aria-label={`Rate ${star} out of 5`}
              >
                ★
              </button>
            ))}
            <span className="ml-2 text-xs text-gray-500">{reviewRating} / 5</span>
          </div>
          <textarea
            rows={2}
            maxLength={600}
            value={reviewComment}
            onChange={(e) => setReviewComment(e.target.value)}
            placeholder="Share your experience with this doctor…"
            className="mt-3 w-full rounded-lg border bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none"
          />
          <button
            type="submit"
            disabled={submittingReview}
            className="mt-3 rounded-full bg-primary px-5 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {submittingReview ? 'Submitting…' : 'Submit review'}
          </button>
        </form>

        {reviews.length > 0 && (
          <div className="mt-6 divide-y">
            {reviews.map((review) => (
              <article key={review._id} className="py-4">
                <div className="flex items-center justify-between">
                  <p className="font-medium text-gray-900 text-sm">{review.userName}</p>
                  <span className="text-xs text-amber-500 font-medium">
                    {'★'.repeat(review.rating)}
                    <span className="text-gray-300">{'★'.repeat(5 - review.rating)}</span>
                  </span>
                </div>
                {review.comment && <p className="mt-1.5 text-sm text-gray-600">{review.comment}</p>}
                <p className="mt-1 text-xs text-gray-400">
                  {new Date(review.createdAt).toLocaleDateString()}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>

      <RelatedDoctor docId={docId} speciality={docInfo.speciality} />

      {/* Official Printable Appointment Confirmation Letter Modal */}
      {confirmedBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <div className="w-full max-w-xl rounded-2xl bg-white shadow-2xl my-auto overflow-hidden border border-gray-200">
            {/* Official Clinic Letterhead */}
            <div className="bg-gradient-to-r from-[#4b5bff] to-primary px-6 py-4 text-white flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-widest text-indigo-100">
                  Prescripto Healthcare · Official Confirmation Letter
                </p>
                <h2 className="mt-0.5 text-lg font-semibold">Appointment Confirmation Slip</h2>
                <p className="text-xs text-indigo-100">
                  Issued: {new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
                </p>
              </div>
              <div className="text-right">
                <span className="inline-block rounded-md bg-emerald-400/20 border border-emerald-200/50 px-2.5 py-0.5 text-[11px] font-bold tracking-wider uppercase text-white">
                  ✓ CONFIRMED
                </span>
                {confirmedBooking.bookingRef && (
                  <p className="mt-1 text-xs font-mono font-semibold text-white">
                    {confirmedBooking.bookingRef}
                  </p>
                )}
              </div>
            </div>

            <div className="p-6">
              {/* Live Delivery Status Pills */}
              <div className="flex flex-wrap gap-2 text-xs">
                {confirmedBooking.emailSent ? (
                  <span className="rounded-full bg-green-50 border border-green-200 px-3 py-1 font-medium text-green-700">
                    ✓ Confirmation Letter Emailed to {confirmedBooking.emailRecipient}
                  </span>
                ) : (
                  <span className="rounded-full bg-gray-100 px-3 py-1 text-gray-600">
                    Email: {confirmedBooking.emailRecipient || 'Not provided'}
                  </span>
                )}
                {confirmedBooking.autoSent ? (
                  <span className="rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 font-medium text-emerald-700">
                    ✓ Delivered via WhatsApp API
                  </span>
                ) : confirmedBooking.whatsappPhone ? (
                  <span className="rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 font-medium text-emerald-700">
                    ✓ WhatsApp Ready (+{confirmedBooking.whatsappPhone})
                  </span>
                ) : null}
              </div>

              {/* Complete Paper-Style Confirmation Letter Body */}
              <div className="mt-4 overflow-hidden rounded-xl border border-gray-200 text-xs sm:text-sm">
                <div className="bg-gray-100/80 px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-gray-600 border-b">
                  Patient &amp; Consultation Record
                </div>
                <dl className="divide-y divide-gray-200">
                  <div className="grid grid-cols-3 bg-gray-50/60 px-4 py-2.5">
                    <dt className="font-medium text-gray-500">Patient Name</dt>
                    <dd className="col-span-2 font-medium text-gray-900">
                      {confirmedBooking.appointment.userData?.name || 'Patient'}
                    </dd>
                  </div>
                  <div className="grid grid-cols-3 px-4 py-2.5">
                    <dt className="font-medium text-gray-500">Email</dt>
                    <dd className="col-span-2 text-gray-800 break-all">
                      {confirmedBooking.appointment.userData?.email || '—'}
                    </dd>
                  </div>
                  <div className="grid grid-cols-3 bg-gray-50/60 px-4 py-2.5">
                    <dt className="font-medium text-gray-500">Phone / WhatsApp</dt>
                    <dd className="col-span-2 text-gray-800">
                      {confirmedBooking.appointment.userData?.phone || 'Not provided'}
                    </dd>
                  </div>
                  <div className="grid grid-cols-3 px-4 py-2.5">
                    <dt className="font-medium text-gray-500">Doctor</dt>
                    <dd className="col-span-2 font-medium text-gray-900">
                      {confirmedBooking.appointment.docData?.name}
                      {confirmedBooking.appointment.docData?.degree
                        ? ` (${confirmedBooking.appointment.docData.degree})`
                        : ''}{' '}
                      — {confirmedBooking.appointment.docData?.speciality}
                    </dd>
                  </div>
                  <div className="grid grid-cols-3 bg-gray-50/60 px-4 py-2.5">
                    <dt className="font-medium text-gray-500">Date &amp; Time</dt>
                    <dd className="col-span-2 font-semibold text-primary">
                      {confirmedBooking.appointment.slotDate} at {confirmedBooking.appointment.slotTime}
                    </dd>
                  </div>
                  <div className="grid grid-cols-3 px-4 py-2.5">
                    <dt className="font-medium text-gray-500">Consultation Mode</dt>
                    <dd className="col-span-2 text-gray-800">
                      {confirmedBooking.appointment.consultationType === 'video'
                        ? 'Video Consultation (Online)'
                        : 'In-Clinic Visit'}
                    </dd>
                  </div>
                  {(confirmedBooking.appointment.docData?.address?.line1 ||
                    confirmedBooking.appointment.docData?.address?.line2) && (
                    <div className="grid grid-cols-3 bg-gray-50/60 px-4 py-2.5">
                      <dt className="font-medium text-gray-500">Clinic Address</dt>
                      <dd className="col-span-2 text-gray-800">
                        {[
                          confirmedBooking.appointment.docData?.address?.line1,
                          confirmedBooking.appointment.docData?.address?.line2,
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </dd>
                    </div>
                  )}
                  <div className="grid grid-cols-3 px-4 py-2.5">
                    <dt className="font-medium text-gray-500">Consultation Fee</dt>
                    <dd className="col-span-2 font-semibold text-gray-900">
                      {currencySymbol} {confirmedBooking.appointment.amount} (Pay at clinic)
                    </dd>
                  </div>
                  <div className="grid grid-cols-3 bg-gray-50/60 px-4 py-2.5">
                    <dt className="font-medium text-gray-500">Reason / Notes</dt>
                    <dd className="col-span-2 text-gray-800">
                      {confirmedBooking.appointment.reason || 'General consultation'}
                    </dd>
                  </div>
                </dl>
                <div className="border-t bg-gray-50 px-4 py-2 text-[11px] text-gray-500 flex justify-between">
                  <span>Electronically verified by Prescripto Healthcare</span>
                  <span>Please arrive 10 mins early</span>
                </div>
              </div>

              <div className="mt-5 flex flex-col gap-2">
                {confirmedBooking.appointment.consultationType === 'video' &&
                  confirmedBooking.appointment.meetingLink && (
                    <a
                      href={confirmedBooking.appointment.meetingLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full rounded-full bg-purple-600 py-2.5 text-center text-sm font-medium text-white hover:bg-purple-700 transition"
                    >
                      Open Video Consultation Room
                    </a>
                  )}
                <a
                  href={confirmedBooking.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full rounded-full bg-[#25D366] py-2.5 text-center text-sm font-medium text-white hover:bg-[#1ebe5d] transition"
                >
                  {confirmedBooking.whatsappPhone
                    ? `Send Confirmation Letter to WhatsApp (+${confirmedBooking.whatsappPhone})`
                    : 'Send Confirmation Letter via WhatsApp'}
                </a>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="rounded-full border border-gray-300 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
                  >
                    Print / Save Letter (PDF)
                  </button>
                  <a
                    href={buildGoogleCalendarUrl(confirmedBooking.appointment)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-full border border-gray-300 py-2 text-center text-xs font-medium text-gray-700 hover:bg-gray-50"
                  >
                    Add to Calendar
                  </a>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmedBooking(null);
                    navigate('/my-appointment');
                  }}
                  className="w-full rounded-full bg-primary py-2.5 text-sm font-medium text-white hover:bg-blue-700 transition"
                >
                  Go to My Appointments
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Appointment;
