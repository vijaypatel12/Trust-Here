/**
 * Standard page heading: title, optional inline badge, description and
 * optional right-aligned actions.
 *
 * @param {object} props
 * @param {import('react').ReactNode} props.title - Page title rendered as the `<h1>`.
 * @param {import('react').ReactNode} [props.description] - Supporting text under the title.
 * @param {import('react').ReactNode} [props.badge] - Badge rendered beside the title.
 * @param {import('react').ReactNode} [props.actions] - Buttons/badges aligned to the right on wide screens.
 * @param {string} [props.gap='gap-3'] - Tailwind gap class between the heading and the actions.
 */
export default function PageHeader({ title, description, badge, actions, gap = 'gap-3' }) {
  const heading = <h1 className="text-2xl font-bold text-navy-900">{title}</h1>;

  const intro = (
    <div>
      {badge ? (
        <div className="flex flex-wrap items-center gap-2.5">
          {heading}
          {badge}
        </div>
      ) : (
        heading
      )}
      {description && <p className="mt-1 text-sm text-gray-500">{description}</p>}
    </div>
  );

  if (!actions) return intro;

  return (
    <div className={`flex flex-col sm:flex-row sm:items-center sm:justify-between ${gap}`}>
      {intro}
      {actions}
    </div>
  );
}
