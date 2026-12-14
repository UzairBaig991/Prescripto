import { useContext, useEffect, useState } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AppContext } from '../Context/AppContext';
import PasswordStrength from '../components/PasswordStrength';
import { passwordProblem } from '../utils/password';

const inputClass =
  'mt-1 w-full rounded-lg border border-zinc-300 bg-white p-2.5 text-sm text-gray-800 focus:border-primary focus:outline-none';

const ResetPassword = () => {
  const { backendUrl, setToken } = useContext(AppContext);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // Read once, then keep in state so we can scrub the secret from the address bar.
  const [resetToken] = useState(() => searchParams.get('token') || '');
  const [email] = useState(() => searchParams.get('email') || '');

  useEffect(() => {
    // Don't leave the single-use token in browser history or the address bar.
    if (window.location.search) window.history.replaceState(null, '', '/reset-password');
  }, []);

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const linkLooksValid = /^[a-f0-9]{64}$/.test(resetToken) && email.includes('@');

  const handleSubmit = async (event) => {
    event.preventDefault();
    const problem = passwordProblem(password, { email });
    if (problem) {
      setError(problem);
      return;
    }
    if (password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const { data } = await axios.post(`${backendUrl}/api/user/reset-password`, {
        email,
        token: resetToken,
        password,
      });
      if (data.success) {
        toast.success(data.message);
        setToken(data.token);
        navigate('/', { replace: true });
      } else {
        setError(data.message);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to reset your password. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="flex min-h-[70vh] items-center">
      <div className="m-auto w-full max-w-sm rounded-2xl border bg-white p-7 shadow-lg sm:p-8">
        <h1 className="text-2xl font-semibold text-gray-900">Choose a new password</h1>

        {!linkLooksValid ? (
          <div className="mt-5 space-y-4 text-sm">
            <p className="rounded-lg bg-red-50 px-3 py-2 text-red-700" role="alert">
              This reset link is incomplete or broken. Please request a new one.
            </p>
            <Link to="/forgot-password" className="block w-full rounded-lg bg-primary py-2.5 text-center font-medium text-white">
              Request a new link
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <p className="text-sm text-gray-500">
              For <span className="font-medium text-gray-800">{email}</span>. Other signed-in devices will be signed out.
            </p>
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="new-password" className="text-sm font-medium text-gray-700">
                  New password
                </label>
                <button type="button" onClick={() => setShowPassword((v) => !v)} className="text-xs text-primary hover:underline">
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
              <input
                id="new-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-describedby="reset-password-strength"
                className={inputClass}
              />
              <PasswordStrength id="reset-password-strength" password={password} email={email} />
            </div>
            <label className="block text-sm font-medium text-gray-700">
              Confirm new password
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className={inputClass}
              />
            </label>
            {error && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
                {error}{' '}
                {/expired|invalid/i.test(error) && (
                  <Link to="/forgot-password" className="font-semibold underline">
                    Request a new link
                  </Link>
                )}
              </p>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-primary py-2.5 text-sm font-medium text-white disabled:opacity-60"
            >
              {submitting ? 'Saving…' : 'Reset password & sign in'}
            </button>
          </form>
        )}
      </div>
    </section>
  );
};

export default ResetPassword;
