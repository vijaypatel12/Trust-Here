import Badge from '../Badge';
import { getStatusColor } from './statusColors';

/**
 * Badge whose colour is derived from a domain status label.
 *
 * @param {object} props
 * @param {string} props.status - Status label used to pick the colour (and shown by default).
 * @param {boolean} [props.dot=true] - Whether to render the leading status dot.
 * @param {'sm'|'md'|'lg'} [props.size='sm'] - Badge size.
 * @param {import('react').ReactNode} [props.children] - Custom content; defaults to the status label.
 */
export default function StatusBadge({ status, dot = true, size = 'sm', children }) {
  return (
    <Badge color={getStatusColor(status)} dot={dot} size={size}>
      {children ?? status}
    </Badge>
  );
}
