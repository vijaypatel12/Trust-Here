import { Eye, EyeOff } from 'lucide-react';

/** Placeholder shown in place of a hidden sensitive value. */
export const MASKED_PLACEHOLDER = '••••••••';

/**
 * Sensitive value (e.g. CTC) that stays masked until the user reveals it,
 * with an eye toggle button.
 *
 * @param {object} props
 * @param {import('react').ReactNode} props.value - The sensitive value.
 * @param {boolean} props.revealed - Whether the value is currently visible.
 * @param {() => void} props.onToggle - Called when the user clicks the toggle.
 * @param {string} props.subject - What is being hidden, used in the toggle's accessible name (e.g. `"CTC"`).
 * @param {string} [props.valueClassName] - Extra classes for the value text.
 * @param {string} [props.buttonHoverClassName='hover:bg-gray-100'] - Hover background class for the toggle.
 */
export default function MaskedValue({
  value,
  revealed,
  onToggle,
  subject,
  valueClassName = '',
  buttonHoverClassName = 'hover:bg-gray-100',
}) {
  const ToggleIcon = revealed ? EyeOff : Eye;

  return (
    <div className="flex items-center gap-2">
      <span className={`font-mono text-sm text-navy-900 ${valueClassName}`}>
        {revealed ? value : MASKED_PLACEHOLDER}
      </span>
      <button
        type="button"
        onClick={onToggle}
        aria-label={revealed ? `Hide ${subject}` : `Reveal ${subject}`}
        className={`rounded-md p-1 text-gray-400 hover:text-navy-700 ${buttonHoverClassName}`}
      >
        <ToggleIcon className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
