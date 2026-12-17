import { useContext, useEffect } from 'react';
import axios from 'axios';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ToastContainer, toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { AdminContext } from './context/AdminContext';
import { DoctorContext } from './context/DoctorContext';
import { startSpotlight } from './utils/spotlight';
import Login from './pages/Login';
import Navbar from './components/Navbar';
import Sidebar from './components/Sidebar';
import Dashboard from './pages/Admin/Dashboard';
import AllAppointments from './pages/Admin/AllAppointments';
import AddDoctor from './pages/Admin/AddDoctor';
import DoctorsList from './pages/Admin/DoctorsList';
import PatientsList from './pages/Admin/PatientsList';
import Messages from './pages/Admin/Messages';
import Settings from './pages/Admin/Settings';
import Announcements from './pages/Admin/Announcements';
import FrontDesk from './pages/FrontDesk';
import DoctorToday from './pages/Doctor/DoctorToday';
import CashDesk from './pages/Finance/CashDesk';
import Payments from './pages/Finance/Payments';
import Reports from './pages/Finance/Reports';
import PaymentAccounts from './pages/Finance/PaymentAccounts';
import Staff from './pages/Finance/Staff';
import ActivityLog from './pages/Finance/ActivityLog';
import DoctorEarnings from './pages/Doctor/DoctorEarnings';
import DoctorDashboard from './pages/Doctor/DoctorDashboard';
import DoctorAppointments from './pages/Doctor/DoctorAppointments';
import DoctorProfile from './pages/Doctor/DoctorProfile';

const App = () => {
  const { aToken, setAToken, isOwner, canManageMoney, canReceive, homePath } = useContext(AdminContext);
  const { dToken, setDToken } = useContext(DoctorContext);
  const { pathname } = useLocation();

  useEffect(() => startSpotlight(), []);

  // An expired or revoked session goes back to the sign-in page with a clear
  // message, instead of every request failing with its own error.
  useEffect(() => {
    if (!aToken && !dToken) return undefined;
    const interceptor = axios.interceptors.response.use(
      (response) => response,
      (error) => {
        const headers = error.config?.headers || {};
        if (error.response?.status === 401) {
          const endSession = (key, clear) => {
            localStorage.removeItem(key);
            clear('');
            toast.info('Your session has ended. Please sign in again.', { toastId: 'session-ended' });
          };
          if (aToken && headers.atoken === aToken) endSession('aToken', setAToken);
          if (dToken && headers.dtoken === dToken) endSession('dToken', setDToken);
        }
        return Promise.reject(error);
      }
    );
    return () => axios.interceptors.response.eject(interceptor);
  }, [aToken, dToken, setAToken, setDToken]);

  const toastProps = {
    position: 'bottom-right',
    autoClose: 2800,
    limit: 2,
    hideProgressBar: true,
    newestOnTop: true,
    pauseOnFocusLoss: false,
  };

  if (!aToken && !dToken) {
    return (
      <>
        <Login />
        <ToastContainer {...toastProps} />
      </>
    );
  }

  return (
    <div className="min-h-screen">
      <ToastContainer {...toastProps} />
      <Navbar />
      <div className="flex items-start">
        <Sidebar />
        <div key={pathname} className="fx-page flex min-w-0 flex-1 items-start [&>*]:min-w-0">
        <Routes>
          {aToken && !isOwner ? (
            <>
              <Route path="/cash-desk" element={<CashDesk />} />
              <Route path="/payments" element={<Payments />} />
              {canManageMoney && <Route path="/income" element={<Reports />} />}
              {canReceive && <Route path="/front-desk" element={<FrontDesk />} />}
              <Route path="*" element={<Navigate to={homePath} replace />} />
            </>
          ) : aToken ? (
            <>
              <Route path="/" element={<Navigate to="/admin-dashboard" replace />} />
              <Route path="/admin-dashboard" element={<Dashboard />} />
              <Route path="/all-appointments" element={<AllAppointments />} />
              <Route path="/front-desk" element={<FrontDesk />} />
              <Route path="/add-doctor" element={<AddDoctor />} />
              <Route path="/doctor-list" element={<DoctorsList />} />
              <Route path="/patients" element={<PatientsList />} />
              <Route path="/messages" element={<Messages />} />
              <Route path="/communications" element={<Settings />} />
              <Route path="/announcements" element={<Announcements />} />
              <Route path="/cash-desk" element={<CashDesk />} />
              <Route path="/payments" element={<Payments />} />
              <Route path="/income" element={<Reports />} />
              <Route path="/payment-methods" element={<PaymentAccounts />} />
              <Route path="/staff" element={<Staff />} />
              <Route path="/activity" element={<ActivityLog />} />
              <Route path="*" element={<Navigate to="/admin-dashboard" replace />} />
            </>
          ) : (
            <>
              <Route path="/" element={<Navigate to="/doctor-dashboard" replace />} />
              <Route path="/doctor-dashboard" element={<DoctorDashboard />} />
              <Route path="/today" element={<DoctorToday />} />
              <Route path="/doctor-appointments" element={<DoctorAppointments />} />
              <Route path="/doctor-earnings" element={<DoctorEarnings />} />
              <Route path="/doctor-profile" element={<DoctorProfile />} />
              <Route path="*" element={<Navigate to="/doctor-dashboard" replace />} />
            </>
          )}
        </Routes>
        </div>
      </div>
    </div>
  );
};

export default App;
