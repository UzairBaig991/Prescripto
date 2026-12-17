import { useContext, useEffect, useState } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AppContext } from '../Context/AppContext';
import PasswordStrength from '../components/PasswordStrength';
import { passwordProblem } from '../utils/password';

const inputClass =
  'mt-1 w-full rounded-lg border border-zinc-300 bg-white p-2.5 text-sm text-gray-800 focus:border-primary focus:outline-none';

const Login = () => {
  const { backendUrl, token, setToken } = useContext(AppContext);
  const navigate = useNavigate();
  const location = useLocation();

  const [mode, setMode] = useState(location.state?.mode === 'login' ? 'Login' : 'Sign Up');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const isSignUp = mode === 'Sign Up';

  const onSubmitHandler = async (event) => {
    event.preventDefault();
    if (isSignUp) {
      const problem = passwordProblem(password, { email, name });
      if (problem) {
        toast.error(problem);
        return;
      }
    }

    setLoading(true);
    try {
      const { data } = isSignUp
        ? await axios.post(`${backendUrl}/api/user/register`, { name, password, email })
        : await axios.post(`${backendUrl}/api/user/login`, { password, email });
      if (data.success) {
        setToken(data.token);
      } else {
        toast.error(data.message);
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to sign in. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      const from = location.state?.from;
      navigate(from?.pathname ? `${from.pathname}${from.search || ''}` : '/', { replace: true });
    }
  }, [token, navigate, location.state]);

  return (
    <form onSubmit={onSubmitHandler} className="flex min-h-[80vh] items-center">
      <div className="m-auto flex w-full max-w-sm flex-col gap-4 rounded-2xl border bg-white p-7 text-sm text-zinc-600 shadow-lg sm:p-8">
        <div role="tablist" aria-label="Account" className="grid grid-cols-2 rounded-full bg-gray-100 p-1 text-sm font-medium">
          {['Sign Up', 'Login'].map((option) => (
            <button
              key={option}
              type="button"
              role="tab"
              aria-selected={mode === option}
              onClick={() => setMode(option)}
              className={`rounded-full py-1.5 transition ${
                mode === option ? 'bg-primary text-white shadow' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {option === 'Sign Up' ? 'Create account' : 'Log in'}
            </button>
          ))}
        </div>

        <div>
          <h1 className="text-2xl font-semibold text-gray-900">{isSignUp ? 'Create your account' : 'Welcome back'}</h1>
          <p className="mt-1 text-gray-500">
            {isSignUp ? 'Sign up to book appointments and keep your health records in one place.' : 'Log in to manage your appointments.'}
          </p>
        </div>

        {isSignUp && (
          <label className="w-full font-medium text-gray-700">
            Full name
            <input className={inputClass} type="text" autoComplete="name" onChange={(e) => setName(e.target.value)} value={name} required />
          </label>
        )}

        <label className="w-full font-medium text-gray-700">
          Email
          <input className={inputClass} type="email" autoComplete="email" onChange={(e) => setEmail(e.target.value)} value={email} required />
        </label>

        <div className="w-full">
          <div className="flex items-center justify-between">
            <label htmlFor="login-password" className="font-medium text-gray-700">
              Password
            </label>
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-controls="login-password"
              className="text-xs text-primary hover:underline"
            >
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>
          <input
            id="login-password"
            className={inputClass}
            type={showPassword ? 'text' : 'password'}
            minLength={isSignUp ? 8 : undefined}
            autoComplete={isSignUp ? 'new-password' : 'current-password'}
            aria-describedby={isSignUp ? 'signup-password-strength' : undefined}
            onChange={(e) => setPassword(e.target.value)}
            value={password}
            required
          />
          {isSignUp ? (
            <PasswordStrength id="signup-password-strength" password={password} email={email} name={name} />
          ) : (
            <div className="mt-2 text-right">
              <Link to="/forgot-password" state={{ email }} className="text-xs font-medium text-primary hover:underline">
                Forgot password?
              </Link>
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-primary py-2.5 text-base font-medium text-white disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? 'Please wait…' : isSignUp ? 'Create account' : 'Log in'}
        </button>

        <p className="text-center text-gray-500">
          {isSignUp ? 'Already have an account? ' : 'New to Prescripto? '}
          <button
            type="button"
            onClick={() => setMode(isSignUp ? 'Login' : 'Sign Up')}
            className="font-medium text-primary underline-offset-2 hover:underline"
          >
            {isSignUp ? 'Log in' : 'Create an account'}
          </button>
        </p>
      </div>
    </form>
  );
};

export default Login;
