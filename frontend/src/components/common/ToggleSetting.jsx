/**
 * Checkbox preference row: title and description on the left, checkbox on the
 * right. The whole row is the checkbox's `<label>`, so clicking anywhere toggles it.
 *
 * @param {object} props
 * @param {import('react').ReactNode} props.title - Setting name.
 * @param {import('react').ReactNode} props.description - What the setting does.
 * @param {boolean} props.checked - Current value.
 * @param {(checked: boolean) => void} props.onChange - Called with the new value.
 * @param {import('react').ComponentType<{className?: string}>} [props.icon] - Optional leading Lucide icon.
 */
export default function ToggleSetting({ title, description, checked, onChange, icon: Icon }) {
  const text = (
    <div>
      <p className="text-sm font-semibold text-navy-900">{title}</p>
      <p className="text-xs text-gray-500">{description}</p>
    </div>
  );

  return (
    <label className="flex items-start justify-between gap-4 rounded-xl border border-gray-100 bg-gray-50 p-4 cursor-pointer">
      {Icon ? (
        <div className="flex items-start gap-2">
          <Icon className="mt-0.5 h-4 w-4 text-navy-600 shrink-0" aria-hidden="true" />
          {text}
        </div>
      ) : (
        text
      )}
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1 h-4 w-4 rounded border-gray-300 text-navy-600"
      />
    </label>
  );
}
