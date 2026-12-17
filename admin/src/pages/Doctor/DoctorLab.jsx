import { useState } from 'react';
import { toast } from 'react-toastify';
import { PageHeader, Pager, Pill, primaryButton, quietButton } from '../../components/finance/ui';
import { useDoctorApi } from '../../utils/useFinanceApi';
import usePagedList from '../../utils/usePagedList';
import openFile from '../../utils/openFile';
import { LAB_STATUS } from '../../utils/lab';
import { formatMoment } from '../../utils/finance';

const VIEWS = [['review', 'To review'], ['todo', 'With the lab'], ['all', 'All']];

const DoctorLab = () => {
  const api = useDoctorApi();
  const [view, setView] = useState('review');
  const { items: orders, setItems, loading, page, pages, total, setPage } = usePagedList(api, '/lab-orders', 'orders', { view });
  const [busyId, setBusyId] = useState('');

  const act = async (order, action) => {
    setBusyId(order._id);
    try {
      const data = await api.post(`/lab-orders/${order._id}/${action}`, { readyAt: order.readyAt });
      toast.success(data.message);
      setItems((list) => list.map((row) => (row._id === order._id ? data.order : row)));
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusyId('');
    }
  };

  return (
    <main className="m-5 w-full max-w-4xl">
      <PageHeader title="Lab Results" subtitle="Tests you ordered for your patients." />
      <div className="mb-4 flex flex-wrap gap-2">
        {VIEWS.map(([key, label]) => (
          <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium ${view === key ? 'bg-primary text-white' : 'border border-gray-300 text-gray-600 hover:bg-gray-50'}`}>
            {label}
          </button>
        ))}
      </div>
      <section className="rounded-xl border bg-white shadow-sm">
        {loading && orders.length === 0 ? (
          <p className="p-10 text-center text-sm text-gray-500">Loading results…</p>
        ) : orders.length === 0 ? (
          <p className="p-10 text-center text-sm text-gray-500">{view === 'review' ? 'No new results to review.' : 'No tests here.'}</p>
        ) : (
          <ul className="divide-y">
            {orders.map((order) => (
              <li key={order._id} className="px-5 py-4 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-base font-medium text-gray-900">{order.patientName}</p>
                    <p className="text-gray-600">{order.testName} · {formatMoment(order.readyAt || order.createdAt)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {order.status === 'ready' && order.abnormal && <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700">Abnormal</span>}
                    {order.reviewedAt ? <span className="text-xs text-gray-500">✓ Reviewed</span> : <Pill status={order.status} map={LAB_STATUS} />}
                  </div>
                </div>
                {order.resultText && <p className="mt-2 whitespace-pre-line rounded-lg bg-gray-50 px-3 py-2 text-gray-800">{order.resultText}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  {order.recordId && <button type="button" className={quietButton} onClick={() => openFile(() => api.blob(`/lab-orders/${order._id}/file`))}>Open report</button>}
                  {order.status === 'ready' && !order.reviewedAt && <button type="button" disabled={busyId === order._id} className={primaryButton} onClick={() => act(order, 'review')}>Mark as reviewed</button>}
                  {order.status === 'ordered' && <button type="button" disabled={busyId === order._id} className={quietButton} onClick={() => act(order, 'cancel')}>Cancel test</button>}
                </div>
              </li>
            ))}
          </ul>
        )}
        <Pager page={page} pages={pages} total={total} onPage={setPage} />
      </section>
    </main>
  );
};

export default DoctorLab;
