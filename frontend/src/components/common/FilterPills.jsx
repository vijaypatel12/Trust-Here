const SIZE_CLASSES = {
  sm: 'px-3 py-1.5',
  md: 'px-3 py-2',
  lg: 'px-3.5 py-2',
};

const INACTIVE_CLASSES = {
  solid: 'bg-gray-100 text-gray-600 hover:bg-gray-200',
  outline: 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-100',
};

/**
 * Single-select row of pill buttons used to filter lists by status/category.
 *
 * @param {object} props
 * @param {ReadonlyArray<string>} props.options - Filter labels, in display order.
 * @param {string} props.value - Currently selected option.
 * @param {(option: string) => void} props.onChange - Called with the option that was clicked.
 * @param {string} props.label - Accessible name describing what the group filters.
 * @param {'sm'|'md'|'lg'} [props.size='lg'] - Pill padding preset.
 * @param {'solid'|'outline'} [props.variant='solid'] - Style of unselected pills.
 * @param {string} [props.className='flex flex-wrap gap-1.5'] - Classes for the group wrapper.
 */
export default function FilterPills({
  options,
  value,
  onChange,
  label,
  size = 'lg',
  variant = 'solid',
  className = 'flex flex-wrap gap-1.5',
}) {
  return (
    <div role="group" aria-label={label} className={className}>
      {options.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => onChange(option)}
          className={`rounded-xl text-xs font-semibold transition-colors ${SIZE_CLASSES[size]} ${
            value === option ? 'bg-navy-700 text-white' : INACTIVE_CLASSES[variant]
          }`}
        >
          {option}
        </button>
      ))}
    </div>
  );
}
