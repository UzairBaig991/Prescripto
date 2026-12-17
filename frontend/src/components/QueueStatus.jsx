import { useContext, useEffect, useState } from 'react';
import axios from 'axios';
import { AppContext } from '../Context/AppContext';

const REFRESH_MS = 20000;

/** Live place in the waiting line for a visit today. Shows nothing until it applies. */
const QueueStatus = ({ appointmentId }) => {
  const { backendUrl, token } = useContext(AppContext);
  const [queue, setQueue] = useState(null);

  useEffect(() => {
    let active = true;
    const load = () => {
      if (document.hidden) return;
      axios
        .get(`${backendUrl}/api/user/appointments/${appointmentId}/queue`, { headers: { Authorization: `Bearer ${token}` } })
        .then(({ data }) => active && setQueue(data.queue))
        .catch(() => {});
    };
    load();
    const timer = setInterval(load, REFRESH_MS);
    document.addEventListener('visibilitychange', load);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', load);
    };
  }, [appointmentId, backendUrl, token]);

  if (!queue || queue.status === 'done') return null;
  const messages = {
    not_checked_in: 'Your visit is today. Tell the front desk when you arrive to get your token.',
    with_doctor: "It's your turn. Please go in.",
    waiting:
      queue.ahead === 0 ? "You're next." : `${queue.ahead} ${queue.ahead === 1 ? 'person is' : 'people are'} ahead of you.`,
  };
  return (
    <div
      role="status"
      className={`mt-3 flex items-center gap-3 rounded-xl border px-4 py-3 text-sm ${
        queue.status === 'with_doctor' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'bg-indigo-50 text-gray-800'
      }`}
    >
      {queue.tokenNo && (
        <span className="text-center leading-tight">
          <span className="block text-xs">Token</span>
          <span className="block text-2xl font-semibold">{queue.tokenNo}</span>
        </span>
      )}
      <span className="font-medium">{messages[queue.status]}</span>
    </div>
  );
};

export default QueueStatus;
