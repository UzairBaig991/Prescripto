import { useContext, useEffect, useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { AppContext } from '../Context/AppContext';
import { buildGoogleCalendarUrl } from '../utils/calendar';
import { buildAppointmentWhatsAppUrl } from '../utils/whatsapp';

const getCountdownLabel = (slotDate, slotTime) => {
  if (!slotDate || !slotTime) return '';
  const target = new Date(`${slotDate}T${slotTime}:00`);
  if (Number.isNaN(target.getTime())) return '';
  const diffMs = target.getTime() - Date.now();
  if (diffMs <= 0) return 'Happening now';
  const totalMinutes = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;
  if (days > 0) return `In ${days}d ${hours}h`;
  if (hours > 0) return `In ${hours}h ${mins}m`;
  return `In ${Math.max(1, mins)}m`;
};

// Keep showing a visit for an hour after it starts (patients run late), then move on
// even if the clinic hasn't marked it completed yet.
const isStillRelevant = (visit) => {
  const start = new Date(`${visit.slotDate}T${visit.slotTime}:00`).getTime();
  return !Number.isNaN(start) && start > Date.now() - 60 * 60 * 1000;
};

const NextVisitBanner = () => {
  const { token, backendUrl, currencySymbol } = useContext(AppContext);
  const navigate = useNavigate();
  const [nextVisit, setNextVisit] = useState(null);
  const [, setTick] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setTick((t) => t + 1), 60000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!token) {
      setNextVisit(null);
      return;
    }

    let active = true;
    axios
      .get(`${backendUrl}/api/user/my-appointments`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      .then(({ data }) => {
        if (!active || !data.success) return;
        const upcoming = (data.appointments || [])
          .filter((a) => !a.cancelled && !a.isCompleted && isStillRelevant(a))
          .sort((a, b) => `${a.slotDate} ${a.slotTime}`.localeCompare(`${b.slotDate} ${b.slotTime}`));
        setNextVisit(upcoming[0] || null);
      })
      .catch(() => {
        if (active) setNextVisit(null);
      });

    return () => {
      active = false;
    };
  }, [backendUrl, token]);

  if (!nextVisit) return null;

  const formattedDate = nextVisit.slotDate
    ? new Date(`${nextVisit.slotDate}T12:00:00`).toLocaleDateString(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      })
    : nextVisit.slotDate;

  return (
    <section className="mt-6 flex flex-col gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">Your Next Upcoming Visit</p>
          {getCountdownLabel(nextVisit.slotDate, nextVisit.slotTime) && (
            <span className="rounded-full bg-white border border-indigo-200 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
              ⏱ {getCountdownLabel(nextVisit.slotDate, nextVisit.slotTime)}
            </span>
          )}
        </div>
        <p className="mt-0.5 font-medium text-gray-900">
          {nextVisit.docData?.name || 'Doctor'} ({nextVisit.docData?.speciality || 'Specialist'}) ·{' '}
          <span className="text-primary">
            {formattedDate} at {nextVisit.slotTime}
          </span>
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <a
          href={buildGoogleCalendarUrl(nextVisit)}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-full border border-indigo-200 bg-white px-3.5 py-1.5 font-medium text-gray-700 hover:bg-gray-50"
        >
          Add to Calendar
        </a>
        <a
          href={buildAppointmentWhatsAppUrl(nextVisit, currencySymbol)}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 font-medium text-emerald-700 hover:bg-emerald-100"
        >
          Share (WhatsApp)
        </a>
        <button
          type="button"
          onClick={() => navigate('/my-appointment')}
          className="rounded-full bg-primary px-4 py-1.5 font-medium text-white hover:bg-blue-700"
        >
          Manage Visit
        </button>
      </div>
    </section>
  );
};

export default NextVisitBanner;
