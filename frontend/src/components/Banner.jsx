import { useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import { assets } from '../assets/assets_frontend/assets';
import { AppContext } from '../Context/AppContext';
import HeartbeatLine from './HeartbeatLine';

const Banner = () => {
  const navigate = useNavigate();
  const { token } = useContext(AppContext);

  return (
    <div className="fx-hero flex bg-gradient-to-r from-[#4b5bff] via-primary to-[#7859ff] rounded-2xl px-6 sm:px-10 md:px-14 lg:px-12 my-20 shadow-lg overflow-hidden">
      <HeartbeatLine className="bottom-4 -z-10 h-24" />
      {/* Left Side */}
      <div className="flex-1 py-8 sm:py-10 md:py-16 lg:py-20 lg:pl-5">
        <div className="text-xl sm:text-2xl md:text-3xl lg:text-5xl font-semibold text-white leading-tight">
          <p>{token ? 'Your Personal Health Hub' : 'Book Appointment'}</p>
          <p className="mt-3">
            {token ? 'Vitals, Pill Tracker & Visits' : 'With Trusted Specialists'}
          </p>
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => {
              navigate(token ? '/dashboard' : '/login');
              window.scrollTo(0, 0);
            }}
            className="bg-white text-sm sm:text-base font-medium text-gray-800 px-8 py-3 rounded-full hover:scale-[1.03] transition-all shadow-sm"
          >
            {token ? 'Open Health Hub →' : 'Create account'}
          </button>
          <button
            type="button"
            onClick={() => {
              navigate('/symptom-checker');
              window.scrollTo(0, 0);
            }}
            className="border border-white/40 bg-white/10 text-sm sm:text-base font-medium text-white px-7 py-3 rounded-full hover:bg-white/20 transition"
          >
            Symptom Checker
          </button>
        </div>
      </div>

      {/* Right Side */}
      <div className="hidden md:block md:w-1/2 lg:w-[370px] relative">
        <img
          className="absolute bottom-0 right-0 h-[calc(100%-0.75rem)] w-full object-contain object-bottom"
          src={assets.appointment_img}
          alt="Doctor consultation"
        />
      </div>
    </div>
  );
};

export default Banner;
