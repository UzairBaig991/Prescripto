import { useCallback, useContext, useEffect, useState } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { Link } from 'react-router-dom';
import { AppContext } from '../Context/AppContext';

const PERIOD_LABELS = { any: 'Any time', morning: 'Mornings', afternoon: 'Afternoons' };

const formatDay = (slotDate) => {
  const [y, m, d] = String(slotDate).split('-').map(Number);
  const date = new Date(y, (m || 1) - 1, d || 1);
  return date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
};

/** Lists the patient's open waitlists; hidden entirely when there are none. */
const MyWaitlistPanel = () => {
  const { backendUrl, token } = useContext(AppContext);
  const [entries, setEntries] = useState([]);
  const [leavingId, setLeavingId] = useState('');

  const loadEntries = useCallback(async () => {
    if (!token) return;
    try {
      const { data } = await axios.get(`${backendUrl}/api/user/waitlist`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (data.success) setEntries(data.entries || []);
    } catch {
      // Non-critical panel: stay silent on failure.
    }
  }, [backendUrl, token]);

  useEffect(() => {
    loadEntries();
  }, [loadEntries]);

  const leave = async (id) => {
    setLeavingId(id);
    try {
      const { data } = await axios.delete(`${backendUrl}/api/user/waitlist/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (data.success) {
        setEntries((current) => current.filter((entry) => entry._id !== id));
        toast.info(data.message);
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to leave the waitlist.');
    } finally {
      setLeavingId('');
    }
  };

  if (entries.length === 0) return null;

  return (
    <section className="mb-6 rounded-2xl border border-indigo-100 bg-indigo-50 p-4" aria-label="My waitlists">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-indigo-900">⏳ Smart Waitlist ({entries.length})</h2>
        <p className="text-[11px] text-gray-500">We alert you when a matching slot opens.</p>
      </div>
      <ul className="mt-3 space-y-2">
        {entries.map((entry) => {
          const opened = entry.status === 'notified';
          return (
            <li
              key={entry._id}
              className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-white px-3 py-2.5 text-sm ${
                opened ? 'border-emerald-300' : 'border-gray-200'
              }`}
            >
              <div>
                <p className="font-medium text-gray-800">
                  {entry.docName || 'Doctor'}{' '}
                  <span className="font-normal text-gray-500">· {entry.speciality}</span>
                </p>
                <p className="text-xs text-gray-500">
                  {formatDay(entry.slotDate)} · {PERIOD_LABELS[entry.preferredPeriod] || 'Any time'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {opened && (
                  <Link
                    to={`/appointment/${entry.docId}`}
                    className="rounded-full bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    Slot opened{entry.lastOpenedSlot ? ` at ${entry.lastOpenedSlot}` : ''}: book now
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => leave(entry._id)}
                  disabled={leavingId === entry._id}
                  className="rounded-full border border-gray-300 px-3 py-1 text-xs text-gray-600 hover:border-red-300 hover:text-red-600 disabled:opacity-50"
                >
                  {leavingId === entry._id ? 'Leaving…' : 'Leave'}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
};

export default MyWaitlistPanel;
