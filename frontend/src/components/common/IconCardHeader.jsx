import Card from '../Card';

/**
 * Card header with a tinted icon tile followed by a title and description.
 *
 * @param {object} props
 * @param {import('react').ComponentType<{className?: string}>} props.icon - Lucide icon component.
 * @param {import('react').ReactNode} props.title - Card title.
 * @param {import('react').ReactNode} props.description - Card description.
 */
export default function IconCardHeader({ icon: Icon, title, description }) {
  return (
    <Card.Header>
      <div className="flex items-center gap-2.5">
        <div className="rounded-xl bg-navy-50 p-2 text-navy-700">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <Card.Title>{title}</Card.Title>
          <Card.Description>{description}</Card.Description>
        </div>
      </div>
    </Card.Header>
  );
}
