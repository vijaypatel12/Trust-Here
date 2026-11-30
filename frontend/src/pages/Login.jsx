import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, Lock, CheckCircle2 } from 'lucide-react';
import AuthField from '../components/auth/AuthField';
import {
  AuthBackButton,
  AuthError,
  AuthHeading,
  AuthSubmitButton,
} from '../components/auth/AuthFormParts';
import { hasErrors, isValidEmail } from '../components/common/validation';
import { useAuth } from '../context/AuthContext';
import { requestPasswordReset } from '../services/auth';
import { getRoleHomePath } from '../utils/roles';

const DEMO_ACCOUNTS = [
  { role: 'Candidate', email: 'candidate@demo.com' },
  { role: 'HR', email: 'hr@demo.com' },
  { role: 'Company', email: 'company@demo.com' },
  { role: 'Admin', email: 'admin@demo.com' },
];

/** Shared password of the seeded demo accounts (shown on screen for evaluators). */
const DEMO_PASSWORD = 'DemoPass@123';

/** Minimum password length accepted by the sign-in form. */
const MIN_PASSWORD_LENGTH = 6;

const INVALID_EMAIL_MESSAGE = 'Enter a valid email address';

/**
 * Validates the sign-in form.
 *
 * @param {{email: string, password: string}} form - Current form values.
 * @returns {Record<string, string>} Error messages keyed by field; empty when valid.
 */
function validateLogin(form) {
  const errors = {};
  if (!form.email.trim()) {
    errors.email = 'Email is required';
  } else if (!isValidEmail(form.email)) {
    errors.email = INVALID_EMAIL_MESSAGE;
  }
  if (!form.password) {
    errors.password = 'Password is required';
  } else if (form.password.length < MIN_PASSWORD_LENGTH) {
    errors.password = `Password must be at least ${MIN_PASSWORD_LENGTH} characters`;
  }
  return errors;
}

/**
 * "Forgot password" screen: collects an email and requests reset instructions.
 *
 * @param {object} props
 * @param {string} props.initialEmail - Email pre-filled from the sign-in form.
 * @param {() => void} props.onBack - Returns to the sign-in form.
 */
function ForgotPasswordForm({ initialEmail, onBack }) {
  const [email, setEmail] = useState(initialEmail);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    if (!email.trim() || !isValidEmail(email)) {
      setError(INVALID_EMAIL_MESSAGE);
      return;
    }
    setLoading(true);
    try {
      const res = await requestPasswordReset(email);
      setMessage(res.message);
    } catch (err) {
      setError(err.message || 'Could not process request.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <AuthBackButton onClick={onBack}>Back to Sign In</AuthBackButton>

      <AuthHeading
        title="Reset your password"
        subtitle="Enter your account email and we'll send password reset instructions."
      />

      {message && (
        <div
          role="status"
          className="mb-5 flex items-start gap-2.5 rounded-xl border border-success-200 bg-success-50 p-3.5 text-sm text-success-600"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      <AuthError>{error}</AuthError>

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <AuthField
          id="reset-email"
          label="Email address"
          icon={Mail}
          type="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setError('');
          }}
        />

        <AuthSubmitButton loading={loading} loadingLabel="Sending reset link…">
          Send Reset Link
        </AuthSubmitButton>
      </form>
    </>
  );
}

/**
 * Sign-in page with demo-account quick fill, "remember me" and a
 * forgot-password flow. Redirects to the user's role home on success.
 */
export default function Login() {
  const navigate = useNavigate();
  const { login } = useAuth();

  const [form, setForm] = useState({ email: '', password: '' });
  const [remember, setRemember] = useState(true);
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [loading, setLoading] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setApiError('');

    const validationErrors = validateLogin(form);
    setErrors(validationErrors);
    if (hasErrors(validationErrors)) return;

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

  const handleFieldChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: '' }));
    if (apiError) setApiError('');
  };

  const fillDemo = (email) => {
    setForm({ email, password: DEMO_PASSWORD });
    setErrors({});
    setApiError('');
  };

  if (forgotMode) {
    return <ForgotPasswordForm initialEmail={form.email} onBack={() => setForgotMode(false)} />;
  }

  return (
    <>
      <AuthHeading
        title="Welcome back"
        subtitle="Sign in to your OfferTrust account to continue."
      />

      {/* Demo credentials quick-fill */}
      <div className="mb-6 rounded-xl border border-accent-200 bg-accent-50/60 p-4">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-wide text-accent-700">
            Demo Accounts (Click to fill)
          </p>
          <span className="text-[11px] font-medium text-accent-600">Pass: {DEMO_PASSWORD}</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {DEMO_ACCOUNTS.map((account) => (
            <button
              key={account.email}
              type="button"
              onClick={() => fillDemo(account.email)}
              className="rounded-lg border border-accent-200 bg-white/80 px-2.5 py-1.5 text-left text-xs transition-colors hover:border-navy-300 hover:bg-white"
            >
              <span className="block font-semibold text-navy-900">{account.role}</span>
              <span className="block truncate text-[11px] text-gray-500">{account.email}</span>
            </button>
          ))}
        </div>
      </div>

      <AuthError>{apiError}</AuthError>

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <AuthField
          id="email"
          label="Email address"
          icon={Mail}
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={form.email}
          onChange={handleFieldChange('email')}
          error={errors.email}
        />

        <AuthField
          id="password"
          label="Password"
          icon={Lock}
          type="password"
          autoComplete="current-password"
          placeholder="••••••••"
          value={form.password}
          onChange={handleFieldChange('password')}
          error={errors.password}
        />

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
            onClick={() => setForgotMode(true)}
            className="text-sm font-medium text-navy-600 hover:text-navy-800 transition-colors"
          >
            Forgot password?
          </button>
        </div>

        <AuthSubmitButton loading={loading} loadingLabel="Signing in…" showArrow>
          Sign In
        </AuthSubmitButton>
      </form>

      <p className="mt-8 text-center text-sm text-gray-500">
        Don&apos;t have an account?{' '}
        <Link to="/register" className="font-semibold text-navy-600 hover:text-navy-800 transition-colors">
          Create one
        </Link>
      </p>
    </>
  );
}
