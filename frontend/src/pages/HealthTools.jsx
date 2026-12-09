import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

const getBmiCategory = (bmi) => {
  if (bmi < 18.5) return { label: 'Underweight', color: 'text-blue-700 bg-blue-50 border-blue-200' };
  if (bmi < 25) return { label: 'Healthy Weight', color: 'text-green-700 bg-green-50 border-green-200' };
  if (bmi < 30) return { label: 'Overweight', color: 'text-amber-700 bg-amber-50 border-amber-200' };
  return { label: 'Obese', color: 'text-red-700 bg-red-50 border-red-200' };
};

const HealthTools = () => {
  const navigate = useNavigate();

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
