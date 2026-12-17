import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { Navigate, useLocation } from 'react-router-dom';
import { toast } from 'react-toastify';
import { AppContext } from '../Context/AppContext';
import LetterPaper from '../components/LetterPaper';
import LabTests from '../components/LabTests';
import openFile from '../utils/openFile';
import useFamily from '../utils/useFamily';
import { formatDateKey } from '../utils/slots';

const CATEGORIES = {
  lab_report: 'Lab report',
  scan: 'X-ray or scan',
  prescription: 'Prescription',
  discharge: 'Discharge summary',
  vaccination: 'Vaccination',
  other: 'Other',
};
const MAX_BYTES = 10 * 1024 * 1024;
const BLANK = { title: '', category: 'lab_report', recordDate: '', memberId: '' };
const inputClass = 'mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm';

const formatSize = (bytes) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
const formatDay = (value) =>
  new Date(value.length === 10 ? `${value}T12:00:00` : value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

const MedicalRecords = () => {
  const { backendUrl, token } = useContext(AppContext);
  const location = useLocation();
  const [records, setRecords] = useState(null);
  const { family } = useFamily();
  const [labOrders, setLabOrders] = useState([]);
  const [letters, setLetters] = useState([]);
  const [openLetter, setOpenLetter] = useState(null);
  const [failed, setFailed] = useState('');
  const [form, setForm] = useState(BLANK);
  const [file, setFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [confirmId, setConfirmId] = useState('');
  const fileInput = useRef(null);

  const request = useCallback(
    (method, path = '', options = {}) =>
      axios({ method, url: `${backendUrl}/api/user/records${path}`, headers: { Authorization: `Bearer ${token}` }, ...options }),
    [backendUrl, token]
  );

  const load = useCallback(() => {
    axios
      .get(`${backendUrl}/api/user/lab-orders`, { headers: { Authorization: `Bearer ${token}` } })
      .then(({ data }) => setLabOrders(data.orders))
      .catch(() => {});
    axios
      .get(`${backendUrl}/api/user/letters`, { headers: { Authorization: `Bearer ${token}` } })
      .then(({ data }) => setLetters(data.letters))
      .catch(() => {});
    request('get')
      .then(({ data }) => {
        setRecords(data.records);
        setFailed('');
      })
      .catch((error) => setFailed(error.response?.data?.message || 'Your records could not be loaded.'));
  }, [backendUrl, request, token]);

  useEffect(() => {
    if (token) load();
  }, [load, token]);

  if (!token) return <Navigate to="/login" state={{ from: location }} replace />;

  const chooseFile = (event) => {
    const chosen = event.target.files?.[0] || null;
    if (chosen && chosen.size > MAX_BYTES) {
      toast.error('The file must be 10 MB or smaller.');
      event.target.value = '';
      setFile(null);
      return;
    }
    setFile(chosen);
    if (chosen && !form.title) setForm((current) => ({ ...current, title: chosen.name.replace(/\.[^.]+$/, '').slice(0, 120) }));
  };

  const save = async (event) => {
    event.preventDefault();
    if (!file || saving) return;
    setSaving(true);
    try {
      const body = new FormData();
      // Text first: the server reads the form in order.
      Object.entries(form).forEach(([key, value]) => body.append(key, value));
      body.append('file', file);
      const { data } = await request('post', '', { data: body });
      setRecords((current) => [data.record, ...(current || [])]);
      setForm(BLANK);
      setFile(null);
      fileInput.current.value = '';
      toast.success(data.message);
    } catch (error) {
      toast.error(error.response?.data?.message || 'The record could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const open = (id) => openFile(() => request('get', `/${id}/file`, { responseType: 'blob' }).then(({ data }) => data));
  // Someone removed from the family list keeps their records.
  const nameOf = (id) =>
    family?.find((member) => member._id === id)?.name || labOrders.find((order) => order.memberId === id)?.patientName || 'Family member';

  const remove = async (id) => {
    try {
      const { data } = await request('delete', `/${id}`);
      setRecords((current) => current.filter((record) => record._id !== id));
      toast.success(data.message);
    } catch (error) {
      toast.error(error.response?.data?.message || 'The record could not be deleted.');
    } finally {
      setConfirmId('');
    }
  };

  return (
    <section className="min-h-[55vh] py-8">
      <h1 className="text-2xl font-semibold text-gray-800">Medical records</h1>
      <p className="mt-1 max-w-2xl text-sm text-gray-500">
        Keep your lab reports and scans in one place. Only you and doctors you have a visit with can open them.
      </p>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <form onSubmit={save} className="space-y-4 rounded-xl border bg-white p-5 text-sm text-gray-700">
          <h2 className="text-lg font-semibold text-gray-800">Add a record</h2>
          <label className="block">
            File (PDF or photo, up to 10 MB)
            <input ref={fileInput} type="file" required accept="application/pdf,image/jpeg,image/png,image/webp" onChange={chooseFile} className={inputClass} />
          </label>
          <label className="block">
            Name
            <input required maxLength={120} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="Blood test, March" className={inputClass} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              Type
              <select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} className={inputClass}>
                {Object.entries(CATEGORIES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
            <label className="block">
              Date (optional)
              <input type="date" max={formatDateKey(new Date())} value={form.recordDate} onChange={(event) => setForm({ ...form, recordDate: event.target.value })} className={inputClass} />
            </label>
          </div>
          {family?.length > 0 && (
            <label className="block">
              Whose record is it?
              <select value={form.memberId} onChange={(event) => setForm({ ...form, memberId: event.target.value })} className={inputClass}>
                <option value="">Mine</option>
                {family.map((member) => <option key={member._id} value={member._id}>{member.name}</option>)}
              </select>
            </label>
          )}
          <button disabled={saving} className="w-full rounded-full bg-primary px-5 py-2.5 font-medium text-white disabled:opacity-60">
            {saving ? 'Saving…' : 'Save record'}
          </button>
        </form>

        {failed ? (
          <p className="rounded-xl border bg-white p-5 text-sm text-red-600">
            {failed} <button type="button" onClick={load} className="font-medium underline">Try again</button>
          </p>
        ) : !records ? (
          <p className="py-16 text-center text-gray-500" role="status">Loading your records…</p>
        ) : records.length === 0 ? (
          <p className="rounded-xl border border-dashed border-gray-300 px-6 py-16 text-center text-sm text-gray-500">No records yet. Add your first report so your doctor can see it.</p>
        ) : (
          <ul className="divide-y rounded-xl border bg-white">
            {records.map((record) => (
              <li key={record._id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div className="min-w-0">
                  <p className="break-words font-medium text-gray-900">{record.title}</p>
                  <p className="text-sm text-gray-500">
                    {record.memberId && `${nameOf(record.memberId)} · `}{CATEGORIES[record.category]} · {formatDay(record.recordDate || record.createdAt)} · {formatSize(record.size)}
                  </p>
                </div>
                <div className="flex items-center gap-4 text-sm font-medium">
                  {confirmId === record._id ? (
                    <>
                      <button type="button" onClick={() => setConfirmId('')} className="text-gray-600 hover:underline">Keep</button>
                      <button type="button" onClick={() => remove(record._id)} className="text-red-600 hover:underline">Delete for good</button>
                    </>
                  ) : (
                    <>
                      <button type="button" onClick={() => open(record._id)} className="text-primary hover:underline">Open</button>
                      {record.fromClinic ? <span className="font-normal text-gray-500">From the clinic</span> : <button type="button" onClick={() => setConfirmId(record._id)} aria-label={`Delete ${record.title}`} className="text-gray-500 hover:text-red-600">Delete</button>}
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      {labOrders.length > 0 && <LabTests orders={labOrders} onOpen={open} />}
      {letters.length > 0 && (
        <section className="mt-8">
          <h2 className="text-lg font-semibold text-gray-800">Letters from your doctors</h2>
          <ul className="mt-3 divide-y rounded-xl border bg-white text-sm">
            {letters.map((letter) => (
              <li key={letter._id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div className="min-w-0">
                  <p className="text-base font-medium text-gray-900">{letter.title}{letter.withdrawnAt && <span className="font-normal text-red-600"> (withdrawn by the doctor)</span>}</p>
                  <p className="text-gray-500">{letter.patientName} · {letter.doctorName} · {formatDay(letter.createdAt)}</p>
                </div>
                <button type="button" onClick={() => setOpenLetter(letter)} className="font-medium text-primary hover:underline">Open and print</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {openLetter && <LetterPaper letter={openLetter} onClose={() => setOpenLetter(null)} />}
    </section>
  );
};

export default MedicalRecords;
