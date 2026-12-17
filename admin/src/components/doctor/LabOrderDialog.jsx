import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { useDoctorApi } from '../../utils/useFinanceApi';
import { formatRs } from '../../utils/finance';
import { Field, inputClass, Modal, primaryButton } from '../finance/ui';

const LabOrderDialog = ({ appointment, onClose }) => {
  const api = useDoctorApi();
  const [tests, setTests] = useState(null);
  const [chosen, setChosen] = useState([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get('/lab-tests').then((data) => setTests(data.tests)).catch((error) => {
      setTests([]);
      toast.error(error.message);
    });
  }, [api]);

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      toast.success((await api.post(`/appointments/${appointment._id}/lab-orders`, { testIds: chosen, note })).message);
      onClose();
    } catch (error) {
      toast.error(error.message);
      setBusy(false);
    }
  };
  const total = (tests || []).filter((test) => chosen.includes(test._id)).reduce((sum, test) => sum + test.price, 0);

  return (
    <Modal title="Order lab tests" onClose={onClose}>
      <p className="-mt-2 mb-4 text-sm text-gray-500">For {appointment.userData?.name}</p>
      {!tests ? (
        <p className="text-sm text-gray-500">Loading tests…</p>
      ) : tests.length === 0 ? (
        <p className="text-sm text-gray-600">The clinic has no lab tests on its price list yet. Ask the admin to add them under Price List.</p>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <ul className="max-h-64 divide-y overflow-y-auto rounded-lg border text-sm">
            {tests.map((test) => (
              <li key={test._id}>
                <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-gray-50">
                  <input type="checkbox" className="h-4 w-4" checked={chosen.includes(test._id)}
                    onChange={() => setChosen((list) => (list.includes(test._id) ? list.filter((id) => id !== test._id) : [...list, test._id]))} />
                  <span className="flex-1 text-gray-900">{test.name}</span>
                  <span className="text-gray-500">{test.price ? formatRs(test.price) : 'No charge'}</span>
                </label>
              </li>
            ))}
          </ul>
          <Field label="Note for the lab (optional)"><input maxLength={300} className={inputClass} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Fasting sample" /></Field>
          <button disabled={busy || !chosen.length} className={`${primaryButton} w-full`}>
            {busy ? 'Ordering…' : chosen.length ? `Order ${chosen.length} (${formatRs(total)})` : 'Choose a test'}
          </button>
        </form>
      )}
    </Modal>
  );
};

export default LabOrderDialog;
