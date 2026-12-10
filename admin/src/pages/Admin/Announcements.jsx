import { useContext, useEffect, useState } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { AdminContext } from '../../context/AdminContext';

const typeBadges = {
  info: 'bg-blue-50 text-blue-700 border-blue-200',
  offer: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  alert: 'bg-amber-50 text-amber-800 border-amber-200',
};

const Announcements = () => {
  const { backendUrl, aToken } = useContext(AdminContext);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [type, setType] = useState('info');

  useEffect(() => {
    let active = true;
    axios
      .get(`${backendUrl}/api/admin/announcements`, { headers: { atoken: aToken } })
      .then(({ data }) => {
        if (active && data.success) setItems(data.announcements || []);
      })
      .catch((error) => {
        if (active) toast.error(error.response?.data?.message || 'Unable to load announcements.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [aToken, backendUrl]);

  const handleCreate = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const { data } = await axios.post(
        `${backendUrl}/api/admin/announcements`,
        { title, message, type },
        { headers: { atoken: aToken } }
      );
      if (data.success && data.announcement) {
        setItems((prev) => [data.announcement, ...prev]);
        setTitle('');
        setMessage('');
        setType('info');
        toast.success(data.message);
      } else {
        toast.error(data.message || 'Unable to publish announcement.');
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to publish announcement.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (id) => {
    try {
      const { data } = await axios.patch(
        `${backendUrl}/api/admin/announcements/${id}/toggle`,
        {},
        { headers: { atoken: aToken } }
      );
      if (data.success && data.announcement) {
        setItems((prev) => prev.map((a) => (a._id === id ? data.announcement : a)));
        toast.success(data.message);
      }
    } catch {
      toast.error('Unable to update announcement.');
    }
  };

  const handleDelete = async (id) => {
    try {
      const { data } = await axios.delete(`${backendUrl}/api/admin/announcements/${id}`, {
        headers: { atoken: aToken },
      });
      if (data.success) {
        setItems((prev) => prev.filter((a) => a._id !== id));
        toast.success('Announcement deleted.');
      }
    } catch {
      toast.error('Unable to delete announcement.');
    }
  };

  return (
    <main className="m-5 w-full max-w-5xl">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold text-gray-800">Clinic Broadcast Announcements</h1>
        <p className="mt-1 text-sm text-gray-500">
          Publish live notices, health camps, or clinic alerts directly to the patient website banner.
        </p>
      </header>

      <form onSubmit={handleCreate} className="rounded-xl border bg-white p-6 shadow-sm space-y-4 text-sm">
        <h2 className="font-semibold text-gray-800">Publish New Announcement</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="block font-medium text-gray-700">Title</label>
            <input
              type="text"
              required
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Free Flu Vaccination Camp this Saturday"
              className="mt-1 w-full rounded-lg border px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-medium text-gray-700">Style</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="mt-1 w-full rounded-lg border px-3 py-2"
            >
              <option value="info">Info Notice</option>
              <option value="offer">Health Camp / Offer</option>
              <option value="alert">Urgent Clinic Alert</option>
            </select>
          </div>
        </div>
        <div>
          <label className="block font-medium text-gray-700">Message</label>
          <textarea
            rows={2}
            required
            maxLength={400}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Share timings, details, or instructions for patients…"
            className="mt-1 w-full rounded-lg border px-3 py-2"
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-primary px-6 py-2 font-medium text-white hover:opacity-95 disabled:opacity-60"
        >
          {saving ? 'Publishing…' : 'Publish Announcement'}
        </button>
      </form>

      <section className="mt-6 space-y-3">
        {loading ? (
          <p className="py-10 text-center text-sm text-gray-500">Loading announcements…</p>
        ) : items.length === 0 ? (
          <p className="rounded-xl border border-dashed bg-white py-10 text-center text-sm text-gray-500">
            No announcements published yet.
          </p>
        ) : (
          items.map((item) => (
            <article
              key={item._id}
              className="flex flex-col gap-3 rounded-xl border bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold text-gray-900">{item.title}</h3>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                      typeBadges[item.type] || typeBadges.info
                    }`}
                  >
                    {item.type}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      item.active ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-500'
                    }`}
                  >
                    {item.active ? 'Live' : 'Paused'}
                  </span>
                </div>
                <p className="mt-1 text-sm text-gray-600">{item.message}</p>
              </div>
              <div className="flex gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleToggle(item._id)}
                  className="rounded-lg border px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                >
                  {item.active ? 'Pause' : 'Activate'}
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(item._id)}
                  className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                >
                  Delete
                </button>
              </div>
            </article>
          ))
        )}
      </section>
    </main>
  );
};

export default Announcements;
