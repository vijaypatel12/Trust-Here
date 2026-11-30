/**
 * Compact inline error message for forms and dialogs, announced assertively.
 * Renders nothing when there is no content.
 *
 * @param {object} props
 * @param {import('react').ReactNode} props.children - Error text to display.
 * @param {string} [props.className] - Extra classes (e.g. margins) for the wrapper.
 */
export default function ErrorBanner({ children, className = '' }) {
  if (!children) return null;

  return (
    <div
      role="alert"
      className={`rounded-xl border border-danger-200 bg-danger-50 p-3 text-xs font-medium text-danger-600 ${className}`}
    >
      {children}
    </div>
  );
}
