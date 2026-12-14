import { createContext, useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';

export const AppContext = createContext();

const AppContextProvider = (props) => {
  const currencySymbol = 'Rs.';
  const backendUrl = (import.meta.env.VITE_BACKEND_URL || 'http://localhost:4000').replace(/\/+$/, '');

  const [doctors, setDoctors] = useState([]);
  const [doctorsLoading, setDoctorsLoading] = useState(true);
  const [token, setToken] = useState(localStorage.getItem('token') || null);
  const [userProfile, setUserProfile] = useState(null);
  const [favorites, setFavorites] = useState([]);

  const getDoctorsData = useCallback(async () => {
    try {
      const { data } = await axios.get(`${backendUrl}/api/doctor/list`);
      if (data.success) {
        setDoctors(data.doctors);
      } else {
        toast.error(data.message);
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to load doctors. Please try again later.');
    } finally {
      setDoctorsLoading(false);
    }
  }, [backendUrl]);

  const loadUserProfile = useCallback(async () => {
    if (!token) {
      setUserProfile(null);
      setFavorites([]);
      return;
    }
    try {
      const { data } = await axios.get(`${backendUrl}/api/user/get-profile`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (data.success && data.userData) {
        setUserProfile(data.userData);
        setFavorites((data.userData.favorites || []).map((id) => String(id)));
      }
    } catch (error) {
      if (error.response?.status === 401) {
        setToken(null);
        setUserProfile(null);
        setFavorites([]);
      }
    }
  }, [backendUrl, token]);

  const toggleFavorite = useCallback(
    async (docId) => {
      if (!token) {
        toast.info('Please sign in to save doctors.');
        return false;
      }
      try {
        const { data } = await axios.post(
          `${backendUrl}/api/user/favorites/toggle`,
          { docId },
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (data.success) {
          setFavorites(data.favorites || []);
          toast.success(data.message);
          return data.saved;
        }
        toast.error(data.message || 'Unable to update saved doctors.');
        return false;
      } catch (error) {
        toast.error(error.response?.data?.message || 'Unable to update saved doctors.');
        return false;
      }
    },
    [backendUrl, token]
  );

  useEffect(() => {
    if (token) {
      localStorage.setItem('token', token);
    } else {
      localStorage.removeItem('token');
    }
  }, [token]);

  useEffect(() => {
    getDoctorsData();
  }, [getDoctorsData, token]);

  // If the server rejects our session (expired, or revoked by a password change
  // on another device), sign out once with a clear message instead of failing silently.
  useEffect(() => {
    if (!token) return undefined;
    const interceptor = axios.interceptors.response.use(
      (response) => response,
      (error) => {
        const sentToken = String(error.config?.headers?.Authorization || '').replace(/^Bearer\s+/, '');
        if (error.response?.status === 401 && sentToken && sentToken === token) {
          setToken(null);
          setUserProfile(null);
          setFavorites([]);
          toast.info(error.response?.data?.message || 'Your session has ended. Please sign in again.', {
            toastId: 'session-ended',
          });
        }
        return Promise.reject(error);
      }
    );
    return () => axios.interceptors.response.eject(interceptor);
  }, [token]);

  // Keep every open tab in sync when the user signs in or out elsewhere.
  useEffect(() => {
    const handleStorage = (event) => {
      if (event.key === 'token') setToken(event.newValue || null);
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  useEffect(() => {
    const handleFocus = () => getDoctorsData();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') getDoctorsData();
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [getDoctorsData]);

  useEffect(() => {
    loadUserProfile();
  }, [loadUserProfile]);

  const value = {
    doctors,
    doctorsLoading,
    getDoctorsData,
    currencySymbol,
    token,
    setToken,
    userProfile,
    setUserProfile,
    loadUserProfile,
    favorites,
    toggleFavorite,
    backendUrl,
  };

  return <AppContext.Provider value={value}>{props.children}</AppContext.Provider>;
};

export default AppContextProvider;
