import { useContext, useState } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { AdminContext } from '../context/AdminContext';
import { DoctorContext } from '../context/DoctorContext';

const Login = () => {
  const [role, setRole] = useState('Admin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const { setAToken, backendUrl } = useContext(AdminContext);
  const { setDToken } = useContext(DoctorContext);

  const onSubmitHandler = async (event) => {
    event.preventDefault();
    setLoading(true);

    try {
      if (role === 'Admin') {
        const { data } = await axios.post(`${backendUrl}/api/admin/login`, { email, password });
        if (data.success) {
          localStorage.setItem('aToken', data.token);
          setAToken(data.token);
        } else {
          toast.error(data.message || 'Unable to sign in.');
        }
      } else {
        const { data } = await axios.post(`${backendUrl}/api/doctor/login`, { email, password });
        if (data.success) {
          localStorage.setItem('dToken', data.token);
          setDToken(data.token);
        } else {
          toast.error(data.message || 'Unable to sign in.');
        }
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to sign in. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={onSubmitHandler} className="min-h-[85vh] flex items-center justify-center px-4">
      <div className="flex flex-col gap-4 m-auto items-start p-8 w-full max-w-md border rounded-2xl bg-white text-[#5E5E5E] text-sm shadow-lg">
        <div className="w-full flex rounded-lg bg-gray-100 p-1">
          {['Admin', 'Doctor'].map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setRole(tab)}
              className={`flex-1 rounded-md py-2 text-sm font-medium transition ${
                role === tab ? 'bg-white text-primary shadow-sm' : 'text-gray-600 hover:text-gray-800'
              }`}
            >
              {tab} Portal
            </button>
          ))}
        </div>

        <p className="text-2xl font-semibold m-auto">
          <span className="text-primary">{role}</span> Login
        </p>

        <div className="w-full">
          <label className="block text-gray-700" htmlFor="portal-email">Email</label>
          <input
            id="portal-email"
            onChange={(e) => setEmail(e.target.value)}
            value={email}
            className="border border-[#DADADA] rounded-lg w-full p-2.5 mt-1 focus:border-primary focus:outline-none"
            type="email"
            autoComplete="email"
            required
          />
        </div>

        <div className="w-full">
          <div className="flex items-center justify-between">
            <label className="block text-gray-700" htmlFor="portal-password">Password</label>
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="text-xs text-primary hover:underline"
            >
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>
          <input
            id="portal-password"
            onChange={(e) => setPassword(e.target.value)}
            value={password}
            className="border border-[#DADADA] rounded-lg w-full p-2.5 mt-1 focus:border-primary focus:outline-none"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            required
          />
        </div>

        <button
          disabled={loading}
          className="bg-primary text-white w-full py-2.5 rounded-lg text-base font-medium hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? 'Signing in…' : `Sign in as ${role}`}
        </button>

        <p className="w-full text-center text-xs text-gray-500">
          {role === 'Admin' ? (
            <>
              Are you a doctor?{' '}
              <button type="button" onClick={() => setRole('Doctor')} className="text-primary underline">
                Switch to Doctor login
              </button>
            </>
          ) : (
            <>
              Are you an administrator?{' '}
              <button type="button" onClick={() => setRole('Admin')} className="text-primary underline">
                Switch to Admin login
              </button>
            </>
          )}
        </p>
      </div>
    </form>
  );
};

export default Login;
