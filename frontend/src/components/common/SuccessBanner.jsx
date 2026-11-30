import { CheckCircle2 } from 'lucide-react';

const SIZE_CLASSES = {
  sm: 'p-3 text-xs',
  md: 'px-4 py-3 text-sm',
  lg: 'p-3.5 text-sm',
};

/**
 * Inline success confirmation, announced politely to assistive technology.
 * Renders nothing when there is no content.
 *
 * @param {object} props
 * @param {import('react').ReactNode} props.children - Message to display.
 * @param {'sm'|'md'|'lg'} [props.size='md'] - Padding and text size preset.
 * @param {boolean} [props.emphasis=true] - Render the message in medium weight.
 * @param {string} [props.className] - Extra classes (e.g. margins) for the wrapper.
 */
export default function SuccessBanner({ children, size = 'md', emphasis = true, className = '' }) {
  if (!children) return null;

  return (
    <div
      role="status"
      className={`flex items-center gap-2 rounded-xl border border-success-200 bg-success-50 text-success-600 ${SIZE_CLASSES[size]} ${emphasis ? 'font-medium' : ''} ${className}`}
    >
      <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
      {children}
    </div>
  );
}
