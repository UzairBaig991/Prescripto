import { useContext, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppContext } from '../Context/AppContext';
import getAssetUrl from '../utils/imageUrl';
import { assets } from '../assets/assets_frontend/assets';

const triageCategories = [
  {
    id: 'general',
    title: 'Fever, Cold & Fatigue',
    speciality: 'General Physician',
    symptoms: ['Fever or chills', 'Persistent cough', 'Body aches', 'Sore throat', 'Extreme fatigue'],
    tips: 'Stay hydrated, note your temperature readings, and list any medicines you already took.',
  },
  {
    id: 'heart',
    title: 'Chest, Heart & Blood Pressure',
    speciality: 'Cardiologist',
    symptoms: ['High blood pressure reading', 'Shortness of breath', 'Chest tightness or pain', 'Irregular heartbeat', 'Dizziness'],
    redFlags: ['Chest tightness or pain', 'Shortness of breath'],
    tips: 'Bring recent blood pressure readings and avoid caffeine 2 hours before your consultation.',
  },
  {
    id: 'skin',
    title: 'Skin, Hair & Allergies',
    speciality: 'Dermatologist',
    symptoms: ['Itchy rash or redness', 'Persistent acne', 'Hair thinning', 'Skin dryness or scaling', 'Allergic hives'],
    tips: 'Avoid applying heavy creams right before the visit and note any new skincare products.',
  },
  {
    id: 'neuro',
    title: 'Headache, Migraine & Nerves',
    speciality: 'Neurologist',
    symptoms: ['Severe migraine', 'Frequent headaches', 'Numbness or tingling', 'Sleep disruption', 'Memory or focus issues'],
    tips: 'Track headache triggers, sleep hours, and screen time over the past few days.',
  },
  {
    id: 'digestive',
    title: 'Stomach & Digestion',
    speciality: 'Gastroenterologist',
    symptoms: ['Acidity or heartburn', 'Abdominal pain', 'Bloating or gas', 'Nausea', 'Appetite changes'],
    tips: 'Note meal timings and foods that worsen discomfort so your specialist can pinpoint causes.',
  },
  {
    id: 'ortho',
    title: 'Joints, Back & Sports Injury',
    speciality: 'Orthopedic Surgeon',
    symptoms: ['Lower back pain', 'Knee or joint stiffness', 'Muscle sprain', 'Neck pain', 'Swelling after injury'],
    tips: 'Bring any previous X-rays or MRI reports if available and wear comfortable clothing.',
  },
  {
    id: 'child',
    title: 'Child Health & Pediatrics',
    speciality: 'Pediatrician',
    symptoms: ['Child fever', 'Vaccination checkup', 'Ear discomfort', 'Poor appetite', 'Growth & nutrition check'],
    tips: 'Keep your child’s vaccination record and recent weight measurements handy.',
  },
  {
    id: 'women',
    title: 'Women’s Health & Prenatal',
    speciality: 'Gynecologist',
    symptoms: ['Prenatal consultation', 'Cycle irregularity', 'Hormonal wellness', 'Routine screening', 'Pelvic discomfort'],
    tips: 'Note your last cycle date and any supplements or lab results you want to review.',
  },
];

