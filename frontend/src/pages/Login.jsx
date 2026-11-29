import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Mail, Lock, ArrowRight, Loader2, CheckCircle2, ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { requestPasswordReset } from '../services/auth';
import { getRoleHomePath } from '../utils/roles';

const DEMO_ACCOUNTS = [
  { role: 'Candidate', email: 'candidate@demo.com' },
  { role: 'HR', email: 'hr@demo.com' },
  { role: 'Company', email: 'company@demo.com' },
  { role: 'Admin', email: 'admin@demo.com' },
];

export default function Login() {
  const navigate = useNavigate();
  const { login } = useAuth();

  const [form, setForm] = useState({ email: '', password: '' });
  const [showPass, setShowPass] = useState(false);
  const [remember, setRemember] = useState(true);
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [loading, setLoading] = useState(false);

  /* ── Forgot password state ── */
  const [forgotMode, setForgotMode] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetError, setResetError] = useState('');
  const [resetMessage, setResetMessage] = useState('');
  const [resetLoading, setResetLoading] = useState(false);

  /* ── Validation ── */
  const validate = () => {
    const errs = {};
    if (!form.email.trim()) {
      errs.email = 'Email is required';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      errs.email = 'Enter a valid email address';
    }
    if (!form.password) {
      errs.password = 'Password is required';
    } else if (form.password.length < 6) {
      errs.password = 'Password must be at least 6 characters';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  /* ── Submit ── */
  const handleSubmit = async (e) => {
    e.preventDefault();
    setApiError('');
    if (!validate()) return;

    setLoading(true);
    try {
      const user = await login({ email: form.email, password: form.password, remember });
      navigate(getRoleHomePath(user.role), { replace: true });
    } catch (err) {
      setApiError(err.message || 'Login failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  /* ── Forgot Password Submit ── */
  const handleResetSubmit = async (e) => {
    e.preventDefault();
    setResetError('');
    setResetMessage('');
    if (!resetEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(resetEmail)) {
      setResetError('Enter a valid email address');
      return;
    }
    setResetLoading(true);
    try {
      const res = await requestPasswordReset(resetEmail);
      setResetMessage(res.message);
    } catch (err) {
      setResetError(err.message || 'Could not process request.');
    } finally {
      setResetLoading(false);
    }
  };

  const onChange = (field) => (e) => {
    setForm((p) => ({ ...p, [field]: e.target.value }));
    if (errors[field]) setErrors((p) => ({ ...p, [field]: '' }));
    if (apiError) setApiError('');
  };

  const fillDemo = (email) => {
    setForm({ email, password: 'DemoPass@123' });
    setErrors({});
    setApiError('');
  };

  if (forgotMode) {
    return (
      <>
        <button
          type="button"
          onClick={() => {
            setForgotMode(false);
            setResetError('');
            setResetMessage('');
          }}
          className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-navy-700 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Sign In
        </button>

        <div className="mb-8">
          <h2 className="text-2xl font-bold tracking-tight text-navy-900 sm:text-3xl">
            Reset your password
          </h2>
          <p className="mt-2 text-sm text-gray-500">
            Enter your account email and we&apos;ll send password reset instructions.
          </p>
        </div>

        {resetMessage && (
          <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-success-200 bg-success-50 p-3.5 text-sm text-success-600">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{resetMessage}</span>
          </div>
        )}

        {resetError && (
          <div className="mb-4 rounded-xl border border-danger-200 bg-danger-50 p-3 text-sm text-danger-600">
            {resetError}
          </div>
        )}

        <form onSubmit={handleResetSubmit} className="space-y-5" noValidate>
          <div>
            <label htmlFor="reset-email" className="mb-1.5 block text-sm font-medium text-gray-700">
              Email address
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                id="reset-email"
                type="email"
                placeholder="you@example.com"
                value={resetEmail}
                onChange={(e) => {
                  setResetEmail(e.target.value);
                  setResetError('');
                }}
                className="w-full rounded-xl border border-gray-300 bg-white py-3 pl-10 pr-4 text-sm outline-none transition-colors placeholder:text-gray-400 hover:border-gray-400 focus:ring-2 focus:ring-navy-200"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={resetLoading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-navy-700 py-3 text-sm font-semibold text-white transition-all hover:bg-navy-800 disabled:opacity-60"
          >
            {resetLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Send Reset Link'}
          </button>
        </form>
      </>
    );
  }

  return (
    <>
      {/* Header */}
      <div className="mb-8">
        <h2 className="text-2xl font-bold tracking-tight text-navy-900 sm:text-3xl">
          Welcome back
        </h2>
        <p className="mt-2 text-sm text-gray-500">
          Sign in to your OfferTrust account to continue.
        </p>
      </div>

      {/* Demo credentials quick-fill */}
      <div className="mb-6 rounded-xl border border-accent-200 bg-accent-50/60 p-4">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-wide text-accent-700">
            Demo Accounts (Click to fill)
          </p>
          <span className="text-[11px] font-medium text-accent-600">Pass: DemoPass@123</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {DEMO_ACCOUNTS.map((acc) => (
            <button
              key={acc.email}
              type="button"
              onClick={() => fillDemo(acc.email)}
              className="rounded-lg border border-accent-200 bg-white/80 px-2.5 py-1.5 text-left text-xs transition-colors hover:border-navy-300 hover:bg-white"
            >
              <span className="block font-semibold text-navy-900">{acc.role}</span>
              <span className="block truncate text-[11px] text-gray-500">{acc.email}</span>
            </button>
          ))}
        </div>
      </div>

      {/* API error */}
      {apiError && (
        <div className="mb-4 rounded-xl border border-danger-200 bg-danger-50 p-3 text-sm text-danger-600">
          {apiError}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {/* Email */}
        <div>
          <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-gray-700">
            Email address
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={form.email}
              onChange={onChange('email')}
              className={`w-full rounded-xl border bg-white py-3 pl-10 pr-4 text-sm outline-none transition-colors placeholder:text-gray-400 focus:ring-2 focus:ring-navy-200 ${
                errors.email ? 'border-danger-400 focus:ring-danger-200' : 'border-gray-300 hover:border-gray-400'
              }`}
            />
          </div>
          {errors.email && <p className="mt-1.5 text-xs text-danger-500">{errors.email}</p>}
        </div>

        {/* Password */}
        <div>
          <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-gray-700">
            Password
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              id="password"
              type={showPass ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="••••••••"
              value={form.password}
              onChange={onChange('password')}
              className={`w-full rounded-xl border bg-white py-3 pl-10 pr-11 text-sm outline-none transition-colors placeholder:text-gray-400 focus:ring-2 focus:ring-navy-200 ${
                errors.password ? 'border-danger-400 focus:ring-danger-200' : 'border-gray-300 hover:border-gray-400'
              }`}
            />
            <button
              type="button"
              onClick={() => setShowPass(!showPass)}
              aria-label={showPass ? 'Hide password' : 'Show password'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              tabIndex={-1}
            >
              {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.password && <p className="mt-1.5 text-xs text-danger-500">{errors.password}</p>}
        </div>

        {/* Remember + Forgot */}
        <div className="flex items-center justify-between">
          <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="h-4 w-4 rounded border-gray-300 text-navy-600 focus:ring-navy-500"
            />
            Remember me
          </label>
          <button
            type="button"
            onClick={() => {
              setResetEmail(form.email);
              setForgotMode(true);
            }}
            className="text-sm font-medium text-navy-600 hover:text-navy-800 transition-colors"
          >
            Forgot password?
          </button>
        </div>

        {/* Submit */}
        <button
          type="submit"
          disabled={loading}
          className="group flex w-full items-center justify-center gap-2 rounded-xl bg-navy-700 py-3 text-sm font-semibold text-white transition-all hover:bg-navy-800 disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <>
              Sign In
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </>
          )}
        </button>
      </form>

      {/* Register link */}
      <p className="mt-8 text-center text-sm text-gray-500">
        Don&apos;t have an account?{' '}
        <Link to="/register" className="font-semibold text-navy-600 hover:text-navy-800 transition-colors">
          Create one
        </Link>
      </p>
    </>
  );
}
