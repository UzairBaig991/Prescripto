import { useEffect, useState } from 'react';
import { Modal, Pill } from '../finance/ui';
import openFile from '../../utils/openFile';
import { LAB_STATUS } from '../../utils/lab';
import { vitalsText } from '../../utils/clinicCare';
import { useDoctorApi } from '../../utils/useFinanceApi';
import { formatMoment, formatVisitDate } from '../../utils/finance';

const CATEGORY_LABELS = {
  lab_report: 'Lab report',
  scan: 'X-ray or scan',
  prescription: 'Prescription',
  discharge: 'Discharge summary',
  vaccination: 'Vaccination',
  other: 'Other',
};

const Section = ({ title, empty, children }) => (
  <section className="border-t pt-4">
    <h3 className="mb-2 font-semibold text-gray-900">{title}</h3>
    {empty ? <p className="text-gray-500">{empty}</p> : children}
  </section>
);

const reading = (vital) =>
  [
    vital.systolic && vital.diastolic && `BP ${vital.systolic}/${vital.diastolic}`,
    vital.heartRate && `Pulse ${vital.heartRate}`,
    vital.bloodSugar && `Sugar ${vital.bloodSugar} mg/dL`,
    vital.weightKg && `${vital.weightKg} kg`,
  ].filter(Boolean).join(' · ');

/** Everything a doctor needs to know about the patient in front of them. */
const PatientFile = ({ appointmentId, onClose }) => {
  const api = useDoctorApi();
  const [file, setFile] = useState(null);
  const [failed, setFailed] = useState('');

  useEffect(() => {
    let active = true;
    api
      .get(`/appointments/${appointmentId}/patient`)
      .then((data) => active && setFile(data))
      .catch((error) => active && setFailed(error.message));
    return () => {
      active = false;
    };
  }, [api, appointmentId]);

  const openRecord = (record) => openFile(() => api.blob(`/appointments/${appointmentId}/records/${record._id}/file`));

  const patient = file?.patient;
  const bookedForSomeoneElse =
    patient?.accountName && !patient.isMember && patient.accountName.trim().toLowerCase() !== patient.name.trim().toLowerCase();

  return (
    <Modal title={patient ? patient.name : 'Patient file'} onClose={onClose} wide>
      {failed ? (
        <p className="text-sm text-red-600">{failed}</p>
      ) : !file ? (
        <p className="py-8 text-center text-sm text-gray-500">Loading patient file…</p>
      ) : (
        <div className="max-h-[70vh] space-y-4 overflow-y-auto pr-1 text-sm text-gray-700">
          {bookedForSomeoneElse && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-800" role="alert">
              Booked from {patient.accountName}&apos;s account. The details below may belong to {patient.accountName}, not {patient.name}. Please confirm with the patient.
            </p>
          )}
          {patient.isMember && <p className="text-gray-500">Family member of {patient.accountName}</p>}
          <p className={`rounded-lg px-3 py-2 font-medium ${patient.allergies ? 'bg-red-50 text-red-700' : 'bg-gray-100 text-gray-700'}`}>
            {patient.allergies ? `Allergies: ${patient.allergies}` : 'No allergies on file'}
          </p>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
            {[
              ['Phone', patient.phone],
              ['Gender', patient.gender],
              ['Date of birth', patient.dob && formatVisitDate(patient.dob)],
              ['Blood group', patient.bloodGroup],
              ['Long-term conditions', patient.chronicConditions],
              ['Emergency contact', [patient.emergencyContact?.name, patient.emergencyContact?.phone].filter(Boolean).join(', ')],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-gray-500">{label}</dt>
                <dd className="break-words font-medium text-gray-900">{value || 'Not given'}</dd>
              </div>
            ))}
          </dl>
          <Section title="Today's visit" empty={!file.visit.reason && !file.visit.currentMedications && !vitalsText(file.visit.vitals) && 'No reason given.'}>
            {file.visit.reason && <p>{file.visit.reason}</p>}
            {vitalsText(file.visit.vitals) && <p className="mt-1">{vitalsText(file.visit.vitals)}</p>}
            {file.visit.currentMedications && <p className="mt-1">Says they take: {file.visit.currentMedications}</p>}
          </Section>
          <Section title="Past visits here" empty={!file.history.length && 'This is their first visit.'}>
            <ul className="space-y-3">
              {file.history.map((visit) => (
                <li key={visit._id}>
                  <p className="font-medium text-gray-900">{formatVisitDate(visit.slotDate)} · {visit.doctorName}{visit.speciality && `, ${visit.speciality}`}</p>
                  {vitalsText(visit.vitals) && <p className="text-gray-500">{vitalsText(visit.vitals)}</p>}
                  <p>{visit.prescription?.diagnosis || visit.reason || 'No notes recorded.'}</p>
                  {visit.prescription?.medicines?.length > 0 && (
                    <ul className="ml-5 list-disc">{visit.prescription.medicines.map((line, index) => <li key={index}>{line}</li>)}</ul>
                  )}
                  {visit.prescription?.notes && <p className="text-gray-500">{visit.prescription.notes}</p>}
                </li>
              ))}
            </ul>
          </Section>
          <Section title="Lab tests" empty={!file.labOrders.length && 'None ordered.'}>
            <ul className="divide-y rounded-lg border">
              {file.labOrders.map((order) => (
                <li key={order._id} className="px-3 py-2">
                  <span className="flex items-center justify-between gap-3">
                    <span className="font-medium text-gray-900">{order.testName}</span>
                    {order.status === 'ready' && order.abnormal ? <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700">Abnormal</span> : <Pill status={order.status} map={LAB_STATUS} />}
                  </span>
                  <span className="block text-gray-500">{formatMoment(order.readyAt || order.createdAt)} · {order.doctorName}</span>
                  {order.resultText && <span className="mt-1 block whitespace-pre-line">{order.resultText}</span>}
                </li>
              ))}
            </ul>
          </Section>
          <Section title="Reports and scans" empty={!file.records.length && 'None yet.'}>
            <ul className="divide-y rounded-lg border">
              {file.records.map((record) => (
                <li key={record._id} className="flex items-center justify-between gap-3 px-3 py-2">
                  <span className="min-w-0 break-words">
                    <span className="font-medium text-gray-900">{record.title}</span>
                    <span className="block text-gray-500">{CATEGORY_LABELS[record.category]} · {record.recordDate ? formatVisitDate(record.recordDate) : formatMoment(record.createdAt)}</span>
                  </span>
                  <button type="button" onClick={() => openRecord(record)} className="font-medium text-primary hover:underline">Open</button>
                </li>
              ))}
            </ul>
          </Section>
          <Section title="Medicines they track" empty={!file.medications.length && 'None listed.'}>
            <ul className="ml-5 list-disc">
              {file.medications.map((medicine) => <li key={medicine._id}>{[medicine.name, medicine.dosage, medicine.frequency].filter(Boolean).join(', ')}</li>)}
            </ul>
          </Section>
          <Section title="Home readings" empty={!file.vitals.length && 'None recorded.'}>
            <ul className="space-y-1">
              {file.vitals.map((vital) => <li key={vital._id}><span className="text-gray-500">{formatMoment(vital.recordedAt)}</span> · {reading(vital)}</li>)}
            </ul>
          </Section>
        </div>
      )}
    </Modal>
  );
};

export default PatientFile;
