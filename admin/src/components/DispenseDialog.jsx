import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import AllergyWarning from './AllergyWarning';
import { inputClass, Modal, primaryButton } from './finance/ui';
import { suggestMedicine } from '../utils/clinicCare';
import { formatRs, newRequestId } from '../utils/finance';

/** Turn a prescription into medicines from the shelf. Quantities are always typed by a person. */
const DispenseDialog = ({ api, prescription, onClose, onDone }) => {
  const [medicines, setMedicines] = useState(null);
  const [rows, setRows] = useState([]);
  const [clashes, setClashes] = useState([]);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [requestId] = useState(newRequestId);

  useEffect(() => {
    api.get('/medicines', { active: 1 }).then((data) => {
      setMedicines(data.medicines);
      const ids = prescription.medicines.map((line) => suggestMedicine(line, data.medicines)?._id).filter(Boolean);
      setRows([...new Set(ids)].map((medicineId) => ({ medicineId, quantity: '' })));
    }).catch((error) => {
      setMedicines([]);
      toast.error(error.message);
    });
  }, [api, prescription]);

  const update = (next) => {
    setRows(next);
    // A warning belongs to the medicines it was given for.
    setClashes([]);
    setConfirmed(false);
  };
  const byId = (id) => medicines.find((medicine) => medicine._id === id);
  const total = rows.reduce((sum, row) => sum + (byId(row.medicineId)?.price || 0) * (Number(row.quantity) || 0), 0);
  const left = (medicines || []).filter((medicine) => !rows.some((row) => row.medicineId === medicine._id));

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      toast.success((await api.post(`/prescriptions/${prescription._id}/dispense`, { requestId, items: rows, allergyConfirmed: confirmed })).message);
      onDone();
    } catch (error) {
      if (error.data?.clashes) setClashes(error.data.clashes);
      else toast.error(error.message);
      setBusy(false);
    }
  };

  return (
    <Modal title="Give medicines" onClose={onClose} wide>
      <p className="-mt-2 mb-3 text-sm text-gray-500">{prescription.patientName} · {prescription.doctorName}</p>
      {prescription.allergies && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">Allergies: {prescription.allergies}</p>}
      <div className="mb-4 rounded-lg bg-gray-50 px-4 py-3 text-sm text-gray-800">
        <p className="mb-1 font-medium">Prescribed</p>
        <ul className="ml-5 list-disc">{prescription.medicines.map((line, index) => <li key={index}>{line}</li>)}</ul>
      </div>
      {!medicines ? (
        <p className="py-6 text-center text-sm text-gray-500">Loading stock…</p>
      ) : medicines.length === 0 ? (
        <p className="text-sm text-gray-600">There are no medicines in stock yet. Add them under Medicine Stock first.</p>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <ul className="divide-y rounded-lg border text-sm">
            {rows.map((row) => {
              const medicine = byId(row.medicineId);
              return (
                <li key={row.medicineId} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                  <span className="min-w-0 flex-1 basis-44">
                    <span className="block break-words font-medium text-gray-900">{medicine.name}</span>
                    <span className={medicine.stock ? 'text-gray-500' : 'text-red-600'}>{medicine.stock ? `${medicine.stock} in stock` : 'Out of stock'} · {formatRs(medicine.price)} a {medicine.unit}</span>
                  </span>
                  <input type="number" required min="1" max={medicine.stock} step="1" aria-label={`Quantity of ${medicine.name}`} placeholder="Qty" className={`${inputClass} !w-24`} value={row.quantity}
                    onChange={(event) => setRows(rows.map((item) => (item === row ? { ...row, quantity: event.target.value } : item)))} />
                  <span className="w-20 text-right font-medium text-gray-900">{formatRs(medicine.price * (Number(row.quantity) || 0))}</span>
                  <button type="button" aria-label={`Remove ${medicine.name}`} className="text-gray-500 hover:text-red-600" onClick={() => update(rows.filter((item) => item !== row))}>✕</button>
                </li>
              );
            })}
            {left.length > 0 && (
              <li className="px-3 py-2.5">
                <select aria-label="Add a medicine" className={inputClass} value="" onChange={(event) => update([...rows, { medicineId: event.target.value, quantity: '' }])}>
                  <option value="">Add a medicine…</option>
                  {left.map((medicine) => <option key={medicine._id} value={medicine._id} disabled={!medicine.stock}>{medicine.name} ({medicine.stock || 'none'} in stock)</option>)}
                </select>
              </li>
            )}
          </ul>
          {clashes.length > 0 && <AllergyWarning clashes={clashes} confirmed={confirmed} onConfirm={setConfirmed} />}
          <button disabled={busy || !rows.length || (clashes.length > 0 && !confirmed)} className={`${primaryButton} w-full`}>
            {busy ? 'Saving…' : `Give and add ${formatRs(total)} to the bill`}
          </button>
        </form>
      )}
    </Modal>
  );
};

export default DispenseDialog;
