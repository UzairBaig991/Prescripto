import { useContext, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { AppContext } from '../Context/AppContext';
import { buildWhatsAppUrl } from '../utils/whatsapp';
import CountUp from '../components/CountUp';
import HeartbeatLine from '../components/HeartbeatLine';

const getTodayKey = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
};

const PatientDashboard = () => {
  const { token, backendUrl, userProfile, favorites } = useContext(AppContext);
  const navigate = useNavigate();

  const [appointments, setAppointments] = useState([]);
  const [vitals, setVitals] = useState([]);
  const [medications, setMedications] = useState([]);
  const [loading, setLoading] = useState(true);

  // Add medication form
  const [medName, setMedName] = useState('');
  const [medDosage, setMedDosage] = useState('');
  const [medFrequency, setMedFrequency] = useState('Once daily');
  const [addingMed, setAddingMed] = useState(false);

  const todayKey = getTodayKey();

  useEffect(() => {
    if (!token) {
      navigate('/login');
      return;
    }

    let active = true;
    setLoading(true);
    const headers = { Authorization: `Bearer ${token}` };

    Promise.all([
      axios.get(`${backendUrl}/api/user/my-appointments`, { headers }),
      axios.get(`${backendUrl}/api/user/vitals`, { headers }),
      axios.get(`${backendUrl}/api/user/medications`, { headers }),
    ])
      .then(([apptsRes, vitalsRes, medsRes]) => {
        if (!active) return;
        if (apptsRes.data.success) setAppointments(apptsRes.data.appointments || []);
        if (vitalsRes.data.success) setVitals(vitalsRes.data.vitals || []);
        if (medsRes.data.success) setMedications(medsRes.data.medications || []);
      })
      .catch(() => {
        if (active) toast.error('Unable to load health dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [backendUrl, navigate, token]);

  const healthReadiness = useMemo(() => {
    const checks = [
      Boolean(userProfile?.phone && userProfile.phone !== '0000000000'),
      Boolean(userProfile?.dob && userProfile.dob !== 'Not Selected'),
      Boolean(userProfile?.bloodGroup),
      Boolean(userProfile?.emergencyContact?.phone),
      vitals.length > 0,
    ];
    const score = Math.round((checks.filter(Boolean).length / checks.length) * 100);
    return score;
  }, [userProfile, vitals.length]);

  const stats = useMemo(() => {
    const upcoming = appointments.filter((a) => !a.cancelled && !a.isCompleted).length;
    const completed = appointments.filter((a) => a.isCompleted).length;
    const prescriptions = appointments.filter(
      (a) => a.prescription?.diagnosis || a.prescription?.medicines?.length || a.prescription?.notes
    ).length;
    const takenToday = medications.filter((m) => (m.takenDates || []).includes(todayKey)).length;
    return { upcoming, completed, prescriptions, takenToday };
  }, [appointments, medications, todayKey]);

  const timeline = useMemo(() => {
    const items = [];
    for (const appt of appointments.slice(0, 6)) {
      items.push({
        id: `appt-${appt._id}`,
        date: appt.date || Date.now(),
        tag: appt.noShow ? 'Missed Visit' : appt.cancelled ? 'Cancelled' : appt.isCompleted ? 'Completed Visit' : 'Upcoming Visit',
        title: `${appt.docData?.name || 'Doctor'} (${appt.docData?.speciality || ''})`,
        detail: `${appt.slotDate} at ${appt.slotTime}${appt.bookingRef ? ` · ${appt.bookingRef}` : ''}`,
      });
    }
    for (const v of vitals.slice(0, 4)) {
      items.push({
        id: `vital-${v._id}`,
        date: new Date(v.recordedAt || v.createdAt).getTime(),
        tag: 'Vitals Logged',
        title:
          v.systolic && v.diastolic
            ? `BP ${v.systolic}/${v.diastolic} mmHg${v.heartRate ? ` · HR ${v.heartRate} bpm` : ''}`
            : `Health metric recorded`,
        detail: [v.bloodSugar ? `Sugar ${v.bloodSugar} mg/dL` : null, v.weightKg ? `${v.weightKg} kg` : null]
          .filter(Boolean)
          .join(' · ') || 'Saved in Vitals Log',
      });
    }
    return items.sort((a, b) => b.date - a.date).slice(0, 8);
  }, [appointments, vitals]);

  const handleAddMed = async (event) => {
    event.preventDefault();
    if (!medName.trim()) return;
    setAddingMed(true);
    try {
      const { data } = await axios.post(
        `${backendUrl}/api/user/medications`,
        { name: medName, dosage: medDosage, frequency: medFrequency },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (data.success && data.medication) {
        setMedications((prev) => [data.medication, ...prev]);
        setMedName('');
        setMedDosage('');
        toast.success('Medication added to your daily tracker.');
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to add medication.');
    } finally {
      setAddingMed(false);
    }
  };

  const toggleTakenToday = async (medId) => {
    try {
      const { data } = await axios.patch(
        `${backendUrl}/api/user/medications/${medId}/toggle-today`,
        { date: todayKey },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (data.success && data.medication) {
        setMedications((prev) => prev.map((m) => (m._id === medId ? data.medication : m)));
      }
    } catch {
      toast.error('Unable to update dose status.');
    }
  };

  const deleteMed = async (medId) => {
    try {
      const { data } = await axios.delete(`${backendUrl}/api/user/medications/${medId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (data.success) {
        setMedications((prev) => prev.filter((m) => m._id !== medId));
        toast.success('Medication removed.');
      }
    } catch {
      toast.error('Unable to remove medication.');
    }
  };

  const emergencyIdWhatsAppUrl = buildWhatsAppUrl(
    [
      '*EMERGENCY MEDICAL ID — PRESCRIPTO*',
      `Name: ${userProfile?.name || 'Patient'}`,
      `Blood Group: ${userProfile?.bloodGroup || 'Not specified'}`,
      `Allergies: ${userProfile?.allergies || 'None listed'}`,
      `Conditions: ${userProfile?.chronicConditions || 'None listed'}`,
      userProfile?.emergencyContact?.phone
        ? `Emergency Contact: ${userProfile.emergencyContact.name || 'ICE'} (${userProfile.emergencyContact.phone})`
        : null,
    ]
      .filter(Boolean)
      .join('\n')
  );

  const adherencePct = medications.length
    ? Math.round((stats.takenToday / medications.length) * 100)
    : 0;

  return (
    <section className="py-8 space-y-8">
      {/* Header Banner */}
      <div className="fx-hero flex flex-col gap-4 overflow-hidden rounded-3xl bg-gradient-to-r from-[#4b5bff] via-primary to-[#7859ff] p-6 sm:p-8 text-white sm:flex-row sm:items-center sm:justify-between">
        <HeartbeatLine className="bottom-2 -z-10 h-20" />
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-100">
            Personal Health Hub
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-semibold">
            Welcome back, {userProfile?.name || 'Patient'}
          </h1>
          <p className="mt-1 text-sm text-indigo-100">
            Track medications, view your medical timeline, and keep your Emergency ID ready.
          </p>
        </div>
        <div className="rounded-xl bg-white/15 backdrop-blur px-5 py-3 text-center">
          <p className="text-xs text-indigo-100">Health Profile Readiness</p>
          <p className="text-2xl font-bold"><CountUp value={healthReadiness} />%</p>
          {healthReadiness < 100 && (
            <button
              type="button"
              onClick={() => navigate('/my-profile')}
              className="mt-1 text-xs underline text-white/90 hover:text-white"
            >
              Complete profile
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="fx-stagger grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: 'Upcoming Visits', value: stats.upcoming, onClick: () => navigate('/my-appointment') },
          { label: 'Digital Prescriptions', value: stats.prescriptions, onClick: () => navigate('/my-appointment') },
          { label: 'Saved Specialists', value: favorites.length, onClick: () => navigate('/saved-doctors') },
          { label: 'Vitals Readings', value: vitals.length, onClick: () => navigate('/health-tools') },
        ].map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={card.onClick}
            className="fx-card rounded-2xl border border-gray-200 bg-white p-5 text-left shadow-sm"
          >
            <p className="text-xs font-medium uppercase tracking-wide text-gray-500">{card.label}</p>
            <p className="mt-2 text-3xl font-semibold text-gray-900"><CountUp value={card.value} /></p>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="h-64 rounded-2xl border bg-gray-100 animate-pulse" />
          <div className="h-64 rounded-2xl border bg-gray-100 animate-pulse" />
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Daily Medication & Pill Tracker */}
          <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">Daily Medication Tracker</h2>
                  <p className="text-xs text-gray-500">Check off today’s doses ({todayKey}).</p>
                </div>
                {medications.length > 0 && (
                  <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                    {stats.takenToday}/{medications.length} today ({adherencePct}%)
                  </span>
                )}
              </div>

              {medications.length > 0 && (
                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-gray-100">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all duration-700"
                    style={{ width: `${adherencePct}%` }}
                  />
                </div>
              )}

              <form onSubmit={handleAddMed} className="mt-4 grid gap-2 sm:grid-cols-3 text-xs">
                <input
                  type="text"
                  required
                  value={medName}
                  onChange={(e) => setMedName(e.target.value)}
                  placeholder="Medicine name"
                  className="min-w-0 rounded-lg border px-3 py-2"
                />
                <input
                  type="text"
                  value={medDosage}
                  onChange={(e) => setMedDosage(e.target.value)}
                  placeholder="Dosage (e.g. 500mg)"
                  className="min-w-0 rounded-lg border px-3 py-2"
                />
                <div className="flex gap-1.5">
                  <select
                    value={medFrequency}
                    onChange={(e) => setMedFrequency(e.target.value)}
                    className="min-w-0 flex-1 rounded-lg border px-2 py-2"
                  >
                    {['Once daily', 'Twice daily', 'Three times daily', 'Before sleep', 'As needed'].map(
                      (freq) => (
                        <option key={freq} value={freq}>
                          {freq}
                        </option>
                      )
                    )}
                  </select>
                  <button
                    type="submit"
                    disabled={addingMed}
                    className="rounded-lg bg-primary px-3 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    Add
                  </button>
                </div>
              </form>

              <div className="mt-4 divide-y">
                {medications.length === 0 ? (
                  <p className="py-6 text-center text-xs text-gray-500">
                    No active medications tracked. Add one above or import directly from your prescriptions.
                  </p>
                ) : (
                  medications.map((med) => {
                    const taken = (med.takenDates || []).includes(todayKey);
                    return (
                      <div key={med._id} className="flex items-center justify-between gap-3 py-3 text-sm">
                        <label className="flex items-center gap-3 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={taken}
                            onChange={() => toggleTakenToday(med._id)}
                            className="h-4 w-4 accent-emerald-600"
                          />
                          <div>
                            <p className={`font-medium ${taken ? 'line-through text-gray-400' : 'text-gray-900'}`}>
                              {med.name} {med.dosage && <span className="text-xs text-gray-500">({med.dosage})</span>}
                            </p>
                            <p className="text-xs text-gray-500">{med.frequency}</p>
                          </div>
                        </label>
                        <button
                          type="button"
                          onClick={() => deleteMed(med._id)}
                          className="text-xs text-red-500 hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Emergency Medical ID Card */}
          <div className="id-print-area rounded-2xl border-2 border-red-200 bg-white p-6 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between border-b border-red-100 pb-3">
                <div>
                  <span className="inline-block rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-bold uppercase text-red-700">
                    Emergency Medical ID
                  </span>
                  <h2 className="mt-1 text-lg font-semibold text-gray-900">
                    {userProfile?.name || 'Patient'}
                  </h2>
                </div>
                <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-lg font-bold text-red-700 border border-red-200">
                  {userProfile?.bloodGroup || '—'}
                </span>
              </div>

              <dl className="mt-4 space-y-2.5 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-gray-500">Known Allergies</dt>
                  <dd className="font-medium text-gray-900 text-right">
                    {userProfile?.allergies || 'None listed'}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-gray-500">Chronic Conditions</dt>
                  <dd className="font-medium text-gray-900 text-right">
                    {userProfile?.chronicConditions || 'None listed'}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-gray-500">Emergency Contact (ICE)</dt>
                  <dd className="font-medium text-gray-900 text-right">
                    {userProfile?.emergencyContact?.phone
                      ? `${userProfile.emergencyContact.name || 'Contact'} (${userProfile.emergencyContact.phone})`
                      : 'Not set'}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="no-print mt-6 flex flex-wrap gap-2">
              <a
                href={emergencyIdWhatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 rounded-full bg-[#25D366] px-4 py-2 text-center text-xs font-medium text-white hover:bg-[#1ebe5d]"
              >
                Share ID on WhatsApp
              </a>
              <button
                type="button"
                onClick={() => window.print()}
                className="rounded-full border border-gray-300 px-4 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
              >
                Print ID
              </button>
              <button
                type="button"
                onClick={() => navigate('/my-profile')}
                className="rounded-full border border-primary px-4 py-2 text-xs font-medium text-primary hover:bg-indigo-50"
              >
                Update Info
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Unified Medical Timeline */}
      <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-gray-900">Recent Medical Timeline</h2>
        <p className="mt-0.5 text-xs text-gray-500">Your latest visits, bookings, and vitals activity.</p>
        {timeline.length === 0 ? (
          <p className="py-8 text-center text-sm text-gray-500">
            Your medical activity will appear here as you book visits or log vitals.
          </p>
        ) : (
          <ol className="mt-5 space-y-4 border-l-2 border-indigo-100 pl-5">
            {timeline.map((event) => (
              <li key={event.id} className="relative">
                <span className="absolute -left-[27px] top-1 h-3 w-3 rounded-full bg-primary ring-4 ring-white" />
                <span className="inline-block rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-primary">
                  {event.tag}
                </span>
                <p className="mt-1 text-sm font-medium text-gray-900">{event.title}</p>
                <p className="text-xs text-gray-500">{event.detail}</p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </section>
  );
};

export default PatientDashboard;
