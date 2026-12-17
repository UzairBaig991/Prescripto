import { lazy, Suspense, useContext, useEffect } from 'react';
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

// Each page loads when it is first opened.
const Dashboard = lazy(() => import('./pages/Admin/Dashboard'));
const AllAppointments = lazy(() => import('./pages/Admin/AllAppointments'));
const AddDoctor = lazy(() => import('./pages/Admin/AddDoctor'));
const DoctorsList = lazy(() => import('./pages/Admin/DoctorsList'));
const PatientsList = lazy(() => import('./pages/Admin/PatientsList'));
const Messages = lazy(() => import('./pages/Admin/Messages'));
const Settings = lazy(() => import('./pages/Admin/Settings'));
const Announcements = lazy(() => import('./pages/Admin/Announcements'));
const Lab = lazy(() => import('./pages/Lab'));
const Pharmacy = lazy(() => import('./pages/Pharmacy'));
const MedicineStock = lazy(() => import('./pages/MedicineStock'));
const Expenses = lazy(() => import('./pages/Finance/Expenses'));
const Security = lazy(() => import('./pages/Security'));
const WaitingRoom = lazy(() => import('./pages/WaitingRoom'));
const PriceList = lazy(() => import('./pages/Finance/PriceList'));
const Performance = lazy(() => import('./pages/Finance/Performance'));
const DoctorLab = lazy(() => import('./pages/Doctor/DoctorLab'));
const FrontDesk = lazy(() => import('./pages/FrontDesk'));
const DoctorToday = lazy(() => import('./pages/Doctor/DoctorToday'));
const CashDesk = lazy(() => import('./pages/Finance/CashDesk'));
const Payments = lazy(() => import('./pages/Finance/Payments'));
const Reports = lazy(() => import('./pages/Finance/Reports'));
const PaymentAccounts = lazy(() => import('./pages/Finance/PaymentAccounts'));
const Staff = lazy(() => import('./pages/Finance/Staff'));
const ActivityLog = lazy(() => import('./pages/Finance/ActivityLog'));
const DoctorEarnings = lazy(() => import('./pages/Doctor/DoctorEarnings'));
const DoctorDashboard = lazy(() => import('./pages/Doctor/DoctorDashboard'));
const DoctorAppointments = lazy(() => import('./pages/Doctor/DoctorAppointments'));
const DoctorProfile = lazy(() => import('./pages/Doctor/DoctorProfile'));

const App = () => {
  const { aToken, setAToken, isOwner, canManageMoney, canReceive, canRunLab, canRunPharmacy, canUseDesk, homePath } = useContext(AdminContext);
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
        <Suspense fallback={<p role="status" className="m-10 text-sm text-gray-500">Loading…</p>}>
        <Routes>
          {aToken && !isOwner ? (
            <>
              <Route path="/security" element={<Security />} />
              {canRunLab && <Route path="/lab" element={<Lab />} />}
              {canRunPharmacy && <Route path="/pharmacy" element={<Pharmacy />} />}
              {canRunPharmacy && <Route path="/medicine-stock" element={<MedicineStock />} />}
              {canManageMoney && <Route path="/expenses" element={<Expenses />} />}
              {canUseDesk && <Route path="/cash-desk" element={<CashDesk />} />}
              {canUseDesk && <Route path="/payments" element={<Payments />} />}
              {canManageMoney && <Route path="/performance" element={<Performance />} />}
              {canManageMoney && <Route path="/price-list" element={<PriceList />} />}
              {canReceive && <Route path="/waiting-room" element={<WaitingRoom />} />}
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
              <Route path="/waiting-room" element={<WaitingRoom />} />
              <Route path="/lab" element={<Lab />} />
              <Route path="/pharmacy" element={<Pharmacy />} />
              <Route path="/medicine-stock" element={<MedicineStock />} />
              <Route path="/expenses" element={<Expenses />} />
              <Route path="/performance" element={<Performance />} />
              <Route path="/price-list" element={<PriceList />} />
              <Route path="/security" element={<Security />} />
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
              <Route path="/lab-results" element={<DoctorLab />} />
              <Route path="/doctor-appointments" element={<DoctorAppointments />} />
              <Route path="/doctor-earnings" element={<DoctorEarnings />} />
              <Route path="/doctor-profile" element={<DoctorProfile />} />
              <Route path="*" element={<Navigate to="/doctor-dashboard" replace />} />
            </>
          )}
        </Routes>
        </Suspense>
        </div>
      </div>
    </div>
  );
};

export default App;
