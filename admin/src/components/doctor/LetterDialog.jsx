import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import LetterPaper from './LetterPaper';
import { Field, inputClass, Modal, primaryButton, quietButton } from '../finance/ui';
import { useDoctorApi } from '../../utils/useFinanceApi';
import { daysAgo, formatMoment, newRequestId } from '../../utils/finance';

const TYPES = { sick_leave: 'Sick leave', fitness: 'Fitness to work or study', referral: 'Referral to another doctor' };
const PLACEHOLDER = {
  sick_leave: 'Viral fever. Needs rest at home.',
  fitness: 'Recovered fully and may return to normal duties.',
  referral: 'Skin rash not improving after two weeks of treatment. Please assess.',
};

/** Write a letter for a visit, or open and withdraw earlier ones. */
const LetterDialog = ({ appointment, onClose }) => {
  const api = useDoctorApi();
  const [letters, setLetters] = useState(null);
  const [open, setOpen] = useState(null);
  const [withdrawId, setWithdrawId] = useState('');
  const [busy, setBusy] = useState(false);
  const [requestId, setRequestId] = useState(newRequestId);
  const [form, setForm] = useState({ type: 'sick_leave', fromDate: daysAgo(0), toDate: daysAgo(-1), referTo: '', body: '' });

  useEffect(() => {
    api.get(`/appointments/${appointment._id}/letters`).then((data) => setLetters(data.letters)).catch((error) => {
      setLetters([]);
      toast.error(error.message);
    });
  }, [api, appointment._id]);

  const change = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));
  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const data = await api.post(`/appointments/${appointment._id}/letters`, { ...form, requestId });
      toast.success(data.message);
      setLetters((list) => [data.letter, ...(list || [])]);
      setRequestId(newRequestId());
      setForm((current) => ({ ...current, body: '', referTo: '' }));
      setOpen(data.letter);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  };
  const withdraw = async (letter) => {
    try {
      const data = await api.post(`/letters/${letter._id}/withdraw`);
      setLetters((list) => list.map((row) => (row._id === letter._id ? data.letter : row)));
      toast.success(data.message);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setWithdrawId('');
    }
  };

  if (open) return <LetterPaper letter={open} onClose={() => setOpen(null)} />;
  return (
    <Modal title="Letters" onClose={onClose}>
      <p className="-mt-2 mb-4 text-sm text-gray-500">For {appointment.userData?.name}. They can print it from their own account too.</p>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Kind of letter">
          <select className={inputClass} value={form.type} onChange={change('type')}>
            {Object.entries(TYPES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </Field>
        {form.type === 'sick_leave' && (
          <div className="grid grid-cols-2 gap-4">
            <Field label="First day"><input type="date" required className={inputClass} value={form.fromDate} onChange={change('fromDate')} /></Field>
            <Field label="Last day"><input type="date" required min={form.fromDate} className={inputClass} value={form.toDate} onChange={change('toDate')} /></Field>
          </div>
        )}
        {form.type === 'fitness' && <Field label="Fit from"><input type="date" required className={inputClass} value={form.fromDate} onChange={change('fromDate')} /></Field>}
        {form.type === 'referral' && (
          <Field label="Refer to"><input required minLength={2} maxLength={120} className={inputClass} value={form.referTo} onChange={change('referTo')} placeholder="Dermatology, City Hospital" /></Field>
        )}
        <Field label={form.type === 'referral' ? 'Reason' : 'Note (optional)'} hint={form.type === 'sick_leave' ? 'The employer will read this. Leave out anything the patient wants kept private.' : undefined}>
          <textarea rows={3} maxLength={1500} required={form.type === 'referral'} className={inputClass} value={form.body} onChange={change('body')} placeholder={PLACEHOLDER[form.type]} />
        </Field>
        <button disabled={busy} className={`${primaryButton} w-full`}>{busy ? 'Saving…' : 'Create letter'}</button>
      </form>
      {letters?.length > 0 && (
        <ul className="mt-5 divide-y rounded-lg border text-sm">
          {letters.map((letter) => (
            <li key={letter._id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
              <span>
                <span className={`block font-medium ${letter.withdrawnAt ? 'text-gray-500' : 'text-gray-900'}`}>{letter.title}{letter.withdrawnAt && ' (withdrawn)'}</span>
                <span className="text-xs text-gray-500">{formatMoment(letter.createdAt)}</span>
              </span>
              <span className="flex gap-3 font-medium">
                {withdrawId === letter._id ? (
                  <>
                    <button type="button" className="text-red-600 hover:underline" onClick={() => withdraw(letter)}>Withdraw letter</button>
                    <button type="button" className="text-gray-600 hover:underline" onClick={() => setWithdrawId('')}>Keep</button>
                  </>
                ) : (
                  <>
                    <button type="button" className="text-primary hover:underline" onClick={() => setOpen(letter)}>Open</button>
                    {!letter.withdrawnAt && <button type="button" className="text-gray-500 hover:text-red-600" onClick={() => setWithdrawId(letter._id)}>Withdraw</button>}
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 text-right"><button type="button" className={quietButton} onClick={onClose}>Done</button></div>
    </Modal>
  );
};

export default LetterDialog;
