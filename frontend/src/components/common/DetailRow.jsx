/**
 * Label/value line for summary lists inside dialogs and review panels.
 * The caller supplies the styled value element as children.
 *
 * @param {object} props
 * @param {string} props.label - Field name shown on the left.
 * @param {import('react').ReactNode} props.children - Value element shown on the right.
 */
export default function DetailRow({ label, children }) {
  return (
    <div className="flex justify-between">
      <span className="text-gray-500">{label}</span>
      {children}
    </div>
  );
}
