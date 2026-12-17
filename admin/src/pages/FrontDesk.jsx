import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { Field, inputClass, Modal, PageHeader, Pill, primaryButton, quietButton } from '../components/finance/ui';
import VitalsDialog from '../components/VitalsDialog';
import { AdminContext } from '../context/AdminContext';
import { vitalsText } from '../utils/clinicCare';
import { useStaffApi } from '../utils/useFinanceApi';
import { BILL_STATUS, dateKey, formatRs } from '../utils/finance';
import { countStates, minutesSince, sortQueue, VISIT_STATE, visitState } from '../utils/queue';

const REFRESH_MS = 20000;
const smallButton = 'rounded-lg px-3 py-1.5 text-xs font-medium disabled:opacity-50';

const BookingDialog = ({ api, doctors, onClose, onBooked }) => {
  const today = dateKey(new Date());
  const lastDay = dateKey(new Date(Date.now() + 6 * 86400000));
  const open = doctors.filter((doctor) => doctor.available);
  const [docId, setDocId] = useState(open[0]?._id || '');
  const [date, setDate] = useState(today);
  const [slots, setSlots] = useState(null);
  const [slotTime, setSlotTime] = useState('');
  const [source, setSource] = useState('walk_in');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [reason, setReason] = useState('');
  const [account, setAccount] = useState(null);
  const [memberId, setMemberId] = useState('');
  const [matches, setMatches] = useState([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!docId || !date) return undefined;
    let active = true;
    setSlots(null);
    setSlotTime('');
    api
      .get(`/doctors/${docId}/slots`, { date })
      .then((data) => {
        if (!active) return;
        setSlots(data.slots);
        setSlotTime(data.slots[0] || '');
      })
      .catch((error) => {
        if (!active) return;
        setSlots([]);
        toast.error(error.message);
      });
    return () => {
      active = false;
    };
  }, [api, date, docId]);

  // Offer an existing account so the visit lands in the patient's own history.
  const lookup = account ? '' : phone.trim().length >= 4 ? phone.trim() : name.trim();
  useEffect(() => {
    if (lookup.length < 3) {
      setMatches([]);
      return undefined;
    }
    let active = true;
    const timer = setTimeout(() => {
      api.get('/patients', { q: lookup }).then((data) => active && setMatches(data.patients)).catch(() => {});
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [api, lookup]);

  const submit = async (event) => {
    event.preventDefault();
    if (busy || !slotTime) return;
    setBusy(true);
    try {
      const data = await api.post('/bookings', {
        docId,
        slotDate: date,
        slotTime,
        source,
        reason,
        checkIn: source === 'walk_in' && date === today,
        ...(account ? { patientId: account._id, memberId } : { name, phone }),
      });
      toast.success(data.message);
      onBooked();
    } catch (error) {
      toast.error(error.message);
      // Someone may have just taken this time.
      api.get(`/doctors/${docId}/slots`, { date }).then((data) => {
        setSlots(data.slots);
        setSlotTime((current) => (data.slots.includes(current) ? current : ''));
      }).catch(() => {});
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="New visit" onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-4">
        <div className="flex gap-2">
          {[['walk_in', 'Walk-in'], ['phone', 'Phone call']].map(([key, label]) => (
            <button key={key} type="button" aria-pressed={source === key} onClick={() => setSource(key)}
              className={`rounded-full px-4 py-1.5 text-sm font-medium ${source === key ? 'bg-primary text-white' : 'border border-gray-300 text-gray-700'}`}>
              {label}
            </button>
          ))}
        </div>

        {account ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-gray-50 px-4 py-3 text-sm">
            <div>
              <p className="font-medium text-gray-900">{account.name}</p>
              <p className="text-gray-500">{account.phone || account.email} · has an account</p>
            </div>
            {account.family?.length > 0 && (
              <select aria-label="Who is the visit for?" className={`${inputClass} !w-auto`} value={memberId} onChange={(event) => setMemberId(event.target.value)}>
                <option value="">For {account.name}</option>
                {account.family.map((member) => <option key={member._id} value={member._id}>For {member.name} ({member.relation})</option>)}
              </select>
            )}
            <button type="button" className={quietButton} onClick={() => { setAccount(null); setMemberId(''); }}>Change</button>
          </div>
        ) : (
          <div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Patient name"><input required minLength={2} maxLength={100} autoComplete="off" className={inputClass} value={name} onChange={(event) => setName(event.target.value)} /></Field>
              <Field label="Phone"><input required type="tel" autoComplete="off" placeholder="03001234567" className={inputClass} value={phone} onChange={(event) => setPhone(event.target.value)} /></Field>
            </div>
            {matches.length > 0 && (
              <div className="mt-3 text-sm">
                <p className="mb-1 text-gray-500">Already registered? Choose them to keep one history.</p>
                <ul className="divide-y rounded-lg border">
                  {matches.slice(0, 4).map((person) => (
                    <li key={person._id}>
                      <button type="button" onClick={() => setAccount(person)} className="flex w-full flex-wrap justify-between gap-2 px-3 py-2 text-left hover:bg-gray-50">
                        <span className="font-medium text-gray-900">{person.name}</span>
                        <span className="text-gray-500">{person.phone || person.email}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Doctor">
            <select required className={inputClass} value={docId} onChange={(event) => setDocId(event.target.value)}>
              {open.map((doctor) => <option key={doctor._id} value={doctor._id}>{doctor.name} · {doctor.speciality} · {formatRs(doctor.fees)}</option>)}
            </select>
          </Field>
          <Field label="Date"><input required type="date" min={today} max={lastDay} className={inputClass} value={date} onChange={(event) => setDate(event.target.value)} /></Field>
        </div>

        <fieldset>
          <legend className="mb-2 text-sm font-medium text-gray-700">Time</legend>
          {slots === null ? (
            <p className="text-sm text-gray-500">Loading times…</p>
          ) : slots.length === 0 ? (
            <p className="text-sm text-amber-700">No free times on this day. Choose another day or doctor.</p>
          ) : (
            <div className="flex max-h-36 flex-wrap gap-2 overflow-y-auto">
              {slots.map((time) => (
                <button key={time} type="button" aria-pressed={slotTime === time} onClick={() => setSlotTime(time)}
                  className={`rounded-full border px-3 py-1.5 text-sm ${slotTime === time ? 'border-primary bg-primary text-white' : 'border-gray-300 text-gray-700 hover:border-primary'}`}>
                  {time}
                </button>
              ))}
            </div>
          )}
        </fieldset>

        <Field label="Reason (optional)"><input maxLength={500} className={inputClass} value={reason} onChange={(event) => setReason(event.target.value)} /></Field>
        <button disabled={busy || !slotTime} className={`${primaryButton} w-full`}>
          {busy ? 'Booking…' : source === 'walk_in' && date === today ? 'Book and check in' : 'Book visit'}
        </button>
      </form>
    </Modal>
  );
};

const FrontDesk = () => {
  const { canTakeReadings, canUseDesk } = useContext(AdminContext);
  const [measuring, setMeasuring] = useState(null);
  const api = useStaffApi('frontdesk');
  const [doctors, setDoctors] = useState([]);
  const [docId, setDocId] = useState('');
  const [search, setSearch] = useState('');
  const [visits, setVisits] = useState(null);
  const [failed, setFailed] = useState('');
  const [booking, setBooking] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [missId, setMissId] = useState('');

  const load = useCallback(
    () =>
      api
        .get('/queue')
        .then((data) => {
          setVisits(data.visits);
          setFailed('');
        })
        .catch((error) => setFailed(error.message)),
    [api]
  );

  useEffect(() => {
    api.get('/doctors').then((data) => setDoctors(data.doctors)).catch((error) => toast.error(error.message));
  }, [api]);

  useEffect(() => {
    load();
    const timer = setInterval(() => !document.hidden && load(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  const act = async (visit, action) => {
    setBusyId(visit._id);
    try {
      const data = await api.post(`/visits/${visit._id}/${action}`);
      setVisits((list) => list.map((row) => (row._id === visit._id ? data.visit : row)));
      toast.success(data.message);
    } catch (error) {
      toast.error(error.message);
      load();
    } finally {
      setBusyId('');
      setMissId('');
    }
  };

  const ofDoctor = useMemo(() => (visits || []).filter((visit) => !docId || visit.docId === docId), [docId, visits]);
  const counts = countStates(ofDoctor);
  const shown = useMemo(() => {
    const query = search.trim().toLowerCase();
    return sortQueue(ofDoctor.filter((visit) => !query || [visit.patientName, visit.patientPhone, visit.bookingRef].some((value) => value.toLowerCase().includes(query))));
  }, [ofDoctor, search]);

  return (
    <main className="m-5 w-full max-w-6xl">
      <PageHeader title="Front Desk" subtitle="Today's patients: book, check in and call the next one.">
        <div className="flex flex-wrap gap-2">
          <Link to="/waiting-room" className={quietButton}>Waiting-room screen</Link>
          <button type="button" className={primaryButton} onClick={() => setBooking(true)} disabled={!doctors.some((doctor) => doctor.available)}>New visit</button>
        </div>
      </PageHeader>

      <dl className="mb-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          ['Still to come', (counts.booked || 0) + (counts.late || 0)],
          ['Waiting', counts.waiting || 0],
          ['With doctor', counts.with_doctor || 0],
          ['Done', counts.done || 0],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border bg-white p-4 shadow-sm">
            <dt className="text-sm text-gray-500">{label}</dt>
            <dd className="text-2xl font-semibold text-gray-900">{visits ? value : '—'}</dd>
          </div>
        ))}
      </dl>

      <section className="rounded-xl border bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b p-4 sm:flex-row">
          <input type="search" aria-label="Search today's patients" placeholder="Patient, phone or booking ref" className={`${inputClass} sm:max-w-xs`} value={search} onChange={(event) => setSearch(event.target.value)} />
          <select aria-label="Doctor" className={`${inputClass} sm:max-w-xs`} value={docId} onChange={(event) => setDocId(event.target.value)}>
            <option value="">All doctors</option>
            {doctors.map((doctor) => <option key={doctor._id} value={doctor._id}>{doctor.name}</option>)}
          </select>
        </div>
        {failed && (
          <p className="border-b px-5 py-3 text-sm text-red-600" role="alert">
            {failed} <button type="button" className="font-medium underline" onClick={load}>Try again</button>
          </p>
        )}
        {!visits ? (
          !failed && <p className="p-10 text-center text-sm text-gray-500">Loading today&apos;s visits…</p>
        ) : shown.length === 0 ? (
          <p className="p-10 text-center text-sm text-gray-500">{visits.length ? 'No patients match.' : 'Nobody is booked for today yet.'}</p>
        ) : (
          <ul className="divide-y">
            {shown.map((visit) => {
              const state = visitState(visit);
              const busy = busyId === visit._id;
              return (
                <li key={visit._id} className="flex flex-wrap items-center gap-x-5 gap-y-3 px-5 py-4">
                  <div className="w-14 shrink-0 text-center">
                    {visit.tokenNo ? (
                      <>
                        <p className="text-xs text-gray-500">Token</p>
                        <p className="text-2xl font-semibold leading-tight text-gray-900">{visit.tokenNo}</p>
                      </>
                    ) : (
                      <p className="text-sm font-medium text-gray-700">{visit.slotTime}</p>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 basis-52">
                    <p className="break-words font-medium text-gray-900">{visit.patientName}</p>
                    <p className="text-sm text-gray-500">{visit.doctorName} · {visit.slotTime}{visit.patientPhone && ` · ${visit.patientPhone}`}</p>
                    {vitalsText(visit.vitals) && <p className="text-sm text-gray-700">{vitalsText(visit.vitals)}</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Pill status={state} map={VISIT_STATE} />
                    {state === 'waiting' && <span className="text-xs text-gray-500">{minutesSince(visit.checkedInAt)} min</span>}
                    {visit.priorityLevel === 'urgent' && <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700">Urgent</span>}
                    {visit.consultationType === 'video' && <span className="rounded-full bg-purple-50 px-2.5 py-0.5 text-xs font-medium text-purple-700">Video</span>}
                    <Pill status={visit.billing.status} map={BILL_STATUS} />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {(state === 'booked' || state === 'late') && missId !== visit._id && (
                      <button type="button" disabled={busy} className={`${smallButton} bg-primary text-white`} onClick={() => act(visit, 'check-in')}>Check in</button>
                    )}
                    {state === 'late' &&
                      (missId === visit._id ? (
                        <>
                          <button type="button" disabled={busy} className={`${smallButton} bg-red-600 text-white`} onClick={() => act(visit, 'no-show')}>Confirm missed</button>
                          <button type="button" className={`${smallButton} border text-gray-600`} onClick={() => setMissId('')}>Back</button>
                        </>
                      ) : (
                        <button type="button" className={`${smallButton} border border-gray-300 text-gray-700 hover:bg-gray-50`} onClick={() => setMissId(visit._id)}>Missed</button>
                      ))}
                    {state === 'waiting' && (
                      <button type="button" disabled={busy} className={`${smallButton} bg-primary text-white`} onClick={() => act(visit, 'call')}>Call in</button>
                    )}
                    {canTakeReadings && (state === 'waiting' || state === 'with_doctor') && (
                      <button type="button" className={`${smallButton} border border-gray-300 text-gray-700 hover:bg-gray-50`} onClick={() => setMeasuring(visit)}>Readings</button>
                    )}
                    {canUseDesk && visit.billing.balance > 0 && (
                      <Link to={`/cash-desk?visit=${visit._id}`} className={`${smallButton} border border-emerald-200 text-emerald-700 hover:bg-emerald-50`}>Take {formatRs(visit.billing.balance)}</Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {measuring && (
        <VitalsDialog
          name={measuring.patientName}
          vitals={measuring.vitals}
          save={(form) => api.post(`/visits/${measuring._id}/vitals`, form)}
          onClose={() => setMeasuring(null)}
          onSaved={(data) => {
            setVisits((list) => list.map((row) => (row._id === data.visit._id ? data.visit : row)));
            setMeasuring(null);
          }}
        />
      )}
      {booking && (
        <BookingDialog api={api} doctors={doctors} onClose={() => setBooking(false)} onBooked={() => { setBooking(false); load(); }} />
      )}
    </main>
  );
};

export default FrontDesk;
