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
    <div className="flex flex-col md:flex-row flex-wrap bg-primary rounded-xl px-6 md:px-10 lg:px-20">
      {/* Left Side */}
      <div className="md:w-1/2 flex flex-col items-start justify-center gap-4 py-10 m-auto md:py-[8vw] md:mb-[-20px]">
        <p className="text-3xl md:text-4xl lg:text-5xl text-white font-semibold leading-tight">
          Book Appointment <br /> With Trusted Doctors
        </p>
        <div className="flex flex-col md:flex-row items-center gap-3 text-white text-sm font-light">
          <img className="w-28" src={assets.group_profiles} alt="Trusted doctors" />
          <p>
            Simply browse through our extensive list of trusted doctors,{' '}
            <br className="hidden sm:block" /> schedule your appointment hassle-free.
          </p>
        </div>

        <form onSubmit={handleQuickSearch} className="w-full max-w-md flex gap-2 mt-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search doctor, speciality, or degree…"
            className="flex-1 rounded-full bg-white px-4 py-2.5 text-sm text-gray-800 placeholder:text-gray-400 focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-full bg-gray-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-gray-800 transition"
          >
            Search
          </button>
        </form>

        <a
          href="#speciality"
          className="flex items-center gap-2 bg-white px-8 py-3 rounded-full text-gray-600 text-sm m-auto md:m-0 hover:scale-105 transition-all duration-300"
        >
          Book appointment <img className="w-3" src={assets.arrow_icon} alt="" />
        </a>
      </div>

      {/* Right Side */}
      <div className="md:w-1/2 relative">
        <img className="w-full md:absolute bottom-0 h-auto rounded-lg" src={assets.header_img} alt="Doctors" />
      </div>
    </div>
  );
};

export default Header;
