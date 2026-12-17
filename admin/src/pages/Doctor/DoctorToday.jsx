import { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import LabOrderDialog from '../../components/doctor/LabOrderDialog';
import LetterDialog from '../../components/doctor/LetterDialog';
import PatientFile from '../../components/doctor/PatientFile';
import PrescriptionDialog from '../../components/doctor/PrescriptionDialog';
import VitalsDialog from '../../components/VitalsDialog';
import { PageHeader, Pill, primaryButton, quietButton } from '../../components/finance/ui';
import { vitalsAlerts, vitalsText } from '../../utils/clinicCare';
import { useDoctorApi } from '../../utils/useFinanceApi';
import { minutesSince, sortQueue, VISIT_STATE, visitState } from '../../utils/queue';

const REFRESH_MS = 15000;

const DoctorToday = () => {
  const api = useDoctorApi();
  const [visits, setVisits] = useState(null);
  const [failed, setFailed] = useState('');
  const [busy, setBusy] = useState(false);
  const [fileId, setFileId] = useState('');
  const [ordering, setOrdering] = useState(null);
  const [measuring, setMeasuring] = useState(null);
  const [writing, setWriting] = useState(null);
  const [finishing, setFinishing] = useState(null);

  const load = useCallback(
    () =>
      api
        .get('/queue')
        .then((data) => {
          setVisits(data.appointments);
          setFailed('');
        })
        .catch((error) => setFailed(error.message)),
    [api]
  );

  useEffect(() => {
    load();
    const timer = setInterval(() => !document.hidden && load(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  const call = async (visit) => {
    if (busy) return;
    setBusy(true);
    try {
      const data = await api.post(`/appointments/${visit._id}/call`);
      toast.success(data.message);
    } catch (error) {
      toast.error(error.message);
    } finally {
      await load();
      setBusy(false);
    }
  };

  const ordered = sortQueue(visits || []);
  const current = ordered.filter((visit) => visitState(visit) === 'with_doctor');
  const waiting = ordered.filter((visit) => visitState(visit) === 'waiting');
  const rest = ordered.filter((visit) => visitState(visit) !== 'with_doctor');

  return (
    <main className="m-5 w-full max-w-4xl">
      <PageHeader title="Today" subtitle="Your patients in the order they arrived.">
        <button type="button" className={primaryButton} disabled={busy || waiting.length === 0} onClick={() => call(waiting[0])}>
          {waiting.length ? `Call token ${waiting[0].tokenNo}` : 'Nobody is waiting'}
        </button>
      </PageHeader>

      {failed && (
        <p className="mb-4 rounded-xl border bg-white px-5 py-3 text-sm text-red-600" role="alert">
          {failed} <button type="button" className="font-medium underline" onClick={load}>Try again</button>
        </p>
      )}

      {current.map((visit) => (
        <section key={visit._id} className="mb-5 rounded-xl border border-emerald-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-emerald-700">With you now · token {visit.tokenNo}</p>
              <h2 className="break-words text-xl font-semibold text-gray-900">{visit.userData?.name}</h2>
              <p className="mt-1 text-sm text-gray-600">{visit.reason || 'No reason given'}</p>
              {vitalsText(visit.vitals) && <p className="mt-2 text-sm text-gray-800">{vitalsText(visit.vitals)}</p>}
              {vitalsAlerts(visit.vitals, visit.userData?.dob).length > 0 && <p className="text-sm font-medium text-red-600">{vitalsAlerts(visit.vitals, visit.userData?.dob).join(', ')}</p>}
              {visit.userData?.allergies && <p className="mt-2 text-sm font-medium text-red-600">Allergies: {visit.userData.allergies}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={quietButton} onClick={() => setFileId(visit._id)}>Patient file</button>
              <button type="button" className={quietButton} onClick={() => setOrdering(visit)}>Order tests</button>
              <button type="button" className={quietButton} onClick={() => setMeasuring(visit)}>Readings</button>
              <button type="button" className={quietButton} onClick={() => setWriting(visit)}>Letter</button>
              <button type="button" className={primaryButton} onClick={() => setFinishing(visit)}>Prescribe and finish</button>
            </div>
          </div>
        </section>
      ))}

      <section className="rounded-xl border bg-white shadow-sm">
        {!visits ? (
          !failed && <p className="p-10 text-center text-sm text-gray-500">Loading today&apos;s patients…</p>
        ) : rest.length === 0 ? (
          <p className="p-10 text-center text-sm text-gray-500">{current.length ? 'No other patients today.' : 'No patients today.'}</p>
        ) : (
          <ul className="divide-y">
            {rest.map((visit) => {
              const state = visitState(visit);
              return (
                <li key={visit._id} className="flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-4">
                  <p className="w-12 text-center font-semibold text-gray-900">{state === 'waiting' ? visit.tokenNo : visit.slotTime}</p>
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="break-words font-medium text-gray-900">{visit.userData?.name}</p>
                    <p className="text-sm text-gray-500">
                      {state === 'waiting' ? `Booked for ${visit.slotTime}, waiting ${minutesSince(visit.checkedInAt)} min` : visit.reason || 'No reason given'}
                    </p>
                  </div>
                  {visit.priorityLevel === 'urgent' && <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700">Urgent</span>}
                  <Pill status={state} map={VISIT_STATE} />
                  <div className="flex flex-wrap gap-2">
                    {visit.consultationType === 'video' && visit.meetingLink && !visit.isCompleted && !visit.cancelled && (
                      <a href={visit.meetingLink} target="_blank" rel="noopener noreferrer" className={primaryButton}>Join video</a>
                    )}
                    {(state === 'booked' || state === 'late') && <button type="button" className={quietButton} onClick={() => setFinishing(visit)}>Finish</button>}
                    {!visit.cancelled && <button type="button" className={quietButton} onClick={() => setFileId(visit._id)}>File</button>}
                    {state === 'done' && <button type="button" className={quietButton} onClick={() => setWriting(visit)}>Letter</button>}
                    {state === 'waiting' && <button type="button" disabled={busy} className={quietButton} onClick={() => call(visit)}>Call in</button>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {fileId && <PatientFile appointmentId={fileId} onClose={() => setFileId('')} />}
      {ordering && <LabOrderDialog appointment={ordering} onClose={() => setOrdering(null)} />}
      {writing && <LetterDialog appointment={writing} onClose={() => setWriting(null)} />}
      {measuring && (
        <VitalsDialog
          name={measuring.userData?.name}
          vitals={measuring.vitals}
          save={(form) => api.post(`/appointments/${measuring._id}/vitals`, form)}
          onClose={() => setMeasuring(null)}
          onSaved={() => {
            setMeasuring(null);
            load();
          }}
        />
      )}
      {finishing && (
        <PrescriptionDialog
          appointment={finishing}
          onClose={() => setFinishing(null)}
          onSaved={() => {
            setFinishing(null);
            load();
          }}
        />
      )}
    </main>
  );
};

export default DoctorToday;
