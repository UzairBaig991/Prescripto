import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import axios from 'axios';
import { NavLink, useNavigate } from 'react-router-dom';
import { assets } from '../assets/assets_frontend/assets';
import { AppContext } from '../Context/AppContext';
import getAssetUrl from '../utils/imageUrl';
import { runThemeTransition } from '../utils/theme';

// How often to look for new alerts (e.g. a waitlisted slot opening up).
const NOTIFICATION_POLL_MS = 45 * 1000;

const Navbar = () => {
  const navigate = useNavigate();
  const { token, setToken, userProfile, favorites, backendUrl } = useContext(AppContext);

  const [showMenu, setShowMenu] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [notifications, setNotifications] = useState([]);
  // index.html applies the saved or system theme before React mounts; start from that.
  const [darkMode, setDarkMode] = useState(() => document.documentElement.classList.contains('dark'));
  const notifRef = useRef(null);
  const profileRef = useRef(null);

  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', darkMode ? '#0a0d18' : '#5f6FFF');
  }, [darkMode]);

  const toggleTheme = (event) => {
    const next = !darkMode;
    localStorage.setItem('prescripto-theme', next ? 'dark' : 'light');
    runThemeTransition(event.currentTarget, () => setDarkMode(next));
  };

  const avatarUrl = getAssetUrl(userProfile?.image, backendUrl) || assets.profile_pic;
  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    if (!token) {
      setNotifications([]);
      return;
    }
    let active = true;
    const loadNotifications = () => {
      if (document.visibilityState === 'hidden') return;
      axios
        .get(`${backendUrl}/api/user/notifications`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        .then(({ data }) => {
          if (active && data.success) setNotifications(data.notifications || []);
        })
        .catch(() => {});
    };
    loadNotifications();
    const timer = setInterval(loadNotifications, NOTIFICATION_POLL_MS);
    document.addEventListener('visibilitychange', loadNotifications);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', loadNotifications);
    };
  }, [backendUrl, token]);

  useEffect(() => {
    if (!showNotifications) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setShowNotifications(false);
    };
    const onClickOut = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setShowNotifications(false);
      }
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClickOut);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClickOut);
    };
  }, [showNotifications]);

  useEffect(() => {
    if (!showProfileMenu) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setShowProfileMenu(false);
    };
    const onClickOut = (e) => {
      if (!profileRef.current?.contains(e.target)) setShowProfileMenu(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClickOut);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClickOut);
    };
  }, [showProfileMenu]);

  // Full-screen menu: no page scroll behind it, and Escape closes it.
  useEffect(() => {
    if (!showMenu) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') setShowMenu(false);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [showMenu]);

  const markAllRead = async () => {
    if (!token || unreadCount === 0) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    try {
      await axios.patch(
        `${backendUrl}/api/user/notifications/read-all`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
    } catch {
      // ignore silently
    }
  };

  const logout = () => {
    setToken(null);
    setShowProfileMenu(false);
    setShowMenu(false);
    navigate('/');
  };

  return (
    <>
    <div className="sticky top-0 z-30 flex items-center justify-between text-sm py-3.5 mb-5 fx-nav border-b px-3 sm:px-4 -mx-2 sm:-mx-4 rounded-b-2xl">
      <img onClick={() => navigate('/')} className="w-28 sm:w-36 xl:w-44 shrink-0 cursor-pointer" src={assets.logo} alt="Prescripto Logo" />
      <ul className="hidden xl:flex items-start gap-4 xl:gap-6 mx-4 font-medium whitespace-nowrap">
        <NavLink to="/">
          <li className="py-1">HOME</li>
          <hr className="border-none outline-none h-0.5 bg-primary w-3/5 m-auto hidden" />
        </NavLink>
        <NavLink to="/doctors">
          <li className="py-1">ALL DOCTORS</li>
          <hr className="border-none outline-none h-0.5 bg-primary w-3/5 m-auto hidden" />
        </NavLink>
        <NavLink to="/health-tools">
          <li className="py-1">HEALTH TOOLS</li>
          <hr className="border-none outline-none h-0.5 bg-primary w-3/5 m-auto hidden" />
        </NavLink>
        <NavLink to="/symptom-checker">
          <li className="py-1">SYMPTOM CHECKER</li>
          <hr className="border-none outline-none h-0.5 bg-primary w-3/5 m-auto hidden" />
        </NavLink>
        <NavLink to="/about">
          <li className="py-1">ABOUT</li>
          <hr className="border-none outline-none h-0.5 bg-primary w-3/5 m-auto hidden" />
        </NavLink>
        <NavLink to="/contact">
          <li className="py-1">CONTACT</li>
          <hr className="border-none outline-none h-0.5 bg-primary w-3/5 m-auto hidden" />
        </NavLink>
      </ul>

      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event('prescripto:open-command'))}
          title="Quick Search (Ctrl + K)"
          className="hidden 2xl:inline-flex items-center gap-2 rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs text-gray-500 hover:border-primary hover:text-primary transition"
        >
          <span>Search…</span>
          <kbd className="rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-medium text-gray-500">Ctrl K</kbd>
        </button>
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
        {token && (
          <div ref={notifRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setShowNotifications((prev) => !prev);
                setShowProfileMenu(false);
              }}
              aria-label="Notifications"
              aria-expanded={showNotifications}
              className="relative flex h-9 w-9 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-600 hover:border-primary hover:text-primary transition"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
                />
              </svg>
              {unreadCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-white">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {showNotifications && (
              <div className="fx-menu fx-solid absolute right-0 top-full z-30 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border bg-white shadow-xl">
                <div className="flex items-center justify-between border-b px-4 py-2.5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-700">Notifications</p>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={markAllRead}
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="max-h-72 overflow-y-auto divide-y">
                  {notifications.length === 0 ? (
                    <p className="px-4 py-8 text-center text-xs text-gray-500">No notifications yet.</p>
                  ) : (
                    notifications.map((item) => (
                      <div
                        key={item._id}
                        className={`px-4 py-3 text-xs ${item.read ? 'bg-white' : 'bg-indigo-50/40'}`}
                      >
                        <p className="font-semibold text-gray-900">{item.title}</p>
                        <p className="mt-0.5 text-gray-600">{item.message}</p>
                        <p className="mt-1 text-[10px] text-gray-400">
                          {new Date(item.createdAt).toLocaleString()}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        )}
        {token ? (
          <div ref={profileRef} className="relative hidden items-center gap-2 md:flex">
            <button
              type="button"
              onClick={() => setShowProfileMenu((visible) => !visible)}
              aria-expanded={showProfileMenu}
              className="flex items-center gap-2"
            >
              <img
                className="w-8 h-8 rounded-full object-cover border border-gray-200"
                src={avatarUrl}
                alt={userProfile?.name || 'Profile'}
                onError={(e) => {
                  e.currentTarget.src = assets.profile_pic;
                }}
              />
              {userProfile?.name && (
                <span className="hidden max-w-28 truncate text-xs min-[1400px]:inline font-medium text-gray-700">
                  {userProfile.name}
                </span>
              )}
              <img className="w-2.5" src={assets.dropdown_icon} alt="" />
            </button>
            <div
              className={`absolute right-0 top-full z-20 pt-3 text-sm font-medium text-gray-600 ${
                showProfileMenu ? 'block' : 'hidden'
              }`}
            >
              <div className="fx-menu fx-solid min-w-52 bg-white border shadow-lg rounded-xl flex flex-col gap-3 p-4">
                <button
                  type="button"
                  onClick={() => {
                    navigate('/dashboard');
                    setShowProfileMenu(false);
                  }}
                  className="text-left font-semibold text-primary hover:underline"
                >
                  My Health Hub
                </button>
                <button
                  type="button"
                  onClick={() => {
                    navigate('/my-profile');
                    setShowProfileMenu(false);
                  }}
                  className="text-left hover:text-primary"
                >
                  My Profile & Health Info
                </button>
                <button
                  type="button"
                  onClick={() => {
                    navigate('/my-appointment');
                    setShowProfileMenu(false);
                  }}
                  className="text-left hover:text-primary"
                >
                  My Appointments
                </button>
                <button
                  type="button"
                  onClick={() => {
                    navigate('/records');
                    setShowProfileMenu(false);
                  }}
                  className="text-left hover:text-primary"
                >
                  Medical Records
                </button>
                <button
                  type="button"
                  onClick={() => {
                    navigate('/family');
                    setShowProfileMenu(false);
                  }}
                  className="text-left hover:text-primary"
                >
                  Family
                </button>
                <button
                  type="button"
                  onClick={() => {
                    navigate('/billing');
                    setShowProfileMenu(false);
                  }}
                  className="text-left hover:text-primary"
                >
                  Billing &amp; Receipts
                </button>
                <button
                  type="button"
                  onClick={() => {
                    navigate('/saved-doctors');
                    setShowProfileMenu(false);
                  }}
                  className="text-left hover:text-primary flex items-center justify-between"
                >
                  <span>Saved Doctors</span>
                  {favorites.length > 0 && (
                    <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs text-primary">
                      {favorites.length}
                    </span>
                  )}
                </button>
                <hr />
                <button type="button" onClick={logout} className="text-left text-red-600 hover:text-red-700">
                  Logout
                </button>
              </div>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="whitespace-nowrap bg-primary text-white px-3.5 sm:px-6 py-2 sm:py-2.5 rounded-full text-xs sm:text-sm font-medium"
          >
            Create account
          </button>
        )}

        <button type="button" onClick={() => setShowMenu(true)} aria-label="Open menu" className="shrink-0 p-1.5 xl:hidden">
          <img className="w-6" src={assets.menu_icon} alt="Menu" />
        </button>
      </div>
    </div>

    {/* Outside the bar on purpose: the bar's backdrop blur would trap a fixed
        element inside it and squash this full-screen menu to the bar's height. */}
    {showMenu && (
      <div
        className="fx-menu fixed inset-0 z-50 overflow-y-auto bg-white pb-10 xl:hidden"
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
      >
        <div className="flex items-center justify-between px-5 py-6">
          <img className="w-36" src={assets.logo} alt="Prescripto" />
          <button type="button" onClick={() => setShowMenu(false)} aria-label="Close menu" className="p-2">
            <img className="w-6" src={assets.cross_icon} alt="Close" />
          </button>
        </div>
        <ul className="fx-stagger flex flex-col items-center gap-2 mt-5 px-5 text-lg font-medium">
          <NavLink onClick={() => setShowMenu(false)} to="/">
            <p className="px-4 py-2 rounded inline-block">HOME</p>
          </NavLink>
          <NavLink onClick={() => setShowMenu(false)} to="/doctors">
            <p className="px-4 py-2 rounded inline-block">ALL DOCTORS</p>
          </NavLink>
          <NavLink onClick={() => setShowMenu(false)} to="/health-tools">
            <p className="px-4 py-2 rounded inline-block">HEALTH TOOLS</p>
          </NavLink>
          <NavLink onClick={() => setShowMenu(false)} to="/symptom-checker">
            <p className="px-4 py-2 rounded inline-block">SYMPTOM CHECKER</p>
          </NavLink>
          <NavLink onClick={() => setShowMenu(false)} to="/about">
            <p className="px-4 py-2 rounded inline-block">ABOUT</p>
          </NavLink>
          <NavLink onClick={() => setShowMenu(false)} to="/contact">
            <p className="px-4 py-2 rounded inline-block">CONTACT</p>
          </NavLink>
          {token && (
            <>
              <NavLink onClick={() => setShowMenu(false)} to="/dashboard">
                <p className="px-4 py-2 rounded inline-block">MY HEALTH HUB</p>
              </NavLink>
              <NavLink onClick={() => setShowMenu(false)} to="/my-profile">
                <p className="px-4 py-2 rounded inline-block">MY PROFILE</p>
              </NavLink>
              <NavLink onClick={() => setShowMenu(false)} to="/my-appointment">
                <p className="px-4 py-2 rounded inline-block">MY APPOINTMENTS</p>
              </NavLink>
              <NavLink onClick={() => setShowMenu(false)} to="/records">
                <p className="px-4 py-2 rounded inline-block">MEDICAL RECORDS</p>
              </NavLink>
              <NavLink onClick={() => setShowMenu(false)} to="/family">
                <p className="px-4 py-2 rounded inline-block">FAMILY</p>
              </NavLink>
              <NavLink onClick={() => setShowMenu(false)} to="/billing">
                <p className="px-4 py-2 rounded inline-block">BILLING</p>
              </NavLink>
              <NavLink onClick={() => setShowMenu(false)} to="/saved-doctors">
                <p className="px-4 py-2 rounded inline-block">SAVED DOCTORS</p>
              </NavLink>
              <button type="button" onClick={logout} className="px-4 py-2 text-red-600">
                LOG OUT
              </button>
            </>
          )}
        </ul>
      </div>
    )}
    </>
  );
};

export default Navbar;
