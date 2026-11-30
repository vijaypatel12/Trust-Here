import { Link } from 'react-router-dom';
import { cn } from '../utils/helpers';

const BASE_CLASS =
  'inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-all duration-200 ease-in-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50';

const VARIANT_CLASSES = {
  primary: 'bg-navy-700 text-white hover:bg-navy-800 focus-visible:ring-navy-500',
  secondary: 'bg-navy-100 text-navy-700 hover:bg-navy-200 focus-visible:ring-navy-300',
  accent: 'gradient-accent text-white hover:opacity-90 focus-visible:ring-accent-400',
  outline:
    'border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 focus-visible:ring-navy-300',
  ghost: 'text-gray-600 hover:bg-gray-100 focus-visible:ring-gray-300',
  danger: 'bg-danger-500 text-white hover:bg-danger-600 focus-visible:ring-danger-400',
};

const SIZE_CLASSES = {
  sm: 'px-3 py-1.5 text-xs',
  md: 'px-4 py-2 text-sm',
  lg: 'px-6 py-2.5 text-base',
};

/**
 * Application button with consistent variants, sizes and focus styling.
 * Renders a `<button>` by default, or a router `<Link>` styled as a button
 * when `to` is given (so navigation is a real link rather than a button
 * nested inside one). Any additional props (`type`, `onClick`, `aria-*`, …)
 * are forwarded to the rendered element.
 *
 * @param {object} props
 * @param {import('react').ReactNode} [props.children] - Button label.
 * @param {'primary'|'secondary'|'accent'|'outline'|'ghost'|'danger'} [props.variant='primary'] - Visual style.
 * @param {'sm'|'md'|'lg'} [props.size='md'] - Padding and text size.
 * @param {string} [props.className] - Extra classes.
 * @param {import('react').ComponentType<{className?: string}>} [props.icon] - Lucide icon shown before the label.
 * @param {import('react').ComponentType<{className?: string}>} [props.iconRight] - Lucide icon shown after the label.
 * @param {boolean} [props.disabled=false] - Disables interaction and dims the button (ignored for links).
 * @param {string} [props.to] - Route to navigate to; renders a link instead of a button.
 */
export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  icon: Icon,
  iconRight: IconRight,
  disabled = false,
  to,
  ...props
}) {
  const classes = cn(BASE_CLASS, VARIANT_CLASSES[variant], SIZE_CLASSES[size], className);
  const content = (
    <>
      {Icon && <Icon className="h-4 w-4" aria-hidden="true" />}
      {children}
      {IconRight && <IconRight className="h-4 w-4" aria-hidden="true" />}
    </>
  );

  if (to) {
    return (
      <Link to={to} className={classes} {...props}>
        {content}
      </Link>
    );
  }

  return (
    <button disabled={disabled} className={classes} {...props}>
      {content}
    </button>
  );
}
