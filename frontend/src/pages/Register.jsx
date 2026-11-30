import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Mail,
  Lock,
  User,
  Building2,
  GraduationCap,
  Globe,
  ArrowRight,
  Briefcase,
} from 'lucide-react';
import AuthField from '../components/auth/AuthField';
import {
  AuthBackButton,
  AuthError,
  AuthHeading,
  AuthSubmitButton,
} from '../components/auth/AuthFormParts';
import { hasErrors, isValidEmail, isValidWebUrl } from '../components/common/validation';
import { useAuth } from '../context/AuthContext';
import { getRoleHomePath } from '../utils/roles';

/** Registration wizard steps. */
const STEP = Object.freeze({ ROLE: 'role', FORM: 'form' });

/** Self-service roles offered on the role selection step. */
const ROLE_OPTIONS = [
  {
    id: 'candidate',
    cardTitle: 'Register as Candidate',
    label: 'Candidate',
    description: 'Verify offer letters and protect your career',
    icon: GraduationCap,
  },
  {
    id: 'hr',
    cardTitle: 'Register as HR',
    label: 'HR Professional',
    description: 'Issue verified offers and manage compliance',
    icon: Briefcase,
  },
  {
    id: 'company',
    cardTitle: 'Register as Company',
    label: 'Company',
    description: 'Build trust with a verified company profile',
    icon: Building2,
  },
];

const PASSWORD_PLACEHOLDER = '••••••••';

const PASSWORD_FIELD = {
  name: 'password',
  label: 'Password',
  type: 'password',
  placeholder: PASSWORD_PLACEHOLDER,
  icon: Lock,
  autoComplete: 'new-password',
};

/** Form fields shown for each role, in display order. */
const FIELDS_BY_ROLE = {
  candidate: [
    { name: 'name', label: 'Full Name', type: 'text', placeholder: 'Priya Sharma', icon: User, autoComplete: 'name' },
    { name: 'email', label: 'Email Address', type: 'email', placeholder: 'you@example.com', icon: Mail, autoComplete: 'email' },
    PASSWORD_FIELD,
    { name: 'college', label: 'College / University', type: 'text', placeholder: 'IIT Delhi', icon: GraduationCap },
  ],
  hr: [
    { name: 'name', label: 'Full Name', type: 'text', placeholder: 'Rahul Mehta', icon: User, autoComplete: 'name' },
    { name: 'email', label: 'Email Address', type: 'email', placeholder: 'you@company.com', icon: Mail, autoComplete: 'email' },
    { name: 'companyName', label: 'Company Name', type: 'text', placeholder: 'TechCorp', icon: Building2 },
    PASSWORD_FIELD,
  ],
  company: [
    { name: 'companyName', label: 'Company Name', type: 'text', placeholder: 'TechCorp Inc.', icon: Building2 },
    { name: 'email', label: 'Official Email', type: 'email', placeholder: 'contact@company.com', icon: Mail, autoComplete: 'email' },
    { name: 'website', label: 'Website', type: 'url', placeholder: 'https://company.com', icon: Globe },
    PASSWORD_FIELD,
  ],
};

/** Field names as they appear in "… is required" messages. */
const FIELD_DISPLAY_NAMES = {
  companyName: 'Company name',
  name: 'Full name',
  email: 'Email',
  password: 'Password',
  college: 'College',
  website: 'Website',
};

const MIN_PASSWORD_LENGTH = 12;

/**
 * Password policy. Each rule contributes one point to the strength meter and
 * supplies the message shown when it is the first rule to fail.
 */
const PASSWORD_RULES = [
  {
    test: (value) => value.length >= MIN_PASSWORD_LENGTH,
    message: `Must be at least ${MIN_PASSWORD_LENGTH} characters`,
  },
  { test: (value) => /[A-Z]/.test(value), message: 'Must include an uppercase letter' },
  { test: (value) => /[0-9]/.test(value), message: 'Must include a number' },
  { test: (value) => /[^A-Za-z0-9]/.test(value), message: 'Must include a special character' },
];

/** Strength meter levels, weakest first; one per satisfied password rule. */
const STRENGTH_LEVELS = [
  { label: 'Weak', barClass: 'bg-danger-500', textClass: 'text-danger-500' },
  { label: 'Fair', barClass: 'bg-warning-500', textClass: 'text-warning-500' },
  { label: 'Good', barClass: 'bg-accent-500', textClass: 'text-accent-500' },
  { label: 'Strong', barClass: 'bg-success-500', textClass: 'text-success-500' },
];

/**
 * Validates a single registration field.
 *
 * @param {string} name - Field name.
 * @param {string} value - Field value.
 * @returns {string} An error message, or an empty string when the value is valid.
 */
function validateField(name, value) {
  if (!value || !value.trim()) return `${FIELD_DISPLAY_NAMES[name] || name} is required`;
  if (name === 'email' && !isValidEmail(value)) return 'Enter a valid email address';
  if (name === 'password') {
    const failedRule = PASSWORD_RULES.find((rule) => !rule.test(value));
    if (failedRule) return failedRule.message;
  }
  if (name === 'website' && !isValidWebUrl(value)) return 'Enter a valid URL (https://…)';
  return '';
}

