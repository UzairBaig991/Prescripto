import { useContext, useState } from 'react';
import axios from 'axios';
import { Link, useLocation } from 'react-router-dom';
import { AppContext } from '../Context/AppContext';

const ForgotPassword = () => {
  const { backendUrl } = useContext(AppContext);
  const location = useLocation();
  const [email, setEmail] = useState(location.state?.email || '');
  const [status, setStatus] = useState({ state: 'idle', message: '' });

  const handleSubmit = async (event) => {
    event.preventDefault();
    setStatus({ state: 'loading', message: '' });
    try {
      const { data } = await axios.post(`${backendUrl}/api/user/forgot-password`, { email });
      setStatus({ state: 'sent', message: data.message });
    } catch (error) {
      setStatus({
        state: 'error',
        message: error.response?.data?.message || 'Unable to send the reset link right now. Please try again.',
      });
    }
  };

  return (
    <section className="flex min-h-[70vh] items-center">
      <div className="m-auto w-full max-w-sm rounded-2xl border bg-white p-7 shadow-lg sm:p-8">
        <h1 className="text-2xl font-semibold text-gray-900">Forgot your password?</h1>
        <p className="mt-1 text-sm text-gray-500">
          Enter the email you signed up with and we&apos;ll send you a secure link to choose a new password.
        </p>

        {status.state === 'sent' ? (
          <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800" role="status">
            <p className="font-semibold">Check your inbox</p>
            <p className="mt-1">{status.message}</p>
            <p className="mt-2 text-xs">Don&apos;t see it? Check your spam folder, or wait a minute and try again.</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <label className="block text-sm font-medium text-gray-700">
              Email
              <input
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zinc-300 bg-white p-2.5 text-sm text-gray-800 focus:border-primary focus:outline-none"
              />
            </label>
            {status.state === 'error' && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
                {status.message}
              </p>
            )}
            <button
              type="submit"
              disabled={status.state === 'loading'}
              className="w-full rounded-lg bg-primary py-2.5 text-sm font-medium text-white disabled:opacity-60"
            >
              {status.state === 'loading' ? 'Sending…' : 'Send reset link'}
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-sm text-gray-500">
          Remembered it?{' '}
          <Link to="/login" state={{ mode: 'login' }} className="font-medium text-primary hover:underline">
            Back to log in
          </Link>
        </p>
      </div>
    </section>
  );
};

export default ForgotPassword;
