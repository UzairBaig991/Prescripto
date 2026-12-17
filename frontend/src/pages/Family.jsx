import { useContext, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { toast } from 'react-toastify';
import { AppContext } from '../Context/AppContext';
import { formatDateKey } from '../utils/slots';
import useFamily, { RELATIONS } from '../utils/useFamily';

const BLANK = { name: '', relation: 'child', dob: '', gender: '', bloodGroup: '', allergies: '', chronicConditions: '' };
const inputClass = 'mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm';

const Family = () => {
  const { token } = useContext(AppContext);
  const location = useLocation();
  const { family, failed, load, request } = useFamily();
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [confirmId, setConfirmId] = useState('');

  if (!token) return <Navigate to="/login" state={{ from: location }} replace />;
  const change = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  const save = async (event) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const data = form._id ? await request('patch', `/${form._id}`, form) : await request('post', '', form);
      toast.success(data.message);
      setForm(null);
      load();
    } catch (error) {
      toast.error(error.response?.data?.message || 'This could not be saved.');
    } finally {
      setSaving(false);
    }
  };
  const remove = async (id) => {
    try {
      toast.success((await request('delete', `/${id}`)).message);
      load();
    } catch (error) {
      toast.error(error.response?.data?.message || 'This could not be removed.');
    } finally {
      setConfirmId('');
    }
  };

  return (
    <section className="min-h-[55vh] max-w-3xl py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-gray-800">Family</h1>
          <p className="mt-1 max-w-xl text-sm text-gray-500">Add your children or parents to book for them. The doctor then sees their own details and history, not yours.</p>
        </div>
        {!form && <button type="button" onClick={() => setForm(BLANK)} className="rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-white">Add someone</button>}
      </div>

      {form && (
        <form onSubmit={save} className="mt-6 space-y-4 rounded-xl border bg-white p-5 text-sm text-gray-700">
          <h2 className="text-lg font-semibold text-gray-800">{form._id ? `Edit ${form.name}` : 'Add someone'}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <label>Full name<input autoFocus required minLength={2} maxLength={100} value={form.name} onChange={change('name')} className={inputClass} /></label>
            <label>They are your<select value={form.relation} onChange={change('relation')} className={inputClass}>{Object.entries(RELATIONS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
            <label>Date of birth<input type="date" max={formatDateKey(new Date())} value={form.dob} onChange={change('dob')} className={inputClass} /></label>
            <label>Gender<select value={form.gender} onChange={change('gender')} className={inputClass}><option value="">Not given</option><option>Male</option><option>Female</option><option>Other</option></select></label>
            <label>Blood group<select value={form.bloodGroup} onChange={change('bloodGroup')} className={inputClass}>{['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((group) => <option key={group} value={group}>{group || 'Not known'}</option>)}</select></label>
            <label>Allergies<input maxLength={400} value={form.allergies} onChange={change('allergies')} placeholder="Penicillin, peanuts" className={inputClass} /></label>
          </div>
          <label className="block">Long-term conditions<input maxLength={400} value={form.chronicConditions} onChange={change('chronicConditions')} placeholder="Asthma, diabetes" className={inputClass} /></label>
          <div className="flex gap-3">
            <button disabled={saving} className="rounded-full bg-primary px-6 py-2.5 font-medium text-white disabled:opacity-60">{saving ? 'Saving…' : 'Save'}</button>
            <button type="button" onClick={() => setForm(null)} className="rounded-full border px-6 py-2.5">Cancel</button>
          </div>
        </form>
      )}

      {failed ? (
        <p className="mt-6 rounded-xl border bg-white p-5 text-sm text-red-600">Your family could not be loaded. <button type="button" onClick={load} className="font-medium underline">Try again</button></p>
      ) : !family ? (
        <p className="py-16 text-center text-gray-500" role="status">Loading…</p>
      ) : family.length === 0 ? (
        !form && <p className="mt-6 rounded-xl border border-dashed border-gray-300 px-6 py-16 text-center text-sm text-gray-500">Nobody added yet.</p>
      ) : (
        <ul className="mt-6 divide-y rounded-xl border bg-white text-sm">
          {family.map((member) => (
            <li key={member._id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <div className="min-w-0">
                <p className="break-words text-base font-medium text-gray-900">{member.name}</p>
                <p className="text-gray-500">{[RELATIONS[member.relation], member.dob && `born ${new Date(`${member.dob}T12:00:00`).toLocaleDateString(undefined, { dateStyle: 'medium' })}`, member.bloodGroup].filter(Boolean).join(' · ')}</p>
                {member.allergies && <p className="font-medium text-red-600">Allergies: {member.allergies}</p>}
              </div>
              <div className="flex gap-4 font-medium">
                {confirmId === member._id ? (
                  <>
                    <button type="button" onClick={() => setConfirmId('')} className="text-gray-600 hover:underline">Keep</button>
                    <button type="button" onClick={() => remove(member._id)} className="text-red-600 hover:underline">Yes, remove</button>
                  </>
                ) : (
                  <>
                    <button type="button" onClick={() => setForm(member)} aria-label={`Edit ${member.name}`} className="text-primary hover:underline">Edit</button>
                    <button type="button" onClick={() => setConfirmId(member._id)} aria-label={`Remove ${member.name}`} className="text-gray-500 hover:text-red-600">Remove</button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

export default Family;
