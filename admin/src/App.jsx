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
import DoctorDashboard from './pages/Doctor/DoctorDashboard';
import DoctorAppointments from './pages/Doctor/DoctorAppointments';
import DoctorProfile from './pages/Doctor/DoctorProfile';

const App = () => {
  const { aToken, setAToken } = useContext(AdminContext);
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
          {aToken ? (
            <>
              <Route path="/" element={<Navigate to="/admin-dashboard" replace />} />
              <Route path="/admin-dashboard" element={<Dashboard />} />
              <Route path="/all-appointments" element={<AllAppointments />} />
              <Route path="/add-doctor" element={<AddDoctor />} />
              <Route path="/doctor-list" element={<DoctorsList />} />
              <Route path="/patients" element={<PatientsList />} />
              <Route path="/messages" element={<Messages />} />
              <Route path="/communications" element={<Settings />} />
              <Route path="/announcements" element={<Announcements />} />
              <Route path="*" element={<Navigate to="/admin-dashboard" replace />} />
            </>
          ) : (
            <>
              <Route path="/" element={<Navigate to="/doctor-dashboard" replace />} />
              <Route path="/doctor-dashboard" element={<DoctorDashboard />} />
              <Route path="/doctor-appointments" element={<DoctorAppointments />} />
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
