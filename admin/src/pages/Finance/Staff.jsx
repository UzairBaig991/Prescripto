import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { Field, inputClass, Modal, PageHeader, primaryButton, quietButton } from '../../components/finance/ui';
import useFinanceApi, { useSecurityApi } from '../../utils/useFinanceApi';
import { formatMoment } from '../../utils/finance';

const ROLES = {
  cashier: 'Cashier: takes payments and runs a cash drawer',
  receptionist: 'Receptionist: books visits, checks patients in and takes payments',
  nurse: 'Nurse: books visits, checks patients in and records blood pressure and other readings',
  pharmacist: 'Pharmacist: gives out prescriptions and manages medicine stock',
  lab: 'Lab technician: takes samples and enters test results',
  manager: 'Manager: books, takes payments, and handles transfers, refunds, discounts and reports',
};
const BLANK = { name: '', email: '', role: 'cashier', password: '' };

const Staff = () => {
  const api = useFinanceApi();
  const security = useSecurityApi();
  const [staff, setStaff] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [form, setForm] = useState(BLANK);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .get('/staff')
      .then((data) => active && setStaff(data.staff))
      .catch((error) => {
        if (!active) return;
        setStaff([]);
        toast.error(error.message);
      });
    return () => {
      active = false;
    };
  }, [api]);

  const change = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  const run = async (action) => {
    if (busy) return;
    setBusy(true);
    try {
      const data = await action();
      setStaff((list) =>
        list.some((person) => person._id === data.staff._id)
          ? list.map((person) => (person._id === data.staff._id ? data.staff : person))
          : [data.staff, ...list]
      );
      toast.success(data.message);
      setDialog(null);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  };
  const update = (person, body) => run(() => api.patch(`/staff/${person._id}`, body));

  const resetTwoStep = (person) =>
    security
      .post(`/two-factor/reset/staff/${person._id}`)
      .then((data) => toast.success(data.message))
      .catch((error) => toast.info(error.message));

  return (
    <main className="m-5 w-full max-w-5xl">
      <PageHeader title="Staff Accounts" subtitle="Give each person at the front desk their own sign-in, so every payment shows who took it.">
        <button type="button" className={primaryButton} onClick={() => { setForm(BLANK); setDialog({ type: 'add' }); }}>Add staff</button>
      </PageHeader>
      <section className="rounded-xl border bg-white shadow-sm">
        {!staff ? (
          <p className="p-10 text-center text-sm text-gray-500">Loading staff…</p>
        ) : staff.length === 0 ? (
          <p className="p-10 text-center text-sm text-gray-500">No staff yet. Staff sign in on the Admin tab of the login page.</p>
        ) : (
          <ul className="divide-y">
            {staff.map((person) => (
              <li key={person._id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
                <div>
                  <p className="font-medium text-gray-900">
                    {person.name}
                    {!person.active && <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">Deactivated</span>}
                  </p>
                  <p className="text-sm text-gray-500">{person.email}</p>
                  <p className="text-xs text-gray-500">{person.lastLoginAt ? `Last sign-in ${formatMoment(person.lastLoginAt)}` : 'Has not signed in yet'}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select aria-label={`Role of ${person.name}`} className={`${inputClass} !w-auto`} value={person.role} disabled={busy} onChange={(event) => update(person, { role: event.target.value })}>
                    {Object.entries(ROLES).map(([key, label]) => <option key={key} value={key}>{label.split(':')[0]}</option>)}
                  </select>
                  <button type="button" className={quietButton} disabled={busy} onClick={() => { setForm(BLANK); setDialog({ type: 'password', person }); }}>New password</button>
                  <button type="button" className={quietButton} title="For someone who lost their phone" onClick={() => resetTwoStep(person)}>Reset two-step</button>
                  <button type="button" className={quietButton} disabled={busy} onClick={() => update(person, { active: !person.active })}>
                    {person.active ? 'Deactivate' : 'Reactivate'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {dialog && (
        <Modal title={dialog.type === 'add' ? 'Add staff' : `New password for ${dialog.person.name}`} onClose={() => setDialog(null)}>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (dialog.type === 'add') run(() => api.post('/staff', form));
              else update(dialog.person, { password: form.password });
            }}
          >
            {dialog.type === 'add' && (
              <>
                <Field label="Name"><input required maxLength={80} className={inputClass} value={form.name} onChange={change('name')} /></Field>
                <Field label="Email"><input type="email" required autoComplete="off" className={inputClass} value={form.email} onChange={change('email')} /></Field>
                <Field label="Role">
                  <select className={inputClass} value={form.role} onChange={change('role')}>
                    {Object.entries(ROLES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                  </select>
                </Field>
              </>
            )}
            <Field label="Password" hint="At least 8 characters with a letter and a number. Share it with them privately.">
              <input type="text" required minLength={8} autoComplete="off" className={inputClass} value={form.password} onChange={change('password')} />
            </Field>
            <button disabled={busy} className={`${primaryButton} w-full`}>{busy ? 'Saving…' : dialog.type === 'add' ? 'Create account' : 'Save password'}</button>
          </form>
        </Modal>
      )}
    </main>
  );
};

export default Staff;
