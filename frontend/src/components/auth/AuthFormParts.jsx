import { ArrowLeft, ArrowRight, Loader2 } from 'lucide-react';

/**
 * Title and subtitle shown at the top of each auth screen.
 *
 * @param {object} props
 * @param {import('react').ReactNode} props.title - Screen heading.
 * @param {import('react').ReactNode} props.subtitle - Supporting text under the heading.
 */
export function AuthHeading({ title, subtitle }) {
  return (
    <div className="mb-8">
      <h2 className="text-2xl font-bold tracking-tight text-navy-900 sm:text-3xl">{title}</h2>
      <p className="mt-2 text-sm text-gray-500">{subtitle}</p>
    </div>
  );
}

/**
 * Error returned by the auth API, announced assertively. Renders nothing
 * when there is no message.
 *
 * @param {object} props
 * @param {string} [props.children] - Error message.
 */
export function AuthError({ children }) {
  if (!children) return null;

  return (
    <div
      role="alert"
      className="mb-4 rounded-xl border border-danger-200 bg-danger-50 p-3 text-sm text-danger-600"
    >
      {children}
    </div>
  );
}

/**
 * Text-style "back" button shown above an auth form.
 *
 * @param {object} props
 * @param {() => void} props.onClick - Called when the button is activated.
 * @param {import('react').ReactNode} props.children - Button label.
 */
export function AuthBackButton({ onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-navy-700 transition-colors"
    >
      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      {children}
    </button>
  );
}

/**
 * Full-width primary submit button that swaps its label for a spinner while
 * the request is in flight.
 *
 * @param {object} props
 * @param {boolean} props.loading - Whether the form is submitting.
 * @param {string} props.loadingLabel - Screen-reader text announced while loading.
 * @param {boolean} [props.showArrow=false] - Append the animated arrow after the label.
 * @param {import('react').ReactNode} props.children - Button label.
 */
export function AuthSubmitButton({ loading, loadingLabel, showArrow = false, children }) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="group flex w-full items-center justify-center gap-2 rounded-xl bg-navy-700 py-3 text-sm font-semibold text-white transition-all hover:bg-navy-800 disabled:opacity-60 disabled:cursor-not-allowed"
    >
      {loading ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          <span className="sr-only">{loadingLabel}</span>
        </>
      ) : (
        <>
          {children}
          {showArrow && (
            <ArrowRight
              className="h-4 w-4 transition-transform group-hover:translate-x-1"
              aria-hidden="true"
            />
          )}
        </>
      )}
    </button>
  );
}
