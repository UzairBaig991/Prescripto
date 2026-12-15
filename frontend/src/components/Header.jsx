import { useContext, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { assets } from '../assets/assets_frontend/assets';
import { AppContext } from '../Context/AppContext';
import HeartbeatLine from './HeartbeatLine';

const Header = () => {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const { doctors } = useContext(AppContext);
  const availableCount = doctors.filter((doctor) => doctor.available).length;

  const handleQuickSearch = (event) => {
    event.preventDefault();
    const trimmed = query.trim();
    navigate(trimmed ? `/doctors?q=${encodeURIComponent(trimmed)}` : '/doctors');
    window.scrollTo(0, 0);
  };

  return (
    <div className="fx-hero relative overflow-hidden flex flex-col md:flex-row flex-wrap bg-gradient-to-br from-[#4b5bff] via-primary to-[#7859ff] rounded-3xl px-6 md:px-10 lg:px-16">
      {/* Decorative light and heartbeat */}
      <div className="fx-blob -left-20 -top-24 h-72 w-72" style={{ background: 'radial-gradient(circle, rgba(120, 210, 255, 0.6), transparent 70%)' }} />
      <div className="fx-blob -bottom-28 right-1/4 h-80 w-80" style={{ background: 'radial-gradient(circle, rgba(214, 130, 255, 0.6), transparent 70%)', animationDelay: '-7s' }} />
      <HeartbeatLine className="bottom-6 h-28" />

      {/* Left Side */}
      <div className="relative z-10 md:w-1/2 flex flex-col items-start justify-center gap-4 py-10 m-auto md:py-[6.5vw]">
        <span className="inline-flex items-center gap-2 rounded-full bg-white/15 backdrop-blur px-3.5 py-1 text-xs font-medium text-white border border-white/20">
          <span className="h-2 w-2 rounded-full bg-emerald-300" />
          Verified Specialists · Video &amp; In-Clinic Visits
        </span>

        <h1 className="text-4xl xl:text-[2.7rem] min-[1400px]:text-[3.3rem] text-white font-semibold leading-[1.08] tracking-tight">
          Smart Healthcare <br /> With Trusted Doctors
        </h1>

        <div className="flex flex-col md:flex-row items-start md:items-center gap-3 text-indigo-100 text-sm font-light">
          <img className="w-28" src={assets.group_profiles} alt="Trusted doctors" />
          <p>
            Book live slots, join video consultations, track vitals &amp; medications, and receive
            instant digital prescriptions.
          </p>
        </div>

        <form onSubmit={handleQuickSearch} className="w-full max-w-md flex gap-2 mt-1">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search doctor, speciality, or degree…"
            className="fx-hero-search min-w-0 flex-1 rounded-full bg-white px-4 py-2.5 text-sm text-gray-800 placeholder:text-gray-400 shadow-sm focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-full bg-gray-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-gray-800 transition shadow-sm"
          >
            Search
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-3 mt-1">
          <a
            href="#speciality"
            className="flex items-center gap-2 bg-white px-7 py-3 rounded-full text-gray-700 font-medium text-sm hover:scale-[1.02] transition-all shadow-sm"
          >
            Book appointment <img className="w-3" src={assets.arrow_icon} alt="" />
          </a>
          <button
            type="button"
            onClick={() => {
              navigate('/symptom-checker');
              window.scrollTo(0, 0);
            }}
            className="rounded-full border border-white/40 bg-white/10 backdrop-blur px-6 py-3 text-sm font-medium text-white hover:bg-white/20 transition"
          >
            Try Symptom Checker →
          </button>
        </div>
      </div>

      {/* Right Side */}
      <div className="relative z-10 md:w-1/2">
        {availableCount > 0 && (
          <div className="fx-chip absolute left-0 top-6 z-10 hidden items-center gap-3 rounded-2xl px-4 py-3 md:top-16 lg:flex">
            <span className="relative flex h-3 w-3">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-75" />
              <span className="relative inline-flex h-3 w-3 rounded-full bg-emerald-300" />
            </span>
            <span className="text-sm leading-tight">
              <strong className="block font-semibold">
                {availableCount} {availableCount === 1 ? 'doctor' : 'doctors'}
              </strong>
              <span className="text-xs text-white/85">taking bookings now</span>
            </span>
          </div>
        )}
        <div className="fx-chip fx-chip--late absolute bottom-10 right-0 z-10 hidden items-center gap-3 rounded-2xl px-4 py-3 lg:flex">
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" />
            <path d="M9 12l2 2 4-4" />
          </svg>
          <span className="text-sm leading-tight">
            <strong className="block font-semibold">Verifiable Rx</strong>
            <span className="text-xs text-white/85">every prescription has a code</span>
          </span>
        </div>
        <img className="w-full md:absolute bottom-0 h-auto rounded-lg" src={assets.header_img} alt="Doctors" />
      </div>
    </div>
  );
};

export default Header;
