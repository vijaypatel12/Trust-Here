/**
 * Centered "nothing to show" message with an icon. The parent supplies the
 * surrounding container (a table cell, a Card, …) and its padding.
 *
 * @param {object} props
 * @param {import('react').ComponentType<{className?: string}>} props.icon - Lucide icon component.
 * @param {import('react').ReactNode} props.title - Primary message.
 * @param {import('react').ReactNode} [props.hint] - Secondary guidance shown under the title.
 */
export default function EmptyState({ icon: Icon, title, hint }) {
  return (
    <>
      <Icon className="mx-auto h-8 w-8 text-gray-300" aria-hidden="true" />
      <p className="mt-2 text-sm font-medium text-gray-600">{title}</p>
      {hint && <p className="mt-1 text-xs text-gray-400">{hint}</p>}
    </>
  );
}
