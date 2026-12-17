import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import AllergyWarning from '../AllergyWarning';
import { Field, inputClass, Modal, primaryButton, quietButton } from '../finance/ui';
import { useDoctorApi } from '../../utils/useFinanceApi';
import { formatVisitDate } from '../../utils/finance';

const toLines = (text) => text.split('\n').map((line) => line.trim()).filter(Boolean);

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
  const [clashes, setClashes] = useState([]);
  const [confirmed, setConfirmed] = useState(false);
  const [templates, setTemplates] = useState([]);
  const [templateId, setTemplateId] = useState('');
  const [templateName, setTemplateName] = useState(null);

  // The booking holds a copy from the day it was made. An allergy added since then must show too.
  useEffect(() => {
    let active = true;
    api
      .get(`/appointments/${appointment._id}/patient`)
      .then((data) => active && setAllergies(data.patient.allergies || ''))
      .catch(() => active && toast.warn('Allergies could not be checked. Please ask the patient.'));
    api.get('/rx-templates').then((data) => active && setTemplates(data.templates)).catch(() => {});
    return () => {
      active = false;
    };
  }, [api, appointment._id]);

  const changeMedicines = (value) => {
    setMedicines(value);
    // A warning belongs to the medicines it was given for.
    setClashes([]);
    setConfirmed(false);
  };

  const chosen = templates.find((template) => template._id === templateId);
  const applyTemplate = () => {
    if (chosen.diagnosis && !diagnosis) setDiagnosis(chosen.diagnosis);
    // Added to what is already written, never in place of it.
    const lines = toLines(medicines);
    changeMedicines([...lines, ...chosen.medicines.filter((line) => !lines.includes(line))].join('\n'));
    if (chosen.notes && !notes.includes(chosen.notes)) setNotes([notes, chosen.notes].filter(Boolean).join('\n'));
  };
  const saveTemplate = async () => {
    try {
      const data = await api.post('/rx-templates', { name: templateName, diagnosis, medicines: toLines(medicines), notes });
      setTemplates((list) => [...list.filter((row) => row._id !== data.template._id), data.template].sort((a, b) => a.name.localeCompare(b.name)));
      setTemplateId(data.template._id);
      setTemplateName(null);
      toast.success(data.message);
    } catch (error) {
      toast.error(error.message);
    }
  };
  const deleteTemplate = async () => {
    try {
      toast.success((await api.remove(`/rx-templates/${templateId}`)).message);
      setTemplates((list) => list.filter((row) => row._id !== templateId));
      setTemplateId('');
    } catch (error) {
      toast.error(error.message);
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const data = await api.patch(`/appointments/${appointment._id}/complete`, {
        diagnosis,
        medicines: toLines(medicines),
        notes,
        followUpDate,
        allergyConfirmed: confirmed,
      });
      toast.success(appointment.isCompleted ? 'Prescription saved.' : 'Visit completed.');
      onSaved(data.appointment);
    } catch (error) {
      if (error.data?.clashes) setClashes(error.data.clashes);
      else toast.error(error.message);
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
        {templates.length > 0 && (
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-40 flex-1">
              <Field label="Saved template">
                <select className={inputClass} value={templateId} onChange={(event) => setTemplateId(event.target.value)}>
                  <option value="">Choose…</option>
                  {templates.map((template) => <option key={template._id} value={template._id}>{template.name}</option>)}
                </select>
              </Field>
            </div>
            {chosen && <button type="button" className={quietButton} onClick={applyTemplate}>Use</button>}
            {chosen && <button type="button" className="px-2 py-2 text-sm text-red-600 hover:underline" onClick={deleteTemplate}>Delete</button>}
          </div>
        )}
        <Field label="Diagnosis"><input maxLength={2000} className={inputClass} value={diagnosis} onChange={(event) => setDiagnosis(event.target.value)} /></Field>
        <Field label="Medicines, one per line">
          <textarea rows={4} className={inputClass} value={medicines} onChange={(event) => changeMedicines(event.target.value)} placeholder="Paracetamol 500mg, 1 tablet twice a day after meals, 5 days" />
        </Field>
        <Field label="Advice"><textarea rows={3} maxLength={2000} className={inputClass} value={notes} onChange={(event) => setNotes(event.target.value)} /></Field>
        {templateName === null ? (
          <button type="button" className="text-sm font-medium text-primary hover:underline disabled:opacity-50" disabled={!medicines.trim() && !notes.trim()} onClick={() => setTemplateName(chosen?.name || diagnosis.slice(0, 60))}>
            Save this as a template
          </button>
        ) : (
          <div className="flex flex-wrap gap-2">
            <input autoFocus aria-label="Template name" placeholder="Template name" maxLength={60} className={`${inputClass} !w-auto min-w-40 flex-1`} value={templateName}
              onChange={(event) => setTemplateName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return;
                event.preventDefault();
                saveTemplate();
              }} />
            <button type="button" className={quietButton} onClick={saveTemplate}>Save template</button>
            <button type="button" className="px-2 text-sm text-gray-600 hover:underline" onClick={() => setTemplateName(null)}>Cancel</button>
          </div>
        )}
        <Field label="Follow-up date (optional)"><input type="date" className={inputClass} value={followUpDate} onChange={(event) => setFollowUpDate(event.target.value)} /></Field>
        {clashes.length > 0 && <AllergyWarning clashes={clashes} confirmed={confirmed} onConfirm={setConfirmed} />}
        <button disabled={busy || (clashes.length > 0 && !confirmed)} className={`${primaryButton} w-full`}>{busy ? 'Saving…' : appointment.isCompleted ? 'Save prescription' : 'Save and complete visit'}</button>
      </form>
    </Modal>
  );
};

export default PrescriptionDialog;
