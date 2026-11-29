import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Eye, EyeOff, Mail, Lock, User, Building2, GraduationCap,
  Globe, ArrowRight, ArrowLeft, Loader2, Briefcase,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getRoleHomePath } from '../utils/roles';

/* ═══════════════════════════════════════
   ROLE DEFINITIONS
   ═══════════════════════════════════════ */
const ROLES = [
  {
    id: 'candidate',
    cardTitle: 'Register as Candidate',
    label: 'Candidate',
    description: 'Verify offer letters and protect your career',
    icon: GraduationCap,
    color: 'navy',
  },
  {
    id: 'hr',
    cardTitle: 'Register as HR',
    label: 'HR Professional',
    description: 'Issue verified offers and manage compliance',
    icon: Briefcase,
    color: 'accent',
  },
  {
    id: 'company',
    cardTitle: 'Register as Company',
    label: 'Company',
    description: 'Build trust with a verified company profile',
    icon: Building2,
    color: 'navy',
  },
];

/* ═══════════════════════════════════════
   FIELD DEFINITIONS PER ROLE
   ═══════════════════════════════════════ */
const FIELDS = {
  candidate: [
    { name: 'name', label: 'Full Name', type: 'text', placeholder: 'Priya Sharma', icon: User, autoComplete: 'name' },
    { name: 'email', label: 'Email Address', type: 'email', placeholder: 'you@example.com', icon: Mail, autoComplete: 'email' },
    { name: 'password', label: 'Password', type: 'password', placeholder: '\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022', icon: Lock, autoComplete: 'new-password' },
    { name: 'college', label: 'College / University', type: 'text', placeholder: 'IIT Delhi', icon: GraduationCap },
  ],
  hr: [
    { name: 'name', label: 'Full Name', type: 'text', placeholder: 'Rahul Mehta', icon: User, autoComplete: 'name' },
    { name: 'email', label: 'Email Address', type: 'email', placeholder: 'you@company.com', icon: Mail, autoComplete: 'email' },
    { name: 'companyName', label: 'Company Name', type: 'text', placeholder: 'TechCorp', icon: Building2 },
    { name: 'password', label: 'Password', type: 'password', placeholder: '\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022', icon: Lock, autoComplete: 'new-password' },
  ],
  company: [
    { name: 'companyName', label: 'Company Name', type: 'text', placeholder: 'TechCorp Inc.', icon: Building2 },
    { name: 'email', label: 'Official Email', type: 'email', placeholder: 'contact@company.com', icon: Mail, autoComplete: 'email' },
    { name: 'website', label: 'Website', type: 'url', placeholder: 'https://company.com', icon: Globe },
    { name: 'password', label: 'Password', type: 'password', placeholder: '\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022', icon: Lock, autoComplete: 'new-password' },
  ],
};

/* ═══════════════════════════════════════
   VALIDATION
   ═══════════════════════════════════════ */
function validateField(name, value) {
  if (!value || !value.trim()) return `${friendlyName(name)} is required`;
  if (name === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return 'Enter a valid email address';
  if (name === 'password') {
    if (value.length < 12) return 'Must be at least 12 characters';
    if (!/[A-Z]/.test(value)) return 'Must include an uppercase letter';
    if (!/[0-9]/.test(value)) return 'Must include a number';
    if (!/[^A-Za-z0-9]/.test(value)) return 'Must include a special character';
  }
  if (name === 'website' && !/^https?:\/\/.+\..+/.test(value)) return 'Enter a valid URL (https://…)';
  return '';
}

function friendlyName(name) {
  const map = { companyName: 'Company name', name: 'Full name', email: 'Email', password: 'Password', college: 'College', website: 'Website' };
  return map[name] || name;
}

/* ═══════════════════════════════════════
   PASSWORD STRENGTH METER
   ═══════════════════════════════════════ */
function PasswordStrength({ value }) {
  if (!value) return null;
  let score = 0;
  if (value.length >= 12) score++;
  if (/[A-Z]/.test(value)) score++;
  if (/[0-9]/.test(value)) score++;
  if (/[^A-Za-z0-9]/.test(value)) score++;

  const levels = ['Weak', 'Fair', 'Good', 'Strong'];
  const colors = ['bg-danger-500', 'bg-warning-500', 'bg-accent-500', 'bg-success-500'];
  const idx = Math.max(0, score - 1);

  return (
    <div className="mt-2">
      <div className="flex gap-1">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className={`h-1 flex-1 rounded-full transition-colors ${i <= idx ? colors[idx] : 'bg-gray-200'}`}
          />
        ))}
      </div>
      <p className={`mt-1 text-xs font-medium ${colors[idx].replace('bg-', 'text-')}`}>
        {levels[idx]}
      </p>
    </div>
  );
}

/* ═══════════════════════════════════════
   REGISTER PAGE
   ═══════════════════════════════════════ */
