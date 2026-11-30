import { useId } from 'react';

const BASE_CONTROL_CLASS =
  'w-full rounded-xl border text-sm outline-none focus:border-navy-400 focus:ring-2 focus:ring-navy-100';
const DISABLED_CONTROL_CLASS =
  'w-full rounded-xl border border-gray-200 bg-gray-100 px-3.5 py-2.5 text-sm text-gray-500';
const PLAIN_LABEL_CLASS = 'mb-1 block text-xs font-medium text-gray-700';
const ICON_LABEL_CLASS = 'mb-1 flex items-center gap-1 text-xs font-medium text-gray-700';
const SPLIT_LABEL_CLASS = 'mb-1 flex items-center justify-between text-xs font-medium text-gray-700';

/**
 * Picks the label layout: split when there is trailing content, inline-flex
 * when there is a leading icon, plain block otherwise.
 *
 * @param {boolean} hasAside - Whether trailing label content is present.
 * @param {boolean} hasIcon - Whether a leading label icon is present.
 * @returns {string} Label class names.
 */
function getLabelClassName(hasAside, hasIcon) {
  if (hasAside) return SPLIT_LABEL_CLASS;
  return hasIcon ? ICON_LABEL_CLASS : PLAIN_LABEL_CLASS;
}

/**
 * Labelled form control with optional leading icon and validation message.
 * The label is programmatically associated with the control, and an error
 * marks the control invalid and is linked via `aria-describedby`.
 *
 * Any additional props (`type`, `value`, `onChange`, `placeholder`, `rows`, …)
 * are forwarded to the underlying control.
 *
 * @param {object} props
 * @param {string} props.label - Visible label text.
 * @param {string} [props.id] - Control id; generated when omitted.
 * @param {'input'|'textarea'|'select'} [props.as='input'] - Element to render.
 * @param {import('react').ComponentType<{className?: string}>} [props.icon] - Lucide icon shown inside the control's left edge.
 * @param {import('react').ComponentType<{className?: string}>} [props.labelIcon] - Lucide icon shown before the label text.
 * @param {import('react').ReactNode} [props.labelAside] - Content shown at the right end of the label row (e.g. a "Private" tag).
 * @param {string} [props.error] - Validation message; also switches the control to its invalid style.
 * @param {string} [props.className] - Extra classes for the control (e.g. `font-mono`).
 * @param {boolean} [props.disabled] - Renders the read-only greyed-out style.
 * @param {import('react').ReactNode} [props.children] - `<option>`s when `as="select"`.
 */
export default function TextField({
  label,
  id,
  as: Control = 'input',
  icon: Icon,
  labelIcon: LabelIcon,
  labelAside,
  error,
  className = '',
  disabled = false,
  children,
  ...controlProps
}) {
  const generatedId = useId();
  const controlId = id || generatedId;
  const errorId = `${controlId}-error`;

  const controlClassName = disabled
    ? DISABLED_CONTROL_CLASS
    : [
        BASE_CONTROL_CLASS,
        Icon ? 'py-2.5 pl-9 pr-3' : 'px-3.5 py-2.5',
        error ? 'border-danger-400' : 'border-gray-300',
        Control === 'select' ? 'bg-white' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ');

  const control = (
    <Control
      id={controlId}
      disabled={disabled}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? errorId : undefined}
      className={controlClassName}
      {...controlProps}
    >
      {children}
    </Control>
  );

  return (
    <div>
      <label
        htmlFor={controlId}
        className={getLabelClassName(Boolean(labelAside), Boolean(LabelIcon))}
      >
        {LabelIcon && <LabelIcon className="h-3.5 w-3.5 text-gray-400" aria-hidden="true" />}
        {labelAside ? <span>{label}</span> : label}
        {labelAside}
      </label>
      {Icon ? (
        <div className="relative">
          <Icon
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
            aria-hidden="true"
          />
          {control}
        </div>
      ) : (
        control
      )}
      {error && (
        <p id={errorId} className="mt-1 text-xs text-danger-500">
          {error}
        </p>
      )}
    </div>
  );
}
