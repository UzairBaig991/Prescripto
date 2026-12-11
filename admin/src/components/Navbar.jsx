import { useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { assets } from '../assets/assets';
import { AdminContext } from '../context/AdminContext';
import { DoctorContext } from '../context/DoctorContext';

const Navbar = () => {
  const { aToken, setAToken } = useContext(AdminContext);
  const { dToken, setDToken } = useContext(DoctorContext);
  const navigate = useNavigate();
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('prescripto-admin-theme') === 'dark');

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('prescripto-admin-theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  const logout = () => {
    navigate('/');
    if (aToken) {
      setAToken('');
      localStorage.removeItem('aToken');
    }
    if (dToken) {
      setDToken('');
      localStorage.removeItem('dToken');
    }
  };

  return (
    <div className="sticky top-0 z-30 flex justify-between items-center px-4 sm:px-10 py-3 border-b bg-white/95 backdrop-blur-md">
      <div className="flex items-center gap-2 text-xs">
        <img
          onClick={() => navigate(aToken ? '/admin-dashboard' : '/doctor-dashboard')}
          className="w-36 sm:w-40 cursor-pointer"
          src={assets.admin_logo}
          alt="Prescripto"
        />
        <p className="border px-2.5 py-0.5 rounded-full border-gray-500 text-gray-600 font-medium">
          {aToken ? 'Admin' : 'Doctor'}
        </p>
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => setDarkMode((prev) => !prev)}
          aria-label={darkMode ? 'Switch to Clinical Light theme' : 'Switch to Midnight Emerald theme'}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
            darkMode
              ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
              : 'border-gray-300 bg-white text-gray-600 hover:border-primary hover:text-primary'
          }`}
        >
          <span>{darkMode ? '☀' : '☾'}</span>
          <span className="hidden sm:inline">{darkMode ? 'Light' : 'Midnight'}</span>
        </button>
        <button
          type="button"
          onClick={logout}
          className="bg-primary text-white text-sm px-8 py-2 rounded-full hover:opacity-95"
        >
          Logout
        </button>
      </div>
    </div>
  );
};

export default Navbar;
