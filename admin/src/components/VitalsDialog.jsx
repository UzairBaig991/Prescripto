import { useState } from 'react';
import { toast } from 'react-toastify';
import { Field, inputClass, Modal, primaryButton } from './finance/ui';

const FIELDS = [
  ['systolic', 'Blood pressure, upper', '120'],
  ['diastolic', 'Blood pressure, lower', '80'],
  ['pulse', 'Pulse (per minute)', '72'],
  ['temperature', 'Temperature (°C)', '37.0'],
  ['oxygen', 'Oxygen (%)', '98'],
  ['weightKg', 'Weight (kg)', '65'],
  ['heightCm', 'Height (cm)', '170'],
];

/** Type in what was measured at the clinic. `save` sends it and resolves to the server's answer. */
const VitalsDialog = ({ name, vitals, save, onClose, onSaved }) => {
  const [form, setForm] = useState(() => Object.fromEntries(FIELDS.map(([field]) => [field, vitals?.[field] ?? ''])));
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const data = await save(form);
      toast.success(data.message);
      onSaved(data);
    } catch (error) {
      toast.error(error.message);
      setBusy(false);
    }
  };

  return (
    <Modal title="Readings" onClose={onClose}>
      <p className="-mt-2 mb-4 text-sm text-gray-500">For {name}. Leave out anything you did not measure.</p>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          {FIELDS.map(([field, label, example]) => (
            <Field key={field} label={label}>
              <input type="number" step="any" min="0" inputMode="decimal" placeholder={example} className={inputClass} value={form[field]}
                onChange={(event) => setForm((current) => ({ ...current, [field]: event.target.value }))} />
            </Field>
          ))}
        </div>
        <button disabled={busy} className={`${primaryButton} w-full`}>{busy ? 'Saving…' : 'Save readings'}</button>
      </form>
    </Modal>
  );
};

export default VitalsDialog;
