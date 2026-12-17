import { useState } from 'react';
import { toast } from 'react-toastify';
import { Field, inputClass, Modal, PageHeader, Pager, Pill, primaryButton, quietButton } from '../components/finance/ui';
import { useStaffApi } from '../utils/useFinanceApi';
import usePagedList from '../utils/usePagedList';
import openFile from '../utils/openFile';
import { LAB_STATUS } from '../utils/lab';
import { formatMoment, formatRs } from '../utils/finance';

const VIEWS = [['todo', 'To do'], ['ready', 'Results'], ['all', 'All']];

const ResultDialog = ({ api, order, onClose, onSaved }) => {
  const [resultText, setResultText] = useState(order.resultText);
  const [abnormal, setAbnormal] = useState(order.abnormal);
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const body = new FormData();
      // Text first: the server reads the form in order.
      body.append('resultText', resultText);
      body.append('abnormal', abnormal);
      if (file) body.append('file', file);
      const data = await api.post(`/orders/${order._id}/result`, body);
      toast.success(data.message);
      onSaved(data.order);
    } catch (error) {
      toast.error(error.message);
      setBusy(false);
    }
  };

  return (
    <Modal title={`${order.testName} result`} onClose={onClose}>
      <p className="-mt-2 mb-4 text-sm text-gray-500">{order.patientName} · {order.bookingRef}</p>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Result"><textarea rows={4} maxLength={2000} className={inputClass} value={resultText} onChange={(event) => setResultText(event.target.value)} placeholder="Hemoglobin 13.5 g/dL (normal 12 to 16)" /></Field>
        <Field label={order.recordId ? 'Replace the report (optional)' : 'Report file (optional)'} hint="PDF or photo, up to 10 MB">
          <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className={inputClass} onChange={(event) => setFile(event.target.files?.[0] || null)} />
        </Field>
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={abnormal} onChange={(event) => setAbnormal(event.target.checked)} className="h-4 w-4" />
          Outside the normal range
        </label>
        <button disabled={busy} className={`${primaryButton} w-full`}>{busy ? 'Saving…' : 'Save and share result'}</button>
      </form>
    </Modal>
  );
};

const Lab = () => {
  const api = useStaffApi('lab');
  const [view, setView] = useState('todo');
  const [search, setSearch] = useState('');
  const { items: orders, setItems, loading, page, pages, total, setPage } = usePagedList(api, '/orders', 'orders', { view, q: search });
  const [entering, setEntering] = useState(null);
  const [cancelId, setCancelId] = useState('');
  const [busyId, setBusyId] = useState('');

  const replace = (order) => setItems((list) => list.map((row) => (row._id === order._id ? order : row)));
  const act = async (order, action) => {
    setBusyId(order._id);
    try {
      const data = await api.post(`/orders/${order._id}/${action}`);
      toast.success(data.message);
      replace(data.order);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusyId('');
      setCancelId('');
    }
  };

  return (
    <main className="m-5 w-full max-w-5xl">
      <PageHeader title="Lab" subtitle="Tests ordered by doctors: take the sample, then enter the result." />
      <section className="rounded-xl border bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-3 border-b p-4">
          <div className="flex gap-2">
            {VIEWS.map(([key, label]) => (
              <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)}
                className={`rounded-full px-4 py-1.5 text-sm font-medium ${view === key ? 'bg-primary text-white' : 'border border-gray-300 text-gray-600 hover:bg-gray-50'}`}>
                {label}
              </button>
            ))}
          </div>
          <input type="search" aria-label="Search lab tests" placeholder="Patient, phone, test or ref" className={`${inputClass} sm:!w-64 sm:ml-auto`} value={search} onChange={(event) => setSearch(event.target.value)} />
        </div>
        {loading && orders.length === 0 ? (
          <p className="p-10 text-center text-sm text-gray-500">Loading tests…</p>
        ) : orders.length === 0 ? (
          <p className="p-10 text-center text-sm text-gray-500">{search ? 'No tests match.' : view === 'todo' ? 'Nothing to do right now.' : 'No tests yet.'}</p>
        ) : (
          <ul className="divide-y">
            {orders.map((order) => (
              <li key={order._id} className="flex flex-wrap items-center gap-x-5 gap-y-3 px-5 py-4">
                <div className="min-w-0 flex-1 basis-60">
                  <p className="break-words font-medium text-gray-900">{order.testName}</p>
                  <p className="text-sm text-gray-600">{order.patientName}{order.patientPhone && ` · ${order.patientPhone}`}</p>
                  <p className="text-xs text-gray-500">{order.doctorName} · {formatMoment(order.createdAt)} · {order.price ? formatRs(order.price) : 'No charge'}</p>
                  {order.note && <p className="mt-1 text-sm text-gray-700">Note: {order.note}</p>}
                </div>
                <div className="flex items-center gap-2">
                  {order.status === 'ready' && order.abnormal && <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700">Abnormal</span>}
                  <Pill status={order.status} map={LAB_STATUS} />
                </div>
                <div className="flex flex-wrap gap-2">
                  {order.status === 'ordered' && cancelId !== order._id && (
                    <>
                      <button type="button" disabled={busyId === order._id} className={primaryButton} onClick={() => act(order, 'collect')}>Sample taken</button>
                      <button type="button" className={quietButton} onClick={() => setCancelId(order._id)}>Cancel</button>
                    </>
                  )}
                  {cancelId === order._id && (
                    <>
                      <button type="button" disabled={busyId === order._id} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white" onClick={() => act(order, 'cancel')}>Cancel this test</button>
                      <button type="button" className={quietButton} onClick={() => setCancelId('')}>Keep</button>
                    </>
                  )}
                  {order.status === 'collected' && <button type="button" className={primaryButton} onClick={() => setEntering(order)}>Enter result</button>}
                  {order.status === 'ready' && (
                    <>
                      {order.recordId && <button type="button" className={quietButton} onClick={() => openFile(() => api.blob(`/orders/${order._id}/file`))}>Open report</button>}
                      <button type="button" className={quietButton} onClick={() => setEntering(order)}>Correct</button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        <Pager page={page} pages={pages} total={total} onPage={setPage} />
      </section>
      {entering && <ResultDialog api={api} order={entering} onClose={() => setEntering(null)} onSaved={(order) => { setEntering(null); replace(order); }} />}
    </main>
  );
};

export default Lab;
