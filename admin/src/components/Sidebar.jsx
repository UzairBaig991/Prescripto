import { useContext } from 'react';
import { NavLink } from 'react-router-dom';
import { AdminContext } from '../context/AdminContext';
import { DoctorContext } from '../context/DoctorContext';
import { assets } from '../assets/assets';

const linkClass = ({ isActive }) =>
  `flex items-center gap-3 py-3.5 px-3 md:px-9 md:min-w-72 cursor-pointer transition ${
    isActive ? 'bg-[#F2F3FF] border-r-4 border-primary font-medium text-gray-900' : 'hover:bg-gray-50'
  }`;

const Sidebar = () => {
  const { aToken } = useContext(AdminContext);
  const { dToken } = useContext(DoctorContext);

  return (
    <div className="fx-nav sticky top-[61px] min-h-[calc(100vh-61px)] self-stretch border-r shrink-0">
      {aToken && (
        <ul className="text-[#515151] mt-5">
          <NavLink className={linkClass} to="/admin-dashboard">
            <img src={assets.home_icon} alt="" />
            <p className="hidden md:block">Dashboard</p>
          </NavLink>
          <NavLink className={linkClass} to="/all-appointments">
            <img src={assets.appointment_icon} alt="" />
            <p className="hidden md:block">Appointments</p>
          </NavLink>
          <NavLink className={linkClass} to="/add-doctor">
            <img src={assets.add_icon} alt="" />
            <p className="hidden md:block">Add Doctor</p>
          </NavLink>
          <NavLink className={linkClass} to="/doctor-list">
            <img src={assets.people_icon} alt="" />
            <p className="hidden md:block">Doctors List</p>
          </NavLink>
          <NavLink className={linkClass} to="/patients">
            <img src={assets.patients_icon || assets.people_icon} alt="" className="w-6 h-6 rounded-md" data-color-icon />
            <p className="hidden md:block">Patients</p>
          </NavLink>
          <NavLink className={linkClass} to="/messages">
            <img src={assets.appointment_icon} alt="" />
            <p className="hidden md:block">Messages</p>
          </NavLink>
          <NavLink className={linkClass} to="/communications">
            <img src={assets.home_icon} alt="" />
            <p className="hidden md:block">Email &amp; WhatsApp</p>
          </NavLink>
          <NavLink className={linkClass} to="/announcements">
            <img src={assets.add_icon} alt="" />
            <p className="hidden md:block">Announcements</p>
          </NavLink>
        </ul>
      )}

      {dToken && !aToken && (
        <ul className="text-[#515151] mt-5">
          <NavLink className={linkClass} to="/doctor-dashboard">
            <img src={assets.home_icon} alt="" />
            <p className="hidden md:block">Dashboard</p>
          </NavLink>
          <NavLink className={linkClass} to="/doctor-appointments">
            <img src={assets.appointment_icon} alt="" />
            <p className="hidden md:block">My Appointments</p>
          </NavLink>
          <NavLink className={linkClass} to="/doctor-profile">
            <img src={assets.people_icon} alt="" />
            <p className="hidden md:block">My Profile</p>
          </NavLink>
        </ul>
      )}
    </div>
  );
};

export default Sidebar;
