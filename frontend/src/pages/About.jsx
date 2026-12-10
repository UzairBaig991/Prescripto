import { useNavigate } from 'react-router-dom';
import { assets } from '../assets/assets_frontend/assets';

const capabilities = [
  {
    title: 'In-Clinic & Video Teleconsultation',
    desc: 'Book traditional clinic visits or join private, one-click video consultations from anywhere.',
  },
  {
    title: 'Smart Symptom Triage',
    desc: 'Not sure which specialist to visit? Our guided triage matches symptoms and pre-fills your booking.',
  },
  {
    title: 'Digital Prescriptions & Pill Tracker',
    desc: 'Receive printable prescriptions by email and import medicines straight into your daily adherence tracker.',
  },
  {
    title: 'Personal Health Hub & Medical ID',
    desc: 'Monitor BP, heart rate, and blood sugar trends with SVG charts and keep an Emergency Medical ID ready.',
  },
  {
    title: 'Instant Email, WhatsApp & Calendar Sync',
    desc: 'Get complete confirmation forms via email, share to WhatsApp in 1 click, and sync to Google Calendar.',
  },
  {
    title: 'Dedicated Doctor & Admin Portals',
    desc: 'Doctors manage custom schedules and prescriptions while admins track revenue, demand, and inquiries.',
  },
];

const About = () => {
  const navigate = useNavigate();

  return (
    <section className="py-10">
      <div className="text-center text-2xl text-gray-500">
        ABOUT <span className="text-gray-800 font-semibold">PRESCRIPTO</span>
      </div>

      <div className="my-10 flex flex-col md:flex-row gap-12 items-center">
        <img
          className="w-full md:max-w-[380px] rounded-2xl shadow-sm object-cover"
          src={assets.about_image}
          alt="Prescripto medical team"
        />
        <div className="flex flex-col justify-center gap-5 md:w-2/3 text-sm leading-6 text-gray-600">
          <p>
            Welcome to <strong className="text-gray-900">Prescripto</strong>, a next-generation digital
            healthcare platform built to bridge patients, doctors, and clinics in one seamless ecosystem.
          </p>
          <p>
            From intelligent symptom triage and side-by-side specialist comparison to live video
            consultations, printable digital prescriptions, vitals trend tracking, and daily medication
            adherence — every workflow is designed for clarity, speed, and calm care.
          </p>
          <div>
            <h2 className="font-semibold text-base text-gray-900">Our Vision</h2>
            <p className="mt-1">
              Making modern healthcare effortless, transparent, and accessible — empowering patients to
              manage their health proactively while giving clinicians modern tools to deliver better care.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                navigate('/doctors');
                window.scrollTo(0, 0);
              }}
              className="rounded-full bg-primary px-6 py-2.5 text-sm font-medium text-white hover:bg-blue-700"
            >
              Browse Specialists
            </button>
            <button
              type="button"
              onClick={() => {
                navigate('/symptom-checker');
                window.scrollTo(0, 0);
              }}
              className="rounded-full border border-primary px-6 py-2.5 text-sm font-medium text-primary hover:bg-indigo-50"
            >
              Try Symptom Checker
            </button>
          </div>
        </div>
      </div>

      <div className="mt-16">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">Built Like a Modern Clinic OS</p>
        <h2 className="mt-1 text-2xl font-semibold text-gray-900">Why Patients &amp; Clinics Choose Prescripto</h2>

        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {capabilities.map((item) => (
            <article
              key={item.title}
              className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-primary hover:shadow-md"
            >
              <h3 className="font-semibold text-gray-900">{item.title}</h3>
              <p className="mt-2 text-sm leading-6 text-gray-600">{item.desc}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
};

export default About;
