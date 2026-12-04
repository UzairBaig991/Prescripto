import { useContext, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { assets } from '../assets/assets_frontend/assets';
import { AppContext } from '../Context/AppContext';
import getAssetUrl from '../utils/imageUrl';

const Navbar = () => {
  const navigate = useNavigate();
  const { token, setToken, userProfile, favorites, backendUrl } = useContext(AppContext);

  const [showMenu, setShowMenu] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);

  const avatarUrl = getAssetUrl(userProfile?.image, backendUrl) || assets.profile_pic;

  const logout = () => {
    setToken(null);
    setShowProfileMenu(false);
    setShowMenu(false);
    navigate('/');
  };

  return (
    <div className="flex items-center justify-between text-sm py-4 mb-5 border-b border-b-gray-300">
      <img onClick={() => navigate('/')} className="w-44 cursor-pointer" src={assets.logo} alt="Prescripto Logo" />
      <ul className="hidden md:flex items-start gap-5 font-medium">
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
        <NavLink to="/about">
          <li className="py-1">ABOUT</li>
          <hr className="border-none outline-none h-0.5 bg-primary w-3/5 m-auto hidden" />
        </NavLink>
        <NavLink to="/contact">
          <li className="py-1">CONTACT</li>
          <hr className="border-none outline-none h-0.5 bg-primary w-3/5 m-auto hidden" />
        </NavLink>
      </ul>

      <div className="flex items-center gap-4">
        {token ? (
          <div className="relative hidden items-center gap-2 md:flex">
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
                <span className="max-w-28 truncate text-xs font-medium text-gray-700">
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
              <div className="min-w-52 bg-white border shadow-lg rounded-xl flex flex-col gap-3 p-4">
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
            className="bg-primary text-white px-8 py-3 rounded-full font-light"
          >
            Create account
          </button>
        )}

        <img onClick={() => setShowMenu(true)} className="w-6 md:hidden cursor-pointer" src={assets.menu_icon} alt="Menu" />

        {/* Mobile Menu */}
        <div
          className={`${
            showMenu ? 'fixed w-full' : 'h-0 w-0'
          } md:hidden right-0 top-0 bottom-0 z-20 overflow-hidden bg-white transition-all`}
        >
          <div className="flex items-center justify-between px-5 py-6">
            <img className="w-36" src={assets.logo} alt="Prescripto" />
            <img className="w-7 cursor-pointer" onClick={() => setShowMenu(false)} src={assets.cross_icon} alt="Close" />
          </div>
          <ul className="flex flex-col items-center gap-2 mt-5 px-5 text-lg font-medium">
            <NavLink onClick={() => setShowMenu(false)} to="/">
              <p className="px-4 py-2 rounded inline-block">HOME</p>
            </NavLink>
            <NavLink onClick={() => setShowMenu(false)} to="/doctors">
              <p className="px-4 py-2 rounded inline-block">ALL DOCTORS</p>
            </NavLink>
            <NavLink onClick={() => setShowMenu(false)} to="/health-tools">
              <p className="px-4 py-2 rounded inline-block">HEALTH TOOLS</p>
            </NavLink>
            <NavLink onClick={() => setShowMenu(false)} to="/about">
              <p className="px-4 py-2 rounded inline-block">ABOUT</p>
            </NavLink>
            <NavLink onClick={() => setShowMenu(false)} to="/contact">
              <p className="px-4 py-2 rounded inline-block">CONTACT</p>
            </NavLink>
            {token && (
              <>
                <NavLink onClick={() => setShowMenu(false)} to="/my-profile">
                  <p className="px-4 py-2 rounded inline-block">MY PROFILE</p>
                </NavLink>
                <NavLink onClick={() => setShowMenu(false)} to="/my-appointment">
                  <p className="px-4 py-2 rounded inline-block">MY APPOINTMENTS</p>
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
      </div>
    </div>
  );
};

export default Navbar;