export default function Register() {
  const navigate = useNavigate();
  const { register } = useAuth();

  const [step, setStep] = useState('role'); // 'role' | 'form'
  const [selectedRole, setSelectedRole] = useState(null);
  const [form, setForm] = useState({});
  const [showPass, setShowPass] = useState(false);
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [loading, setLoading] = useState(false);
  const [agreed, setAgreed] = useState(false);

  /* ── Handlers ── */
  const selectRole = (roleId) => {
    setSelectedRole(roleId);
    setForm({});
    setErrors({});
    setApiError('');
    setStep('form');
  };

  const goBack = () => {
    setStep('role');
    setErrors({});
    setApiError('');
  };

  const onChange = (field) => (e) => {
    setForm((p) => ({ ...p, [field]: e.target.value }));
    if (errors[field]) setErrors((p) => ({ ...p, [field]: '' }));
    if (apiError) setApiError('');
  };

  const validate = () => {
    const fields = FIELDS[selectedRole];
    const errs = {};
    fields.forEach(({ name }) => {
      const msg = validateField(name, form[name] || '');
      if (msg) errs[name] = msg;
    });
    if (!agreed) errs.agreed = 'You must agree to the terms';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setApiError('');
    if (!validate()) return;

    setLoading(true);
    try {
      const user = await register({ ...form, role: selectedRole });
      navigate(getRoleHomePath(user.role), { replace: true });
    } catch (err) {
      setApiError(err.message || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  /* ═══════════════════════════════════════
     RENDER — ROLE SELECTION
     ═══════════════════════════════════════ */
  if (step === 'role') {
    return (
      <>
        <div className="mb-8">
          <h2 className="text-2xl font-bold tracking-tight text-navy-900 sm:text-3xl">
            Create your account
          </h2>
          <p className="mt-2 text-sm text-gray-500">
            Choose how you want to use OfferTrust.
          </p>
        </div>

        <div className="space-y-3">
          {ROLES.map(({ id, cardTitle, description, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => selectRole(id)}
              className="group flex w-full items-center gap-4 rounded-2xl border border-gray-200 bg-white p-5 text-left shadow-card transition-all hover:-translate-y-0.5 hover:border-navy-300 hover:shadow-card-hover"
            >
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-navy-50 transition-colors group-hover:bg-navy-100">
                <Icon className="h-6 w-6 text-navy-700" />
              </div>
              <div className="flex-1">
                <p className="font-semibold text-navy-900">{cardTitle}</p>
                <p className="mt-0.5 text-sm text-gray-500">{description}</p>
              </div>
              <ArrowRight className="h-5 w-5 text-gray-300 transition-all group-hover:translate-x-1 group-hover:text-navy-600" />
            </button>
          ))}
        </div>

        <p className="mt-8 text-center text-sm text-gray-500">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-navy-600 hover:text-navy-800 transition-colors">
            Sign in
          </Link>
        </p>
      </>
    );
  }

  /* ═══════════════════════════════════════
     RENDER — REGISTRATION FORM
     ═══════════════════════════════════════ */
  const fields = FIELDS[selectedRole];
  const roleLabel = ROLES.find((r) => r.id === selectedRole)?.label;

  return (
    <>
      {/* Back + header */}
      <button
        type="button"
        onClick={goBack}
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-navy-700 transition-colors"
      >
        <ArrowLeft className="h-4 w-4" />
        Change role
      </button>

      <div className="mb-8">
        <h2 className="text-2xl font-bold tracking-tight text-navy-900 sm:text-3xl">
          Register as {roleLabel}
        </h2>
        <p className="mt-2 text-sm text-gray-500">
          Fill in the details below to create your account.
        </p>
      </div>

      {/* API error */}
      {apiError && (
        <div className="mb-4 rounded-xl border border-danger-200 bg-danger-50 p-3 text-sm text-danger-600">
          {apiError}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {fields.map(({ name, label, type, placeholder, icon: Icon, autoComplete }) => (
          <div key={name}>
            <label htmlFor={name} className="mb-1.5 block text-sm font-medium text-gray-700">
              {label}
            </label>
            <div className="relative">
              <Icon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                id={name}
                type={type === 'password' ? (showPass ? 'text' : 'password') : type}
                autoComplete={autoComplete}
                placeholder={placeholder}
                value={form[name] || ''}
                onChange={onChange(name)}
                className={`w-full rounded-xl border bg-white py-3 pl-10 text-sm outline-none transition-colors placeholder:text-gray-400 focus:ring-2 focus:ring-navy-200 ${
                  type === 'password' ? 'pr-11' : 'pr-4'
                } ${errors[name] ? 'border-danger-400 focus:ring-danger-200' : 'border-gray-300 hover:border-gray-400'}`}
              />
              {type === 'password' && (
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  tabIndex={-1}
                >
                  {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              )}
            </div>
            {errors[name] && <p className="mt-1.5 text-xs text-danger-500">{errors[name]}</p>}
            {type === 'password' && <PasswordStrength value={form[name] || ''} />}
          </div>
        ))}

        {/* Terms */}
        <div>
          <label className="flex items-start gap-2.5 text-sm text-gray-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => {
                setAgreed(e.target.checked);
                if (errors.agreed) setErrors((p) => ({ ...p, agreed: '' }));
              }}
              className="mt-0.5 h-4 w-4 rounded border-gray-300 text-navy-600 focus:ring-navy-500"
            />
            <span>
              I agree to the{' '}
              <a href="#" className="font-medium text-navy-600 hover:underline">Terms of Service</a>{' '}
              and{' '}
              <a href="#" className="font-medium text-navy-600 hover:underline">Privacy Policy</a>.
            </span>
          </label>
          {errors.agreed && <p className="mt-1.5 text-xs text-danger-500">{errors.agreed}</p>}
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
              Create Account
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </>
          )}
        </button>
      </form>

      <p className="mt-8 text-center text-sm text-gray-500">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-navy-600 hover:text-navy-800 transition-colors">
          Sign in
        </Link>
      </p>
    </>
  );
}
