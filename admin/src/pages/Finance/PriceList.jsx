import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { Field, inputClass, Modal, PageHeader, primaryButton, quietButton } from '../../components/finance/ui';
import useFinanceApi from '../../utils/useFinanceApi';
import { formatRs } from '../../utils/finance';

const KINDS = [
  ['service', 'Services', 'Extras the desk can add to a bill, such as a dressing or an injection.'],
  ['lab', 'Lab tests', 'Tests doctors can order. The price joins the bill when the sample is taken.'],
];

const PriceList = () => {
  const api = useFinanceApi();
  const [services, setServices] = useState(null);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get('/services').then((data) => setServices(data.services)).catch((error) => {
      setServices([]);
      toast.error(error.message);
    });
  }, [api]);

  const save = async (id, body) => {
    if (busy) return;
    setBusy(true);
    try {
      const data = id ? await api.patch(`/services/${id}`, body) : await api.post('/services', body);
      setServices((list) => [...list.filter((row) => row._id !== data.service._id), data.service].sort((a, b) => a.name.localeCompare(b.name)));
      toast.success(data.message);
      setForm(null);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="m-5 w-full max-w-5xl">
      <PageHeader title="Price List" subtitle="What the clinic charges on top of the doctor's fee. New prices apply from now on; existing bills stay the same." />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        {KINDS.map(([kind, title, hint]) => {
          const rows = (services || []).filter((row) => row.kind === kind);
          return (
            <section key={kind} className="rounded-xl border bg-white shadow-sm">
              <div className="flex items-start justify-between gap-3 border-b px-5 py-4">
                <div>
                  <h2 className="font-semibold text-gray-800">{title}</h2>
                  <p className="mt-1 text-sm text-gray-500">{hint}</p>
                </div>
                <button type="button" aria-label={`Add to ${title.toLowerCase()}`} className={primaryButton} onClick={() => setForm({ kind, name: '', price: '' })}>Add</button>
              </div>
              {!services ? (
                <p className="p-8 text-center text-sm text-gray-500">Loading…</p>
              ) : rows.length === 0 ? (
                <p className="p-8 text-center text-sm text-gray-500">Nothing here yet.</p>
              ) : (
                <ul className="divide-y text-sm">
                  {rows.map((row) => (
                    <li key={row._id} className="flex items-center justify-between gap-3 px-5 py-3">
                      <span className={`min-w-0 break-words ${row.active ? 'text-gray-900' : 'text-gray-500'}`}>{row.name}{!row.active && ' (hidden)'}</span>
                      <span className="flex shrink-0 items-center gap-3">
                        <span className="text-gray-700">{formatRs(row.price)}</span>
                        <button type="button" aria-label={`Edit ${row.name}`} className="font-medium text-primary hover:underline" onClick={() => setForm(row)}>Edit</button>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
      {form && (
        <Modal title={form._id ? 'Edit price' : form.kind === 'lab' ? 'Add lab test' : 'Add service'} onClose={() => setForm(null)}>
          <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); save(form._id, { kind: form.kind, name: form.name, price: form.price }); }}>
            <Field label="Name"><input required minLength={2} maxLength={80} className={inputClass} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></Field>
            <Field label="Price (Rs.)"><input required type="number" min="0" step="0.01" className={inputClass} value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} /></Field>
            <div className="flex gap-2">
              <button disabled={busy} className={`${primaryButton} flex-1`}>{busy ? 'Saving…' : 'Save'}</button>
              {form._id && <button type="button" disabled={busy} className={quietButton} onClick={() => save(form._id, { active: !form.active })}>{form.active ? 'Hide' : 'Show again'}</button>}
            </div>
          </form>
        </Modal>
      )}
    </main>
  );
};

export default PriceList;
