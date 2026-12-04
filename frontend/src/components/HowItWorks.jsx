const steps = [
  {
    number: '01',
    title: 'Find Your Specialist',
    description: 'Search by name, speciality, fee, or patient rating — or use our symptom helper.',
  },
  {
    number: '02',
    title: 'Pick a Live Time Slot',
    description: 'See real-time availability for the next 7 days and add optional notes for your doctor.',
  },
  {
    number: '03',
    title: 'Visit & Access Prescriptions',
    description: 'Add your visit to Calendar, share via WhatsApp, and view printable digital prescriptions.',
  },
];

const highlights = [
  { value: '100%', label: 'Verified Specialists' },
  { value: '7-Day', label: 'Live Slot Booking' },
  { value: 'Digital', label: 'Printable Prescriptions' },
  { value: 'WhatsApp', label: 'Instant Clinic Support' },
];

const HowItWorks = () => {
  return (
    <section className="my-16">
      <div className="grid grid-cols-2 gap-4 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:grid-cols-4">
        {highlights.map((item) => (
          <div key={item.label} className="text-center">
            <p className="text-xl sm:text-2xl font-bold text-primary">{item.value}</p>
            <p className="mt-1 text-xs sm:text-sm text-gray-600">{item.label}</p>
          </div>
        ))}
      </div>

      <div className="mt-14 text-center">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">Simple & Seamless</p>
        <h2 className="mt-1 text-2xl sm:text-3xl font-semibold text-gray-900">How Prescripto Works</h2>
      </div>

      <div className="mt-8 grid gap-5 md:grid-cols-3">
        {steps.map((step) => (
          <article
            key={step.number}
            className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm transition hover:border-indigo-200 hover:shadow-md"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-sm font-bold text-primary">
              {step.number}
            </span>
            <h3 className="mt-4 text-lg font-semibold text-gray-900">{step.title}</h3>
            <p className="mt-2 text-sm leading-6 text-gray-600">{step.description}</p>
          </article>
        ))}
      </div>
    </section>
  );
};

export default HowItWorks;
