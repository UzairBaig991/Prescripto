import { useContext, useEffect, useState } from 'react';
import axios from 'axios';
import { AppContext } from '../Context/AppContext';

const styles = {
  info: 'bg-indigo-50 border-indigo-200 text-indigo-900',
  offer: 'bg-emerald-50 border-emerald-200 text-emerald-900',
  alert: 'bg-amber-50 border-amber-200 text-amber-900',
};

const AnnouncementBar = () => {
  const { backendUrl } = useContext(AppContext);
  const [announcement, setAnnouncement] = useState(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    let active = true;
    axios
      .get(`${backendUrl}/api/doctor/announcements`)
      .then(({ data }) => {
        if (active && data.success && data.announcements?.length) {
          setAnnouncement(data.announcements[0]);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [backendUrl]);

  if (!announcement || dismissed) return null;

  return (
    <div
      role="status"
      className={`mb-4 flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs sm:text-sm ${
        styles[announcement.type] || styles.info
      }`}
    >
      <p>
        <strong className="font-semibold">{announcement.title}:</strong> {announcement.message}
      </p>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss announcement"
        className="shrink-0 rounded px-2 py-0.5 text-xs opacity-70 hover:opacity-100"
      >
        ✕
      </button>
    </div>
  );
};

export default AnnouncementBar;
