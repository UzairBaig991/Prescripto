import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { Field, inputClass, Modal, primaryButton } from '../finance/ui';
import { useDoctorApi } from '../../utils/useFinanceApi';
import { formatVisitDate } from '../../utils/finance';

/** Finish a visit and write its prescription, or edit one written earlier. */
const PrescriptionDialog = ({ appointment, onClose, onSaved }) => {
  const api = useDoctorApi();
  const saved = appointment.prescription || {};
  const [diagnosis, setDiagnosis] = useState(saved.diagnosis || '');
  const [medicines, setMedicines] = useState((saved.medicines || []).join('\n'));
  const [notes, setNotes] = useState(saved.notes || '');
  const [followUpDate, setFollowUpDate] = useState(saved.followUpDate || '');
  const [busy, setBusy] = useState(false);
  const [allergies, setAllergies] = useState(appointment.userData?.allergies || '');

  // The booking holds a copy from the day it was made. An allergy added since then must show too.
  useEffect(() => {
    let active = true;
    api
      .get(`/appointments/${appointment._id}/patient`)
      .then((data) => active && setAllergies(data.patient.allergies || ''))
      .catch(() => active && toast.warn('Allergies could not be checked. Please ask the patient.'));
    return () => {
      active = false;
    };
  }, [api, appointment._id]);

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const data = await api.patch(`/appointments/${appointment._id}/complete`, {
        diagnosis,
        medicines: medicines.split('\n').map((line) => line.trim()).filter(Boolean),
        notes,
        followUpDate,
      });
      toast.success(appointment.isCompleted ? 'Prescription saved.' : 'Visit completed.');
      onSaved(data.appointment);
    } catch (error) {
      toast.error(error.message);
      setBusy(false);
    }
  };

  return (
    <Modal title="Prescription and visit summary" onClose={onClose}>
      <p className="-mt-2 mb-4 text-sm text-gray-500">
        {appointment.userData?.name} · {formatVisitDate(appointment.slotDate)} at {appointment.slotTime}
      </p>
      {allergies && <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">Allergies: {allergies}</p>}
      <form onSubmit={submit} className="space-y-4">
        <Field label="Diagnosis"><input maxLength={2000} className={inputClass} value={diagnosis} onChange={(event) => setDiagnosis(event.target.value)} /></Field>
        <Field label="Medicines, one per line">
          <textarea rows={4} className={inputClass} value={medicines} onChange={(event) => setMedicines(event.target.value)} placeholder="Paracetamol 500mg, 1 tablet twice a day after meals, 5 days" />
        </Field>
        <Field label="Advice"><textarea rows={3} maxLength={2000} className={inputClass} value={notes} onChange={(event) => setNotes(event.target.value)} /></Field>
        <Field label="Follow-up date (optional)"><input type="date" className={inputClass} value={followUpDate} onChange={(event) => setFollowUpDate(event.target.value)} /></Field>
        <button disabled={busy} className={`${primaryButton} w-full`}>{busy ? 'Saving…' : appointment.isCompleted ? 'Save prescription' : 'Save and complete visit'}</button>
      </form>
    </Modal>
  );
};

export default PrescriptionDialog;