/**
 * Four-segment meter reflecting how many password rules the value satisfies.
 * Renders nothing for an empty value.
 *
 * @param {object} props
 * @param {string} props.value - Password being typed.
 */
function PasswordStrength({ value }) {
  if (!value) return null;

  const score = PASSWORD_RULES.filter((rule) => rule.test(value)).length;
  const levelIndex = Math.max(0, score - 1);
  const level = STRENGTH_LEVELS[levelIndex];

  return (
    <div className="mt-2">
      <div className="flex gap-1" aria-hidden="true">
        {STRENGTH_LEVELS.map(({ label }, index) => (
          <div
            key={label}
            className={`h-1 flex-1 rounded-full transition-colors ${
              index <= levelIndex ? level.barClass : 'bg-gray-200'
            }`}
          />
        ))}
      </div>
      <p className={`mt-1 text-xs font-medium ${level.textClass}`}>
        <span className="sr-only">Password strength: </span>
        {level.label}
      </p>
    </div>
  );
}

/**
 * Footer link to the sign-in page, shown on both registration steps.
 */
function SignInPrompt() {
  return (
    <p className="mt-8 text-center text-sm text-gray-500">
      Already have an account?{' '}
      <Link to="/login" className="font-semibold text-navy-600 hover:text-navy-800 transition-colors">
        Sign in
      </Link>
    </p>
  );
}

/**
 * First registration step: choose which kind of account to create.
 *
 * @param {object} props
 * @param {(roleId: string) => void} props.onSelect - Called with the chosen role id.
 */
function RoleSelection({ onSelect }) {
  return (
    <>
      <AuthHeading title="Create your account" subtitle="Choose how you want to use OfferTrust." />

      <div className="space-y-3">
        {ROLE_OPTIONS.map(({ id, cardTitle, description, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => onSelect(id)}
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

      <SignInPrompt />
    </>
  );
}

/**
 * Two-step registration page: pick a role, then complete that role's form.
 * Redirects to the new user's role home on success.
 */
export default function Register() {
  const navigate = useNavigate();
  const { register } = useAuth();

  const [step, setStep] = useState(STEP.ROLE);
  const [selectedRole, setSelectedRole] = useState(null);
  const [form, setForm] = useState({});
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [loading, setLoading] = useState(false);
  const [agreed, setAgreed] = useState(false);

  const selectRole = (roleId) => {
    setSelectedRole(roleId);
    setForm({});
    setErrors({});
    setApiError('');
    setStep(STEP.FORM);
  };

  const goBack = () => {
    setStep(STEP.ROLE);
    setErrors({});
    setApiError('');
  };

  const handleFieldChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: '' }));
    if (apiError) setApiError('');
  };

  const handleAgreedChange = (e) => {
    setAgreed(e.target.checked);
    if (errors.agreed) setErrors((prev) => ({ ...prev, agreed: '' }));
  };

  const validate = () => {
    const validationErrors = {};
    FIELDS_BY_ROLE[selectedRole].forEach(({ name }) => {
      const message = validateField(name, form[name] || '');
      if (message) validationErrors[name] = message;
    });
    if (!agreed) validationErrors.agreed = 'You must agree to the terms';
    setErrors(validationErrors);
    return !hasErrors(validationErrors);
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

  if (step === STEP.ROLE) {
    return <RoleSelection onSelect={selectRole} />;
  }

  const fields = FIELDS_BY_ROLE[selectedRole];
  const roleLabel = ROLE_OPTIONS.find((role) => role.id === selectedRole)?.label;

  return (
    <>
      <AuthBackButton onClick={goBack}>Change role</AuthBackButton>

      <AuthHeading
        title={`Register as ${roleLabel}`}
        subtitle="Fill in the details below to create your account."
      />

      <AuthError>{apiError}</AuthError>

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {fields.map(({ name, label, type, placeholder, icon, autoComplete }) => (
          <AuthField
            key={name}
            id={name}
            label={label}
            icon={icon}
            type={type}
            autoComplete={autoComplete}
            placeholder={placeholder}
            value={form[name] || ''}
            onChange={handleFieldChange(name)}
            error={errors[name]}
          >
            {type === 'password' && <PasswordStrength value={form[name] || ''} />}
          </AuthField>
        ))}

        <div>
          <label className="flex items-start gap-2.5 text-sm text-gray-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={agreed}
              onChange={handleAgreedChange}
              aria-invalid={errors.agreed ? true : undefined}
              aria-describedby={errors.agreed ? 'agreed-error' : undefined}
              className="mt-0.5 h-4 w-4 rounded border-gray-300 text-navy-600 focus:ring-navy-500"
            />
            <span>
              I agree to the{' '}
              <a href="#" className="font-medium text-navy-600 hover:underline">Terms of Service</a>{' '}
              and{' '}
              <a href="#" className="font-medium text-navy-600 hover:underline">Privacy Policy</a>.
            </span>
          </label>
          {errors.agreed && (
            <p id="agreed-error" className="mt-1.5 text-xs text-danger-500">
              {errors.agreed}
            </p>
          )}
        </div>

        <AuthSubmitButton loading={loading} loadingLabel="Creating account…" showArrow>
          Create Account
        </AuthSubmitButton>
      </form>

      <SignInPrompt />
    </>
  );
}
