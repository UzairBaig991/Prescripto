import { useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import { assets } from '../assets/assets';
import { AdminContext } from '../context/AdminContext';
import { DoctorContext } from '../context/DoctorContext';

const Navbar = () => {
  const { aToken, setAToken } = useContext(AdminContext);
  const { dToken, setDToken } = useContext(DoctorContext);
  const navigate = useNavigate();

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
    <div className="flex justify-between items-center px-4 sm:px-10 py-3 border-b bg-white">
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
      <button
        type="button"
        onClick={logout}
        className="bg-primary text-white text-sm px-8 py-2 rounded-full hover:opacity-95"
      >
        Logout
      </button>
    </div>
  );
};

export default Navbar;
