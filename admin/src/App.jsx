import { useContext } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { AdminContext } from './context/AdminContext';
import { DoctorContext } from './context/DoctorContext';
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
  const { aToken } = useContext(AdminContext);
  const { dToken } = useContext(DoctorContext);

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
    <div className="bg-[#F8F9FD] min-h-screen">
      <ToastContainer {...toastProps} />
      <Navbar />
      <div className="flex items-start">
        <Sidebar />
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
  );
};

export default App;
