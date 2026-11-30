import { cn } from '../utils/helpers';

const SHADOW_STATIC_CLASS = 'shadow-card';
const SHADOW_HOVER_CLASS = 'shadow-card transition-shadow duration-200 hover:shadow-card-hover';

/**
 * Surface container used for panels, list items and form sections.
 * Any additional props are forwarded to the root `<div>`.
 *
 * @param {object} props
 * @param {import('react').ReactNode} props.children - Card content.
 * @param {string} [props.className] - Extra classes for the root element.
 * @param {string} [props.padding='p-6'] - Tailwind padding class (`p-0` for edge-to-edge content).
 * @param {boolean} [props.hover=false] - Lift the shadow on hover.
 * @param {boolean} [props.gradient=false] - Use the gradient surface instead of the bordered white one.
 */
export default function Card({
  children,
  className = '',
  padding = 'p-6',
  hover = false,
  gradient = false,
  ...props
}) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-gray-200 bg-white',
        padding,
        hover ? SHADOW_HOVER_CLASS : SHADOW_STATIC_CLASS,
        gradient && 'gradient-card border-0',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

/**
 * Header row of a Card: content on the left, optional aside on the right.
 *
 * @param {object} props
 * @param {import('react').ReactNode} props.children - Header content.
 * @param {string} [props.className] - Extra classes.
 */
function CardHeader({ children, className = '' }) {
  return (
    <div className={cn('mb-4 flex items-center justify-between', className)}>{children}</div>
  );
}

/**
 * Card heading.
 *
 * @param {object} props
 * @param {import('react').ReactNode} props.children - Title text.
 * @param {string} [props.className] - Extra classes.
 */
function CardTitle({ children, className = '' }) {
  return <h3 className={cn('text-lg font-semibold text-navy-900', className)}>{children}</h3>;
}

/**
 * Supporting text under a Card title.
 *
 * @param {object} props
 * @param {import('react').ReactNode} props.children - Description text.
 * @param {string} [props.className] - Extra classes.
 */
function CardDescription({ children, className = '' }) {
  return <p className={cn('text-sm text-gray-500', className)}>{children}</p>;
}

Card.Header = CardHeader;
Card.Title = CardTitle;
Card.Description = CardDescription;
