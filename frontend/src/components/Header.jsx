import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { assets } from '../assets/assets_frontend/assets';

const Header = () => {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');

  const handleQuickSearch = (event) => {
    event.preventDefault();
    const trimmed = query.trim();
    navigate(trimmed ? `/doctors?q=${encodeURIComponent(trimmed)}` : '/doctors');
    window.scrollTo(0, 0);
  };

  return (
    <div className="relative overflow-hidden flex flex-col md:flex-row flex-wrap bg-gradient-to-br from-[#4b5bff] via-primary to-[#7859ff] rounded-2xl px-6 md:px-10 lg:px-16 shadow-lg">
      {/* Subtle decorative glow */}
      <div className="pointer-events-none absolute -top-24 -left-24 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 right-1/3 h-64 w-64 rounded-full bg-indigo-300/20 blur-3xl" />

      {/* Left Side */}
      <div className="relative z-10 md:w-1/2 flex flex-col items-start justify-center gap-4 py-10 m-auto md:py-[6.5vw]">
        <span className="inline-flex items-center gap-2 rounded-full bg-white/15 backdrop-blur px-3.5 py-1 text-xs font-medium text-white border border-white/20">
          <span className="h-2 w-2 rounded-full bg-emerald-300" />
          Verified Specialists · Video &amp; In-Clinic Visits
        </span>

        <h1 className="text-3xl md:text-4xl lg:text-5xl text-white font-semibold leading-tight">
          Smart Healthcare <br /> With Trusted Doctors
        </h1>

        <div className="flex flex-col md:flex-row items-center gap-3 text-indigo-100 text-sm font-light">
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
            className="flex-1 rounded-full bg-white px-4 py-2.5 text-sm text-gray-800 placeholder:text-gray-400 shadow-sm focus:outline-none"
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
        <img className="w-full md:absolute bottom-0 h-auto rounded-lg" src={assets.header_img} alt="Doctors" />
      </div>
    </div>
  );
};

export default Header;
