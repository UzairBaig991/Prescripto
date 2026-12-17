import { useContext, useLayoutEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { assets } from '../assets/assets';
import { AdminContext } from '../context/AdminContext';
import { DoctorContext } from '../context/DoctorContext';
import { runThemeTransition } from '../utils/theme';

const Navbar = () => {
  const { aToken, setAToken, aRole, aName, isOwner, homePath } = useContext(AdminContext);
  const { dToken, setDToken } = useContext(DoctorContext);
  const navigate = useNavigate();
  // index.html applies the saved or system theme before React mounts; start from that.
  const [darkMode, setDarkMode] = useState(() => document.documentElement.classList.contains('dark'));

  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', darkMode ? '#0a0d18' : '#5f6FFF');
  }, [darkMode]);

  const toggleTheme = (event) => {
    const next = !darkMode;
    localStorage.setItem('prescripto-admin-theme', next ? 'dark' : 'light');
    runThemeTransition(event.currentTarget, () => setDarkMode(next));
  };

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
    <div className="sticky top-0 z-30 flex justify-between items-center px-4 sm:px-10 py-3 border-b fx-nav">
      <div className="flex items-center gap-2 text-xs">
        <img
          onClick={() => navigate(aToken ? homePath : '/doctor-dashboard')}
          className="w-36 sm:w-40 cursor-pointer"
          src={assets.admin_logo}
          alt="Prescripto"
        />
        <p className="hidden sm:block border px-2.5 py-0.5 rounded-full border-gray-500 text-gray-600 font-medium">
          {!aToken ? 'Doctor' : isOwner ? 'Admin' : `${aName} · ${aRole === 'lab' ? 'Lab technician' : aRole.charAt(0).toUpperCase() + aRole.slice(1)}`}
        </p>
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          role="switch"
          aria-checked={darkMode}
          onClick={toggleTheme}
          aria-label="Dark mode"
          title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          className="theme-switch"
        >
          <span className="theme-switch__icon theme-switch__icon--sun" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
            </svg>
          </span>
          <span className="theme-switch__icon theme-switch__icon--moon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="currentColor">
              <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
            </svg>
          </span>
          <span className="theme-switch__thumb" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={logout}
          className="bg-primary text-white text-sm px-5 sm:px-8 py-2 rounded-full"
        >
          Logout
        </button>
      </div>
    </div>
  );
};

export default Navbar;
