import { Search } from 'lucide-react';

/**
 * Text input with a leading search icon, used by list filter bars.
 *
 * @param {object} props
 * @param {string} props.value - Current query.
 * @param {(value: string) => void} props.onChange - Called with the new query text.
 * @param {string} props.placeholder - Placeholder text; also the accessible name unless `label` is given.
 * @param {string} [props.label] - Accessible name for the input.
 * @param {string} [props.className='relative flex-1 max-w-md'] - Classes for the positioning wrapper.
 * @param {string} [props.inputClassName] - Extra classes for the `<input>`.
 */
export default function SearchInput({
  value,
  onChange,
  placeholder,
  label,
  className = 'relative flex-1 max-w-md',
  inputClassName = '',
}) {
  return (
    <div className={className}>
      <Search
        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
        aria-hidden="true"
      />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label || placeholder}
        className={`w-full rounded-xl border border-gray-200 bg-gray-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-navy-300 focus:bg-white focus:ring-2 focus:ring-navy-100 ${inputClassName}`}
      />
    </div>
  );
}
