import { useNavigate } from 'react-router-dom';

const symptomGuides = [
  {
    symptom: 'Fever, Cold & Fatigue',
    speciality: 'General Physician',
    hint: 'Primary care & checkups',
  },
  {
    symptom: 'Chest Pain & Blood Pressure',
    speciality: 'Cardiologist',
    hint: 'Heart & vascular care',
  },
  {
    symptom: 'Skin Rash, Acne & Hair',
    speciality: 'Dermatologist',
    hint: 'Skin & allergy specialists',
  },
  {
    symptom: 'Headache & Migraine',
    speciality: 'Neurologist',
    hint: 'Brain & nerve care',
  },
  {
    symptom: 'Child Health & Vaccines',
    speciality: 'Pediatrician',
    hint: 'Infants & children',
  },
  {
    symptom: 'Women’s Health & Prenatal',
    speciality: 'Gynecologist',
    hint: 'Maternal & wellness care',
  },
  {
    symptom: 'Stomach & Digestion',
    speciality: 'Gastroenterologist',
    hint: 'Gut & liver specialists',
  },
  {
    symptom: 'Joint, Bone & Back Pain',
    speciality: 'Orthopedic Surgeon',
    hint: 'Mobility & injury care',
  },
];

const SymptomHelper = () => {
  const navigate = useNavigate();

  const handleSelect = (speciality) => {
    navigate(`/doctors/${encodeURIComponent(speciality)}`);
    window.scrollTo(0, 0);
  };

  return (
    <section className="my-14 rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50/60 via-white to-blue-50/40 p-6 sm:p-10">
      <div className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">Not sure who to see?</p>
        <h2 className="mt-1 text-2xl sm:text-3xl font-semibold text-gray-900">
          Match your symptoms to the right specialist
        </h2>
        <p className="mt-2 text-sm text-gray-600">
          Select what you are experiencing to browse verified specialists ready to help.
        </p>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {symptomGuides.map((item) => (
          <button
            key={item.symptom}
            type="button"
            onClick={() => handleSelect(item.speciality)}
            className="group rounded-xl border border-gray-200 bg-white p-4 text-left transition hover:-translate-y-0.5 hover:border-primary hover:shadow-md"
          >
            <p className="font-medium text-gray-900 group-hover:text-primary transition">
              {item.symptom}
            </p>
            <p className="mt-1 text-xs font-medium text-indigo-600">{item.speciality}</p>
            <p className="mt-0.5 text-xs text-gray-500">{item.hint}</p>
          </button>
        ))}
      </div>
    </section>
  );
};

export default SymptomHelper;
