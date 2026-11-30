import Card from '../Card';

/**
 * Icon tile colours keyed by tone.
 * @readonly
 */
const TONE_CLASSES = Object.freeze({
  navy: { bg: 'bg-navy-50', text: 'text-navy-700' },
  accent: { bg: 'bg-accent-50', text: 'text-accent-600' },
  success: { bg: 'bg-success-50', text: 'text-success-600' },
  warning: { bg: 'bg-warning-50', text: 'text-warning-600' },
  danger: { bg: 'bg-danger-50', text: 'text-danger-600' },
});

/**
 * KPI card for dashboard overviews: label, large value, tinted icon tile and
 * a line of supporting text.
 *
 * @param {object} props
 * @param {string} props.label - Metric name.
 * @param {import('react').ReactNode} props.value - Metric value.
 * @param {import('react').ReactNode} props.subtext - Supporting text under the value.
 * @param {import('react').ComponentType<{className?: string}>} props.icon - Lucide icon component.
 * @param {'navy'|'accent'|'success'|'warning'|'danger'} [props.tone='navy'] - Icon tile colour.
 * @param {string} [props.subtextClassName='text-gray-400'] - Text colour class for the subtext.
 */
export default function StatCard({
  label,
  value,
  subtext,
  icon: Icon,
  tone = 'navy',
  subtextClassName = 'text-gray-400',
}) {
  const { bg, text } = TONE_CLASSES[tone] || TONE_CLASSES.navy;

  return (
    <Card hover>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-gray-500">{label}</p>
          <p className="mt-1 text-3xl font-bold text-navy-900">{value}</p>
        </div>
        <div className={`rounded-xl p-2.5 ${bg}`}>
          <Icon className={`h-5 w-5 ${text}`} aria-hidden="true" />
        </div>
      </div>
      <p className={`mt-3 text-xs ${subtextClassName}`}>{subtext}</p>
    </Card>
  );
}
