import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

/**
 * Labelled input for the sign-in / registration forms, with a leading icon,
 * inline validation message and, for password fields, a show/hide toggle.
 *
 * Any additional props (`value`, `onChange`, `placeholder`, `autoComplete`, …)
 * are forwarded to the `<input>`.
 *
 * @param {object} props
 * @param {string} props.id - Input id, also used to associate the label and error text.
 * @param {string} props.label - Visible label text.
 * @param {import('react').ComponentType<{className?: string}>} props.icon - Lucide icon shown inside the input.
 * @param {string} [props.type='text'] - Input type; `"password"` adds the visibility toggle.
 * @param {string} [props.error] - Validation message shown under the input.
 * @param {import('react').ReactNode} [props.children] - Extra content under the field (e.g. a strength meter).
 */
export default function AuthField({
  id,
  label,
  icon: Icon,
  type = 'text',
  error,
  children,
  ...inputProps
}) {
  const [showPassword, setShowPassword] = useState(false);

  const isPassword = type === 'password';
  const inputType = isPassword && showPassword ? 'text' : type;
  const errorId = `${id}-error`;
  const VisibilityIcon = showPassword ? EyeOff : Eye;

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-gray-700">
        {label}
      </label>
      <div className="relative">
        <Icon
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
          aria-hidden="true"
        />
        <input
          id={id}
          type={inputType}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={`w-full rounded-xl border bg-white py-3 pl-10 text-sm outline-none transition-colors placeholder:text-gray-400 focus:ring-2 focus:ring-navy-200 ${
            isPassword ? 'pr-11' : 'pr-4'
          } ${error ? 'border-danger-400 focus:ring-danger-200' : 'border-gray-300 hover:border-gray-400'}`}
          {...inputProps}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShowPassword((visible) => !visible)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
          >
            <VisibilityIcon className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
      {error && (
        <p id={errorId} className="mt-1.5 text-xs text-danger-500">
          {error}
        </p>
      )}
      {children}
    </div>
  );
}
