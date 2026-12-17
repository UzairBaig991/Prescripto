import { createContext, useCallback, useState } from 'react';

export const AdminContext = createContext();

const AdminContextProvider = (props) => {
  const [aToken, setAToken] = useState(localStorage.getItem('aToken') || '');
  // Decides which pages are shown. The server checks permissions on every request.
  const [aRole, setARole] = useState(localStorage.getItem('aRole') || 'admin');
  const [aName, setAName] = useState(localStorage.getItem('aName') || 'Administrator');
  const backendUrl = (import.meta.env.VITE_BACKEND_URL || 'http://localhost:4000').replace(/\/+$/, '');

  const signIn = useCallback(({ token, role = 'admin', name = 'Administrator' }) => {
    localStorage.setItem('aToken', token);
    localStorage.setItem('aRole', role);
    localStorage.setItem('aName', name);
    setARole(role);
    setAName(name);
    setAToken(token);
  }, []);

  const value = {
    aToken,
    setAToken,
    signIn,
    aRole,
    aName,
    isOwner: aRole === 'admin',
    canRunLab: ['admin', 'lab'].includes(aRole),
    canRunPharmacy: ['admin', 'pharmacist'].includes(aRole),
    canTakeReadings: ['admin', 'nurse'].includes(aRole),
    canUseDesk: ['admin', 'manager', 'receptionist', 'cashier'].includes(aRole),
    canReceive: ['admin', 'manager', 'receptionist', 'nurse'].includes(aRole),
    homePath: { admin: '/admin-dashboard', cashier: '/cash-desk', lab: '/lab', pharmacist: '/pharmacy' }[aRole] || '/front-desk',
    canManageMoney: aRole === 'admin' || aRole === 'manager',
    backendUrl,
  };

  return <AdminContext.Provider value={value}>{props.children}</AdminContext.Provider>;
};

export default AdminContextProvider;
