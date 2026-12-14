import { useContext, useEffect, useState } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { useLocation, useNavigate } from 'react-router-dom';
import { AppContext } from '../Context/AppContext';

const PERIODS = [
  { value: 'any', label: 'Any time' },
  { value: 'morning', label: 'Morning' },
  { value: 'afternoon', label: 'Afternoon' },
];

/**
 * Shown when a doctor's working day is fully booked. Patients join a waitlist
 * and get an in-app alert the moment any matching slot is cancelled or moved.
 */
const WaitlistCard = ({ docId, doctorName, slotDateKey, dateLabel }) => {
  const { backendUrl, token } = useContext(AppContext);
  const navigate = useNavigate();
  const location = useLocation();
  const [period, setPeriod] = useState('any');
  const [demand, setDemand] = useState(0);
  const [joining, setJoining] = useState(false);
  const [joined, setJoined] = useState(false);

  useEffect(() => {
    setJoined(false);
    if (!slotDateKey) return undefined;
    let active = true;
    axios
      .get(`${backendUrl}/api/doctor/${docId}/waitlist-count`, { params: { slotDate: slotDateKey } })
      .then(({ data }) => {
        if (active && data.success) setDemand(Number(data.count) || 0);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [backendUrl, docId, slotDateKey]);

  const joinWaitlist = async () => {
    if (!token) {
      toast.info('Please sign in to join the waitlist.');
      navigate('/login', { state: { from: location } });
      return;
    }
    setJoining(true);
    try {
      const { data } = await axios.post(
        `${backendUrl}/api/user/waitlist`,
        { docId, slotDate: slotDateKey, preferredPeriod: period },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (data.success) {
        setJoined(true);
        toast.success(data.message);
      } else {
        toast.error(data.message || 'Unable to join the waitlist.');
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to join the waitlist.');
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="mt-4 max-w-2xl rounded-2xl border border-indigo-100 bg-indigo-50 p-5" role="region" aria-label="Smart waitlist">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-indigo-900">
            {doctorName} is fully booked on {dateLabel}
          </p>
          <p className="mt-1 text-xs text-gray-600">
            Join the Smart Waitlist and we&apos;ll alert you instantly if a patient cancels or reschedules.
          </p>
        </div>
        {demand > 0 && (
          <span className="rounded-full bg-white px-3 py-1 text-[11px] font-medium text-gray-600">
            {demand} {demand === 1 ? 'patient' : 'patients'} waiting
          </span>
        )}
      </div>

      {joined ? (
        <p className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-700">
          ✓ You&apos;re on the waitlist. Watch the 🔔 notification bell. You can manage waitlists from My Appointments.
        </p>
      ) : (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-gray-600">Notify me for:</span>
          {PERIODS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={period === option.value}
              onClick={() => setPeriod(option.value)}
              className={`rounded-full border px-3 py-1 text-xs transition ${
                period === option.value
                  ? 'border-primary bg-primary text-white'
                  : 'border-gray-300 bg-white text-gray-700 hover:border-primary'
              }`}
            >
              {option.label}
            </button>
          ))}
          <button
            type="button"
            onClick={joinWaitlist}
            disabled={joining}
            className="ml-auto rounded-full bg-primary px-5 py-2 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-60"
          >
            {joining ? 'Joining…' : 'Join waitlist'}
          </button>
        </div>
      )}
    </div>
  );
};

export default WaitlistCard;
