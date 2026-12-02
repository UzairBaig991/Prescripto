import { useContext, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { AdminContext } from '../../context/AdminContext';

const Messages = () => {
  const { backendUrl, aToken } = useContext(AdminContext);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('open');
  const [updatingId, setUpdatingId] = useState('');

  useEffect(() => {
    let active = true;
    axios
      .get(`${backendUrl}/api/admin/messages`, { headers: { atoken: aToken } })
      .then(({ data }) => {
        if (!active) return;
        if (data.success) {
          setMessages(data.messages || []);
        } else {
          toast.error(data.message || 'Unable to load inquiries.');
        }
      })
      .catch((error) => {
        if (active) toast.error(error.response?.data?.message || 'Unable to load inquiries.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [aToken, backendUrl]);

  const toggleStatus = async (inquiry) => {
    const nextStatus = inquiry.status === 'resolved' ? 'open' : 'resolved';
    setUpdatingId(inquiry._id);
    try {
      const { data } = await axios.patch(
        `${backendUrl}/api/admin/messages/${inquiry._id}/status`,
        { status: nextStatus },
        { headers: { atoken: aToken } }
      );
      if (!data.success) {
        toast.error(data.message || 'Unable to update inquiry.');
        return;
      }
      setMessages((current) =>
        current.map((item) => (item._id === inquiry._id ? data.inquiry : item))
      );
      toast.success(data.message);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to update inquiry.');
    } finally {
      setUpdatingId('');
    }
  };

  const visibleMessages = useMemo(() => {
    if (filter === 'all') return messages;
    return messages.filter((m) => m.status === filter);
  }, [filter, messages]);

  const openCount = messages.filter((m) => m.status === 'open').length;

  return (
    <main className="m-5 w-full max-w-5xl">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-gray-800">Support Inquiries</h1>
          <p className="mt-1 text-sm text-gray-500">
            Messages submitted via the patient Contact Us page ({openCount} open).
          </p>
        </div>
        <div className="flex gap-2">
          {[
            { key: 'open', label: `Open (${openCount})` },
            { key: 'resolved', label: `Resolved (${messages.length - openCount})` },
            { key: 'all', label: `All (${messages.length})` },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`rounded-full px-4 py-1.5 text-xs font-medium transition ${
                filter === tab.key
                  ? 'bg-primary text-white'
                  : 'border bg-white text-gray-600 hover:bg-gray-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </header>

      {loading ? (
        <p className="py-12 text-center text-sm text-gray-500">Loading messages…</p>
      ) : visibleMessages.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-white py-12 text-center text-sm text-gray-500">
          No {filter === 'all' ? '' : filter} inquiries right now.
        </div>
      ) : (
        <div className="space-y-4">
          {visibleMessages.map((inquiry) => (
            <article key={inquiry._id} className="rounded-xl border bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-semibold text-gray-900">{inquiry.subject}</h2>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        inquiry.status === 'resolved'
                          ? 'bg-green-50 text-green-700'
                          : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      {inquiry.status === 'resolved' ? 'Resolved' : 'Open'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-gray-500">
                    From <span className="font-medium text-gray-700">{inquiry.name}</span> (
                    <a href={`mailto:${inquiry.email}`} className="text-primary hover:underline">
                      {inquiry.email}
                    </a>
                    ) · {new Date(inquiry.createdAt).toLocaleString()}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={updatingId === inquiry._id}
                  onClick={() => toggleStatus(inquiry)}
                  className="rounded-lg border px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                >
                  {inquiry.status === 'resolved' ? 'Reopen' : 'Mark Resolved'}
                </button>
              </div>
              <p className="mt-3 whitespace-pre-line text-sm text-gray-700">{inquiry.message}</p>
            </article>
          ))}
        </div>
      )}
    </main>
  );
};

export default Messages;
