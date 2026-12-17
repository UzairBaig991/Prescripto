import { lazy, Suspense, useEffect } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import './index.css';
import './styles/effects.css';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import AnnouncementBar from './components/AnnouncementBar';
import NetworkStatusBanner from './components/NetworkStatusBanner';
import CommandPalette from './components/CommandPalette';
import ScrollToTop from './components/ScrollToTop';
import WhatsAppWidget from './components/WhatsAppWidget';
import Home from './pages/Home';
import { startSpotlight } from './utils/spotlight';

// Route-level code splitting: each page loads only when first visited.
const Login = lazy(() => import('./pages/Login'));
const About = lazy(() => import('./pages/About'));
const Contact = lazy(() => import('./pages/Contact'));
const MyProfile = lazy(() => import('./pages/MyProfile'));
const MyAppointments = lazy(() => import('./pages/MyAppointments'));
const MedicalRecords = lazy(() => import('./pages/MedicalRecords'));
const Family = lazy(() => import('./pages/Family'));
const Billing = lazy(() => import('./pages/Billing'));
const Appointment = lazy(() => import('./pages/Appointment'));
const Doctors = lazy(() => import('./pages/Doctors'));
const SavedDoctors = lazy(() => import('./pages/SavedDoctors'));
const HealthTools = lazy(() => import('./pages/HealthTools'));
const PatientDashboard = lazy(() => import('./pages/PatientDashboard'));
const SymptomChecker = lazy(() => import('./pages/SymptomChecker'));
const VerifyDocument = lazy(() => import('./pages/VerifyDocument'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const NotFound = lazy(() => import('./pages/NotFound'));

const PageLoader = () => (
  <div className="flex min-h-[50vh] items-center justify-center" role="status" aria-live="polite">
    <span className="h-9 w-9 animate-spin rounded-full border-4 border-gray-200 border-t-primary" />
    <span className="sr-only">Loading page…</span>
  </div>
);

const App = () => {
  const { pathname } = useLocation();
  // A new key replays the page animation and gives each doctor a fresh booking
  // form. /doctors keeps one key so switching speciality preserves filters.
  const pageKey = pathname.startsWith('/doctors') ? '/doctors' : pathname;

  useEffect(() => startSpotlight(), []);

  return (
    <div className="mx-4 sm:mx-[10%]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>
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
      <main id="main-content">
        <Suspense fallback={<PageLoader />}>
          <div key={pageKey} className="fx-page">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/dashboard" element={<PatientDashboard />} />
            <Route path="/doctors" element={<Doctors />} />
            <Route path="/doctors/:speciality" element={<Doctors />} />
            <Route path="/login" element={<Login />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/about" element={<About />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/my-profile" element={<MyProfile />} />
            <Route path="/my-appointment" element={<MyAppointments />} />
            <Route path="/records" element={<MedicalRecords />} />
            <Route path="/family" element={<Family />} />
            <Route path="/billing" element={<Billing />} />
            <Route path="/saved-doctors" element={<SavedDoctors />} />
            <Route path="/health-tools" element={<HealthTools />} />
            <Route path="/symptom-checker" element={<SymptomChecker />} />
            <Route path="/appointment/:docId" element={<Appointment />} />
            <Route path="/verify" element={<VerifyDocument />} />
            <Route path="/verify/:bookingRef" element={<VerifyDocument />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
          </div>
        </Suspense>
      </main>
      <Footer />
      <CommandPalette />
      <ScrollToTop />
      <WhatsAppWidget />
    </div>
  );
};

export default App;
