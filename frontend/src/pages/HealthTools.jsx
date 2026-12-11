import { useContext, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { AppContext } from '../Context/AppContext';
import VitalsChart from '../components/VitalsChart';

const getBmiCategory = (bmi) => {
  if (bmi < 18.5) return { label: 'Underweight', color: 'text-blue-700 bg-blue-50 border-blue-200' };
  if (bmi < 25) return { label: 'Healthy Weight', color: 'text-green-700 bg-green-50 border-green-200' };
  if (bmi < 30) return { label: 'Overweight', color: 'text-amber-700 bg-amber-50 border-amber-200' };
  return { label: 'Obese', color: 'text-red-700 bg-red-50 border-red-200' };
};

const HealthTools = () => {
  const navigate = useNavigate();
  const { token, backendUrl } = useContext(AppContext);

  // Persisted Patient Vitals Log state
  const [vitals, setVitals] = useState([]);
  const [vitalsLoading, setVitalsLoading] = useState(false);
  const [savingVital, setSavingVital] = useState(false);
  const [hrAge, setHrAge] = useState('28');
  const [restingHr, setRestingHr] = useState('68');
  const [vitalForm, setVitalForm] = useState({
    systolic: '',
    diastolic: '',
    heartRate: '',
    bloodSugar: '',
    weightKg: '',
    notes: '',
  });

  useEffect(() => {
    if (!token) {
      setVitals([]);
      return;
    }
    let active = true;
    setVitalsLoading(true);
    axios
      .get(`${backendUrl}/api/user/vitals`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      .then(({ data }) => {
        if (active && data.success) setVitals(data.vitals || []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setVitalsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [backendUrl, token]);

  const handleAddVital = async (event) => {
    event.preventDefault();
    setSavingVital(true);
    try {
      const { data } = await axios.post(`${backendUrl}/api/user/vitals`, vitalForm, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (data.success && data.vital) {
        setVitals((prev) => [data.vital, ...prev]);
        setVitalForm({ systolic: '', diastolic: '', heartRate: '', bloodSugar: '', weightKg: '', notes: '' });
        toast.success('Vitals recorded.');
      } else {
        toast.error(data.message || 'Unable to save vitals.');
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to save vitals.');
    } finally {
      setSavingVital(false);
    }
  };

  const handleDeleteVital = async (id) => {
    try {
      const { data } = await axios.delete(`${backendUrl}/api/user/vitals/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (data.success) {
        setVitals((prev) => prev.filter((item) => item._id !== id));
        toast.success('Record removed.');
      }
    } catch {
      toast.error('Unable to delete record.');
    }
  };

  // BMI Calculator state
  const [heightCm, setHeightCm] = useState('170');
  const [weightKg, setWeightKg] = useState('68');

  // Hydration Estimator state
  const [waterWeightKg, setWaterWeightKg] = useState('68');
  const [activityMinutes, setActivityMinutes] = useState('30');

  const bmiResult = useMemo(() => {
    const h = Number(heightCm) / 100;
    const w = Number(weightKg);
    if (!h || !w || h <= 0 || w <= 0) return null;
    const bmi = w / (h * h);
    if (!Number.isFinite(bmi)) return null;
    const rounded = Number(bmi.toFixed(1));
    return { value: rounded, ...getBmiCategory(rounded) };
  }, [heightCm, weightKg]);

  const hydrationResult = useMemo(() => {
    const w = Number(waterWeightKg);
    const mins = Math.max(0, Number(activityMinutes) || 0);
    if (!w || w <= 0) return null;
    // Standard baseline: ~33ml per kg + 350ml per 30 mins of exercise
    const liters = (w * 0.033) + (mins / 30) * 0.35;
    const roundedLiters = Number(liters.toFixed(1));
    const glasses = Math.round((roundedLiters * 1000) / 250);
    return { liters: roundedLiters, glasses };
  }, [activityMinutes, waterWeightKg]);

  return (
    <section className="py-10">
      <div className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">Wellness Utilities</p>
        <h1 className="mt-1 text-2xl sm:text-3xl font-semibold text-gray-900">Health Tools</h1>
        <p className="mt-2 text-sm text-gray-600">
          Quick, private self-check calculators to help you prepare for your next checkup. These tools are for
          informational purposes and do not replace medical advice.
        </p>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        {/* BMI Calculator */}
        <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-900">BMI Calculator</h2>
          <p className="mt-1 text-xs text-gray-500">Estimate your Body Mass Index from height and weight.</p>

          <div className="mt-5 grid gap-4 sm:grid-cols-2 text-sm">
            <label className="text-gray-700">
              Height (cm)
              <input
                type="number"
                min="80"
                max="250"
                value={heightCm}
                onChange={(e) => setHeightCm(e.target.value)}
                className="mt-1 w-full rounded-lg border px-3 py-2"
              />
            </label>
            <label className="text-gray-700">
              Weight (kg)
              <input
                type="number"
                min="20"
                max="250"
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                className="mt-1 w-full rounded-lg border px-3 py-2"
              />
            </label>
          </div>

          {bmiResult && (
            <div className="mt-6 rounded-xl bg-gray-50 p-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-xs text-gray-500">Estimated BMI</p>
                <p className="text-3xl font-bold text-gray-900">{bmiResult.value}</p>
              </div>
              <span className={`rounded-full border px-3.5 py-1 text-xs font-semibold ${bmiResult.color}`}>
                {bmiResult.label}
              </span>
            </div>
          )}

          <p className="mt-4 text-xs text-gray-500">
            Healthy adult BMI typically ranges from 18.5 to 24.9.
          </p>
        </div>

        {/* Daily Water Intake */}
        <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-900">Daily Hydration Estimator</h2>
          <p className="mt-1 text-xs text-gray-500">
            Estimate a comfortable daily water target based on weight and activity.
          </p>

          <div className="mt-5 grid gap-4 sm:grid-cols-2 text-sm">
            <label className="text-gray-700">
              Weight (kg)
              <input
                type="number"
                min="20"
                max="250"
                value={waterWeightKg}
                onChange={(e) => setWaterWeightKg(e.target.value)}
                className="mt-1 w-full rounded-lg border px-3 py-2"
              />
            </label>
            <label className="text-gray-700">
              Daily Exercise (minutes)
              <input
                type="number"
                min="0"
                max="300"
                value={activityMinutes}
                onChange={(e) => setActivityMinutes(e.target.value)}
                className="mt-1 w-full rounded-lg border px-3 py-2"
              />
            </label>
          </div>

          {hydrationResult && (
            <div className="mt-6 rounded-xl bg-indigo-50/70 p-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-xs text-gray-600">Recommended Daily Intake</p>
                <p className="text-3xl font-bold text-primary">{hydrationResult.liters} L</p>
              </div>
              <span className="rounded-full bg-white border border-indigo-200 px-3.5 py-1 text-xs font-medium text-gray-700">
                ≈ {hydrationResult.glasses} glasses (250 ml)
              </span>
            </div>
          )}

          <p className="mt-4 text-xs text-gray-500">
            Adjust upward in hot weather or during fever/recovery.
          </p>
        </div>
      </div>

      <div className="mt-6 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Target Heart Rate Zone Calculator</h2>
            <p className="mt-1 text-xs text-gray-500">
              Estimate your maximum heart rate and safe cardio training zones using the Karvonen method.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <label className="flex items-center gap-1.5 text-gray-600">
              Age
              <input
                type="number"
                min="10"
                max="100"
                value={hrAge}
                onChange={(e) => setHrAge(e.target.value)}
                className="w-16 rounded-lg border px-2 py-1 text-gray-900"
              />
            </label>
            <label className="flex items-center gap-1.5 text-gray-600">
              Resting BPM
              <input
                type="number"
                min="35"
                max="120"
                value={restingHr}
                onChange={(e) => setRestingHr(e.target.value)}
                className="w-16 rounded-lg border px-2 py-1 text-gray-900"
              />
            </label>
          </div>
        </div>
        {(() => {
          const age = Math.min(100, Math.max(10, Number(hrAge) || 28));
          const rest = Math.min(120, Math.max(35, Number(restingHr) || 68));
          const maxHr = 220 - age;
          const hrr = Math.max(20, maxHr - rest);
          const zone = (low, high) => `${Math.round(rest + hrr * low)}–${Math.round(rest + hrr * high)} bpm`;
          return (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5">
                <p className="font-semibold text-indigo-800">Estimated Max HR</p>
                <p className="mt-1 text-base font-bold text-primary">{maxHr} bpm</p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
                <p className="font-semibold text-emerald-800">Warm-Up / Fat Burn (50–65%)</p>
                <p className="mt-1 text-sm font-bold text-emerald-700">{zone(0.5, 0.65)}</p>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
                <p className="font-semibold text-amber-800">Aerobic Cardio (65–80%)</p>
                <p className="mt-1 text-sm font-bold text-amber-700">{zone(0.65, 0.8)}</p>
              </div>
              <div className="rounded-xl border border-red-200 bg-red-50/70 p-3.5">
                <p className="font-semibold text-red-800">Peak Effort (80–90%)</p>
                <p className="mt-1 text-sm font-bold text-red-700">{zone(0.8, 0.9)}</p>
              </div>
            </div>
          );
        })()}
      </div>

      <div className="mt-6 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-gray-900">Blood Pressure Reference Guide</h2>
        <p className="mt-1 text-xs text-gray-500">General adult blood pressure categories (mmHg) for quick reference before a checkup.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          <div className="rounded-xl border border-green-200 bg-green-50/70 p-3.5">
            <p className="font-semibold text-green-800">Normal</p>
            <p className="mt-1 text-green-700">Below 120 / 80</p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
            <p className="font-semibold text-amber-800">Elevated</p>
            <p className="mt-1 text-amber-700">120–129 / below 80</p>
          </div>
          <div className="rounded-xl border border-orange-200 bg-orange-50/70 p-3.5">
            <p className="font-semibold text-orange-800">High (Stage 1)</p>
            <p className="mt-1 text-orange-700">130–139 / 80–89</p>
          </div>
          <div className="rounded-xl border border-red-200 bg-red-50/70 p-3.5">
            <p className="font-semibold text-red-800">High (Stage 2)</p>
            <p className="mt-1 text-red-700">140+ / 90 or higher</p>
          </div>
        </div>
      </div>

      {/* Persisted Patient Vitals Log */}
      <div className="mt-8 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">My Health &amp; Vitals Log</h2>
            <p className="text-xs text-gray-500">
              Track blood pressure, heart rate, blood sugar, and weight securely in your account.
            </p>
          </div>
          {!token && (
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="rounded-full border border-primary px-4 py-1.5 text-xs font-medium text-primary hover:bg-indigo-50"
            >
              Sign in to save logs
            </button>
          )}
        </div>

        {token && (
          <>
            <form onSubmit={handleAddVital} className="mt-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-6 text-xs">
              <input
                type="number"
                min="50"
                max="260"
                placeholder="Systolic (mmHg)"
                value={vitalForm.systolic}
                onChange={(e) => setVitalForm((f) => ({ ...f, systolic: e.target.value }))}
                className="rounded-lg border px-3 py-2"
              />
              <input
                type="number"
                min="30"
                max="180"
                placeholder="Diastolic (mmHg)"
                value={vitalForm.diastolic}
                onChange={(e) => setVitalForm((f) => ({ ...f, diastolic: e.target.value }))}
                className="rounded-lg border px-3 py-2"
              />
              <input
                type="number"
                min="30"
                max="220"
                placeholder="Heart Rate (bpm)"
                value={vitalForm.heartRate}
                onChange={(e) => setVitalForm((f) => ({ ...f, heartRate: e.target.value }))}
                className="rounded-lg border px-3 py-2"
              />
              <input
                type="number"
                min="20"
                max="600"
                placeholder="Blood Sugar (mg/dL)"
                value={vitalForm.bloodSugar}
                onChange={(e) => setVitalForm((f) => ({ ...f, bloodSugar: e.target.value }))}
                className="rounded-lg border px-3 py-2"
              />
              <input
                type="number"
                step="0.1"
                min="10"
                max="350"
                placeholder="Weight (kg)"
                value={vitalForm.weightKg}
                onChange={(e) => setVitalForm((f) => ({ ...f, weightKg: e.target.value }))}
                className="rounded-lg border px-3 py-2"
              />
              <button
                type="submit"
                disabled={savingVital}
                className="rounded-lg bg-primary px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {savingVital ? 'Saving…' : 'Log Vitals'}
              </button>
            </form>

            {vitalsLoading ? (
              <p className="mt-5 text-xs text-gray-500">Loading your vitals history…</p>
            ) : vitals.length === 0 ? (
              <p className="mt-5 text-xs text-gray-500">No vitals logged yet. Add your first reading above.</p>
            ) : (
              <>
                <VitalsChart vitals={vitals} />
                <div className="mt-5 overflow-x-auto">
                <table className="w-full min-w-[540px] text-left text-xs">
                  <thead className="bg-gray-50 uppercase text-gray-500">
                    <tr>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Blood Pressure</th>
                      <th className="px-3 py-2">Heart Rate</th>
                      <th className="px-3 py-2">Blood Sugar</th>
                      <th className="px-3 py-2">Weight</th>
                      <th className="px-3 py-2"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {vitals.map((v) => (
                      <tr key={v._id} className="text-gray-700">
                        <td className="px-3 py-2.5">{new Date(v.recordedAt || v.createdAt).toLocaleString()}</td>
                        <td className="px-3 py-2.5 font-medium">
                          {v.systolic && v.diastolic ? `${v.systolic}/${v.diastolic} mmHg` : '—'}
                        </td>
                        <td className="px-3 py-2.5">{v.heartRate ? `${v.heartRate} bpm` : '—'}</td>
                        <td className="px-3 py-2.5">{v.bloodSugar ? `${v.bloodSugar} mg/dL` : '—'}</td>
                        <td className="px-3 py-2.5">{v.weightKg ? `${v.weightKg} kg` : '—'}</td>
                        <td className="px-3 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteVital(v._id)}
                            className="text-red-500 hover:underline"
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </>
            )}
          </>
        )}
      </div>

      <div className="mt-10 rounded-2xl border border-indigo-100 bg-indigo-50/50 p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h3 className="font-semibold text-gray-900">Want personalized guidance from a doctor?</h3>
          <p className="text-sm text-gray-600">
            Book a quick checkup with a verified General Physician or specialist.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            navigate('/doctors');
            window.scrollTo(0, 0);
          }}
          className="rounded-full bg-primary px-6 py-2.5 text-sm font-medium text-white hover:bg-blue-700 shrink-0"
        >
          Find a Doctor
        </button>
      </div>
    </section>
  );
};

export default HealthTools;
