import { Routes, Route } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import './index.css';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import AnnouncementBar from './components/AnnouncementBar';
import NetworkStatusBanner from './components/NetworkStatusBanner';
import CommandPalette from './components/CommandPalette';
import ScrollToTop from './components/ScrollToTop';
import WhatsAppWidget from './components/WhatsAppWidget';
import Home from './pages/Home';
import Login from './pages/Login';
import About from './pages/About';
import Contact from './pages/Contact';
import MyProfile from './pages/MyProfile';
import MyAppointments from './pages/MyAppointments';
import Appointment from './pages/Appointment';
import Doctors from './pages/Doctors';
import SavedDoctors from './pages/SavedDoctors';
import HealthTools from './pages/HealthTools';
import PatientDashboard from './pages/PatientDashboard';
import SymptomChecker from './pages/SymptomChecker';
import NotFound from './pages/NotFound';

const App = () => {
  return (
    <div className="mx-4 sm:mx-[10%]">
      <ToastContainer
        position="bottom-left"
        autoClose={2800}
        limit={2}
        hideProgressBar
        newestOnTop
        closeOnClick
        pauseOnFocusLoss={false}
        theme="light"
      />
      <Navbar />
      <NetworkStatusBanner />
      <AnnouncementBar />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/dashboard" element={<PatientDashboard />} />
        <Route path="/doctors" element={<Doctors />} />
        <Route path="/doctors/:speciality" element={<Doctors />} />
        <Route path="/login" element={<Login />} />
        <Route path="/about" element={<About />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/my-profile" element={<MyProfile />} />
        <Route path="/my-appointment" element={<MyAppointments />} />
        <Route path="/saved-doctors" element={<SavedDoctors />} />
        <Route path="/health-tools" element={<HealthTools />} />
        <Route path="/symptom-checker" element={<SymptomChecker />} />
        <Route path="/appointment/:docId" element={<Appointment />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      <Footer />
      <CommandPalette />
      <ScrollToTop />
      <WhatsAppWidget />
    </div>
  );
};

export default App;
