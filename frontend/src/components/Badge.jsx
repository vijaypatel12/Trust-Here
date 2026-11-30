import { cn } from '../utils/helpers';

const COLOR_CLASSES = {
  navy: 'bg-navy-100 text-navy-700',
  accent: 'bg-accent-100 text-accent-600',
  success: 'bg-success-50 text-success-600',
  warning: 'bg-warning-50 text-warning-600',
  danger: 'bg-danger-50 text-danger-600',
  gray: 'bg-gray-100 text-gray-600',
};

const SIZE_CLASSES = {
  sm: 'px-2 py-0.5 text-xs',
  md: 'px-2.5 py-1 text-xs',
  lg: 'px-3 py-1.5 text-sm',
};

/**
 * Small pill for statuses, counts and labels.
 *
 * @param {object} props
 * @param {import('react').ReactNode} props.children - Badge content.
 * @param {'navy'|'accent'|'success'|'warning'|'danger'|'gray'} [props.color='navy'] - Colour scheme.
 * @param {'sm'|'md'|'lg'} [props.size='md'] - Padding and text size.
 * @param {boolean} [props.dot=false] - Show a leading status dot in the text colour.
 * @param {string} [props.className] - Extra classes.
 */
export default function Badge({
  children,
  color = 'navy',
  size = 'md',
  dot = false,
  className = '',
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full font-medium',
        COLOR_CLASSES[color],
        SIZE_CLASSES[size],
        className,
      )}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />}
      {children}
    </span>
  );
}
