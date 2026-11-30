import { ArrowRight } from 'lucide-react';
import Card from '../Card';
import Button from '../Button';

/**
 * Dashboard side panel: a titled Card with a short preview list and a
 * full-width link button pinned to the bottom.
 *
 * @param {object} props
 * @param {import('react').ReactNode} props.title - Panel title.
 * @param {import('react').ReactNode} props.description - Panel description.
 * @param {import('react').ReactNode} [props.aside] - Badge or icon shown at the right of the header.
 * @param {import('react').ReactNode} props.children - Panel body (usually `SummaryPanel.Item`s).
 * @param {string} props.linkTo - Route the footer button navigates to.
 * @param {import('react').ReactNode} props.linkLabel - Footer button text.
 * @param {'secondary'|'ghost'} [props.linkVariant='secondary'] - Footer button style.
 * @param {string} [props.className] - Extra classes for the Card (e.g. grid span).
 */
export default function SummaryPanel({
  title,
  description,
  aside,
  children,
  linkTo,
  linkLabel,
  linkVariant = 'secondary',
  className = '',
}) {
  return (
    <Card className={`flex flex-col justify-between ${className}`}>
      <div>
        <Card.Header>
          <div>
            <Card.Title>{title}</Card.Title>
            <Card.Description>{description}</Card.Description>
          </div>
          {aside}
        </Card.Header>
        {children}
      </div>

      <Button to={linkTo} variant={linkVariant} className="mt-4 w-full" iconRight={ArrowRight}>
        {linkLabel}
      </Button>
    </Card>
  );
}

/**
 * Preview tile inside a SummaryPanel: title and subtitle with a trailing badge.
 *
 * @param {object} props
 * @param {import('react').ReactNode} props.title - Primary line.
 * @param {import('react').ReactNode} props.subtitle - Secondary line.
 * @param {import('react').ReactNode} props.badge - Trailing status badge.
 * @param {string} [props.titleClassName] - Extra classes for the title (e.g. `line-clamp-1`).
 * @param {string} [props.subtitleClassName] - Extra classes for the subtitle (e.g. `font-mono`).
 */
function SummaryPanelItem({ title, subtitle, badge, titleClassName = '', subtitleClassName = '' }) {
  return (
    <div className="rounded-xl border border-gray-100 bg-gray-50/80 p-3.5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className={`text-sm font-semibold text-navy-900 ${titleClassName}`}>{title}</p>
          <p className={`text-xs text-gray-500 ${subtitleClassName}`}>{subtitle}</p>
        </div>
        {badge}
      </div>
    </div>
  );
}

SummaryPanel.Item = SummaryPanelItem;
