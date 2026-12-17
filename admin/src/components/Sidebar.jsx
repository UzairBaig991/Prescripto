import { useContext } from 'react';
import { NavLink } from 'react-router-dom';
import { AdminContext } from '../context/AdminContext';
import { DoctorContext } from '../context/DoctorContext';
import { assets } from '../assets/assets';

const linkClass = ({ isActive }) =>
  `flex items-center gap-3 py-3 px-3 md:px-9 md:min-w-72 cursor-pointer transition ${
    isActive ? 'bg-[#F2F3FF] border-r-4 border-primary font-medium text-gray-900' : 'hover:bg-gray-50'
  }`;

const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' };
const icons = {
  lab: <path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7.5 15h9" />,
  pill: <path d="M10.5 20.5a5 5 0 0 1-7-7l10-10a5 5 0 0 1 7 7zM8.5 8.5l7 7" />,
  box: <path d="M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8" />,
  out: <path d="M4 5h16v14H4zM8 12h8M13 9l3 3-3 3" />,
  speed: <path d="M4 18a9 9 0 1 1 16 0M12 14l4-5" />,
  tag: <path d="M4 4h8l8 8-8 8-8-8zM8.5 8.5h.01" />,
  lock: <path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3" />,
  queue: <path d="M4 20V9l8-5 8 5v11M9 20v-6h6v6M4 20h16" />,
  cash: <path d="M3 7h18v10H3zM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM6 10v4M18 10v4" />,
  receipt: <path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" />,
  chart: <path d="M4 20h16M7 16v-5M12 16V6M17 16v-8" />,
  wallet: <path d="M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 7a2 2 0 0 1 2-2h10v2M16 13.5h.01" />,
  staff: <path d="M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.5a6.5 6.5 0 0 1 3.5 5.5" />,
  log: <path d="M12 8v4l3 2M3.5 12a8.5 8.5 0 1 0 2.5-6L3.5 8.5M3.5 4v4.5H8" />,
};

const Item = ({ to, label, image, icon, color }) => (
  <NavLink className={linkClass} to={to} title={label}>
    {icon ? (
      <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0" aria-hidden="true" {...stroke}>{icons[icon]}</svg>
    ) : (
      <img src={image} alt="" className={color ? 'h-6 w-6 rounded-md' : undefined} data-color-icon={color || undefined} />
    )}
    <span className="sr-only md:not-sr-only">{label}</span>
  </NavLink>
);

const Heading = ({ children }) => (
  <li className="hidden px-9 pb-1 pt-5 text-xs font-semibold text-gray-500 md:block">{children}</li>
);

const Sidebar = () => {
  const { aToken, isOwner, canManageMoney, canReceive, canRunLab, canRunPharmacy, canUseDesk } = useContext(AdminContext);
  const { dToken } = useContext(DoctorContext);

  return (
    <nav aria-label="Main" className="fx-nav sticky top-[61px] min-h-[calc(100vh-61px)] self-stretch border-r shrink-0">
      {aToken && (
        <ul className="mb-8 mt-5 text-[#515151]">
          {isOwner && (
            <>
              <Item to="/admin-dashboard" label="Dashboard" image={assets.home_icon} />
              <Item to="/front-desk" label="Front Desk" icon="queue" />
              <Item to="/all-appointments" label="Appointments" image={assets.appointment_icon} />
              <Item to="/add-doctor" label="Add Doctor" image={assets.add_icon} />
              <Item to="/doctor-list" label="Doctors List" image={assets.people_icon} />
              <Item to="/patients" label="Patients" image={assets.patients_icon || assets.people_icon} color />
              <Item to="/messages" label="Messages" image={assets.appointment_icon} />
              <Item to="/communications" label="Email & WhatsApp" image={assets.home_icon} />
              <Item to="/announcements" label="Announcements" image={assets.add_icon} />
            </>
          )}
          {!isOwner && canReceive && <Item to="/front-desk" label="Front Desk" icon="queue" />}
          {canRunLab && <Item to="/lab" label="Lab" icon="lab" />}
          {canRunPharmacy && <Item to="/pharmacy" label="Pharmacy" icon="pill" />}
          {canRunPharmacy && <Item to="/medicine-stock" label="Medicine Stock" icon="box" />}
          {canManageMoney && <Item to="/performance" label="Performance" icon="speed" />}
          {canUseDesk && (
            <>
              <Heading>Billing</Heading>
              <Item to="/cash-desk" label="Cash Desk" icon="cash" />
              <Item to="/payments" label="Payments" icon="receipt" />
            </>
          )}
          {canManageMoney && <Item to="/price-list" label="Price List" icon="tag" />}
          {canManageMoney && <Item to="/expenses" label="Expenses" icon="out" />}
          {canManageMoney && <Item to="/income" label="Income Report" icon="chart" />}
          {isOwner && (
            <>
              <Item to="/payment-methods" label="Payment Methods" icon="wallet" />
              <Item to="/staff" label="Staff Accounts" icon="staff" />
              <Item to="/activity" label="Activity Log" icon="log" />
            </>
          )}
          <Item to="/security" label="Sign-in Security" icon="lock" />
        </ul>
      )}

      {dToken && !aToken && (
        <ul className="mt-5 text-[#515151]">
          <Item to="/doctor-dashboard" label="Dashboard" image={assets.home_icon} />
          <Item to="/today" label="Today" icon="queue" />
          <Item to="/lab-results" label="Lab Results" icon="lab" />
          <Item to="/doctor-appointments" label="My Appointments" image={assets.appointment_icon} />
          <Item to="/doctor-earnings" label="My Earnings" icon="cash" />
          <Item to="/doctor-profile" label="My Profile" image={assets.people_icon} />
        </ul>
      )}
    </nav>
  );
};

export default Sidebar;