const SymptomChecker = () => {
  const { doctors, currencySymbol, backendUrl } = useContext(AppContext);
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [selectedSymptoms, setSelectedSymptoms] = useState([]);
  const [duration, setDuration] = useState('2–5 days');
  const [severity, setSeverity] = useState('Moderate');

  const category = triageCategories.find((c) => c.id === selectedCategoryId);

  const toggleSymptom = (symptom) => {
    setSelectedSymptoms((prev) =>
      prev.includes(symptom) ? prev.filter((s) => s !== symptom) : [...prev, symptom]
    );
  };

  const urgency = useMemo(() => {
    if (!category) return null;
    const hasRedFlag = (category.redFlags || []).some((rf) => selectedSymptoms.includes(rf));
    let score = 20 + (severity === 'Severe' ? 45 : severity === 'Moderate' ? 25 : 10);
    score += duration === '1+ week' ? 15 : duration === '2–5 days' ? 8 : 5;
    score += Math.min(15, selectedSymptoms.length * 4);
    if (hasRedFlag) score += 20;
    score = Math.min(100, Math.max(10, score));

    if (score >= 80 || (severity === 'Severe' && hasRedFlag)) {
      return {
        score,
        priorityLevel: 'urgent',
        level: `Urgent Priority · Score ${score}/100`,
        badge: 'bg-red-100 text-red-800 border-red-200',
        note: 'High urgency detected — your booking will be flagged for Priority / Same-Day placement (seek emergency care if symptoms worsen).',
      };
    }
    if (score >= 55) {
      return {
        score,
        priorityLevel: 'priority',
        level: `Priority Consultation · Score ${score}/100`,
        badge: 'bg-amber-100 text-amber-800 border-amber-200',
        note: 'We recommend booking an early same-day or 24–48h slot with a specialist.',
      };
    }
    return {
      score,
      priorityLevel: 'routine',
      level: `Routine Visit · Score ${score}/100`,
      badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
      note: 'A standard scheduled visit (in-clinic or video) is a great next step.',
    };
  }, [category, duration, selectedSymptoms, severity]);

  const matchedDoctors = useMemo(() => {
    if (!category) return [];
    const target = category.speciality.toLowerCase();
    const exact = doctors.filter((d) => d.speciality?.toLowerCase() === target);
    return exact.length ? exact : doctors.slice(0, 3);
  }, [category, doctors]);

  const prefilledSummary = useMemo(() => {
    if (!category) return '';
    const list = selectedSymptoms.length ? selectedSymptoms.join(', ') : category.title;
    return `${list} (${severity.toLowerCase()}, duration: ${duration})`;
  }, [category, duration, selectedSymptoms, severity]);

  const resetWizard = () => {
    setStep(1);
    setSelectedCategoryId('');
    setSelectedSymptoms([]);
    setDuration('2–5 days');
    setSeverity('Moderate');
  };

  return (
    <section className="py-10 max-w-4xl mx-auto">
      <div className="text-center">
        <span className="inline-block rounded-full bg-indigo-50 border border-indigo-200 px-3.5 py-1 text-xs font-semibold text-primary">
          Smart Triage Assistant
        </span>
        <h1 className="mt-3 text-2xl sm:text-4xl font-semibold text-gray-900">
          Interactive Symptom Checker
        </h1>
        <p className="mt-2 text-sm text-gray-600 max-w-xl mx-auto">
          Answer 2 quick steps to get a specialist recommendation, preparation guidance, and live
          matched doctors — with your symptoms pre-filled for booking.
        </p>
      </div>

      {/* Step Indicator */}
      <div className="mt-8 flex items-center justify-center gap-3 text-xs font-medium">
        {[
          { num: 1, label: 'Health Area' },
          { num: 2, label: 'Symptoms & Severity' },
          { num: 3, label: 'Recommendation' },
        ].map((item, idx) => (
          <div key={item.num} className="flex items-center gap-2">
            <span
              className={`flex h-7 w-7 items-center justify-center rounded-full ${
                step >= item.num ? 'bg-primary text-white' : 'bg-gray-200 text-gray-500'
              }`}
            >
              {step > item.num ? '✓' : item.num}
            </span>
            <span className={step >= item.num ? 'text-gray-900' : 'text-gray-400'}>{item.label}</span>
            {idx < 2 && <span className="mx-1 h-px w-6 bg-gray-300 hidden sm:inline-block" />}
          </div>
        ))}
      </div>

      {/* Step 1: Choose Category */}
      {step === 1 && (
        <div className="mt-8 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-900">1. What area best describes your concern?</h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {triageCategories.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSelectedCategoryId(item.id);
                  setSelectedSymptoms([]);
                  setStep(2);
                }}
                className="rounded-xl border border-gray-200 bg-gray-50/50 p-4 text-left transition hover:-translate-y-0.5 hover:border-primary hover:bg-indigo-50/40 hover:shadow-sm"
              >
                <p className="font-semibold text-gray-900 text-sm">{item.title}</p>
                <p className="mt-1 text-xs text-primary font-medium">{item.speciality}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Step 2: Select Symptoms, Duration, Severity */}
      {step === 2 && category && (
        <div className="mt-8 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-primary">{category.title}</p>
              <h2 className="text-lg font-semibold text-gray-900">2. Select your symptoms</h2>
            </div>
            <button type="button" onClick={() => setStep(1)} className="text-xs text-gray-500 hover:underline">
              ← Change area
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {category.symptoms.map((sym) => {
              const active = selectedSymptoms.includes(sym);
              return (
                <button
                  key={sym}
                  type="button"
                  onClick={() => toggleSymptom(sym)}
                  className={`rounded-full border px-4 py-2 text-xs font-medium transition ${
                    active
                      ? 'border-primary bg-primary text-white'
                      : 'border-gray-300 bg-white text-gray-700 hover:border-primary'
                  }`}
                >
                  {active ? '✓ ' : '+ '}
                  {sym}
                </button>
              );
            })}
          </div>

          <div className="grid gap-4 sm:grid-cols-2 text-sm">
            <div>
              <p className="font-medium text-gray-700 mb-2">How long have you felt this?</p>
              <div className="flex flex-wrap gap-2">
                {['Today', '2–5 days', '1+ week'].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDuration(d)}
                    className={`rounded-lg border px-3.5 py-2 text-xs font-medium ${
                      duration === d ? 'border-primary bg-indigo-50 text-primary' : 'border-gray-200 text-gray-600'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="font-medium text-gray-700 mb-2">Symptom severity</p>
              <div className="flex flex-wrap gap-2">
                {['Mild', 'Moderate', 'Severe'].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSeverity(s)}
                    className={`rounded-lg border px-3.5 py-2 text-xs font-medium ${
                      severity === s ? 'border-primary bg-indigo-50 text-primary' : 'border-gray-200 text-gray-600'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setStep(3)}
              className="rounded-full bg-primary px-7 py-2.5 text-sm font-medium text-white hover:bg-blue-700"
            >
              Get Recommendation →
            </button>
          </div>
        </div>
      )}

      {/* Step 3: Results + Live Matched Doctors */}
      {step === 3 && category && urgency && (
        <div className="mt-8 space-y-6">
          <div className="rounded-2xl border border-indigo-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <span className={`inline-block rounded-full border px-3 py-1 text-xs font-semibold ${urgency.badge}`}>
                  {urgency.level}
                </span>
                <h2 className="mt-3 text-xl font-semibold text-gray-900">
                  Recommended Specialist: <span className="text-primary">{category.speciality}</span>
                </h2>
                <p className="mt-1 text-sm text-gray-600">{urgency.note}</p>
              </div>
              <button
                type="button"
                onClick={resetWizard}
                className="rounded-full border px-4 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50"
              >
                Start Over
              </button>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 rounded-xl bg-gray-50 p-4 text-xs">
              <div>
                <p className="font-semibold uppercase text-gray-500">Your Symptom Summary</p>
                <p className="mt-1 text-gray-800">{prefilledSummary}</p>
              </div>
              <div>
                <p className="font-semibold uppercase text-gray-500">Preparation Tip</p>
                <p className="mt-1 text-gray-800">{category.tips}</p>
              </div>
            </div>
            <p className="mt-3 text-[11px] text-gray-400">
              Informational guidance only — not a medical diagnosis. Always consult a licensed doctor.
            </p>
          </div>

          {/* Live Matched Doctors */}
          <div>
            <h3 className="text-lg font-semibold text-gray-900">
              Matched Specialists Available to Book
            </h3>
            {matchedDoctors.length === 0 ? (
              <p className="mt-3 text-sm text-gray-500">
                No doctors listed yet. Browse all doctors to check upcoming availability.
              </p>
            ) : (
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {matchedDoctors.map((doc) => (
                  <div
                    key={doc._id}
                    className="overflow-hidden rounded-xl border border-indigo-100 bg-white shadow-sm flex flex-col justify-between"
                  >
                    <div>
                      <img
                        src={getAssetUrl(doc.image, backendUrl) || assets.profile_pic}
                        alt={doc.name}
                        className="h-44 w-full bg-indigo-50 object-cover"
                        onError={(e) => {
                          e.currentTarget.src = assets.profile_pic;
                        }}
                      />
                      <div className="p-4">
                        <p className="text-xs text-green-600 font-medium">
                          {doc.available ? '● Available' : '● Unavailable'}
                        </p>
                        <h4 className="mt-0.5 font-semibold text-gray-900">{doc.name}</h4>
                        <p className="text-xs text-gray-600">
                          {doc.speciality} · {doc.degree}
                        </p>
                        <p className="mt-2 text-xs font-semibold text-gray-800">
                          Fee: {currencySymbol} {doc.fees}
                        </p>
                      </div>
                    </div>
                    <div className="px-4 pb-4">
                      <button
                        type="button"
                        onClick={() => {
                          navigate(`/appointment/${doc._id}`, {
                            state: {
                              prefilledReason: prefilledSummary,
                              triageScore: urgency.score,
                              priorityLevel: urgency.priorityLevel,
                            },
                          });
                          window.scrollTo(0, 0);
                        }}
                        className="w-full rounded-full bg-primary py-2 text-xs font-medium text-white hover:bg-blue-700"
                      >
                        Book with Symptoms Pre-filled →
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};

export default SymptomChecker;
