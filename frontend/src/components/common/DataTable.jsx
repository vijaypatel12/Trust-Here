import Card from '../Card';

const HEAD_CLASSES = {
  standalone: 'border-b border-gray-200',
  embedded: 'border-y border-gray-100',
};

const HEAD_CELL_CLASSES = {
  standalone: 'px-6 py-3.5',
  embedded: 'px-6 py-3',
};

/**
 * @typedef {object} DataTableColumn
 * @property {string} label - Column heading text (also used as the React key).
 * @property {'left'|'right'} [align='left'] - Horizontal alignment of the heading.
 */

/**
 * Horizontally scrollable table shell with the shared header styling.
 * Rows are passed as children; when `empty` is provided it replaces the rows
 * with a single full-width cell.
 *
 * @param {object} props
 * @param {ReadonlyArray<DataTableColumn>} props.columns - Column headings, in order.
 * @param {import('react').ReactNode} props.children - `<tr>` rows (see `DataTable.Row`).
 * @param {import('react').ReactNode} [props.empty] - Empty-state content shown instead of the rows when truthy.
 * @param {boolean} [props.embedded=false] - Render without the Card wrapper, for tables
 *   placed inside an existing Card beneath a header.
 * @param {string} [props.headBorderClassName] - Border classes for the header row,
 *   replacing the variant's default.
 */
export default function DataTable({
  columns,
  children,
  empty,
  embedded = false,
  headBorderClassName,
}) {
  const variant = embedded ? 'embedded' : 'standalone';

  const table = (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead
          className={`${headBorderClassName || HEAD_CLASSES[variant]} bg-gray-50 text-xs font-semibold uppercase tracking-wider text-gray-500`}
        >
          <tr>
            {columns.map(({ label, align }) => (
              <th
                key={label}
                scope="col"
                className={`${HEAD_CELL_CLASSES[variant]}${align === 'right' ? ' text-right' : ''}`}
              >
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {empty ? (
            <tr>
              <td colSpan={columns.length} className="px-6 py-12 text-center">
                {empty}
              </td>
            </tr>
          ) : (
            children
          )}
        </tbody>
      </table>
    </div>
  );

  return embedded ? table : <Card padding="p-0">{table}</Card>;
}

/**
 * Table body row with the shared hover highlight.
 *
 * @param {object} props
 * @param {import('react').ReactNode} props.children - `<td>` cells.
 */
function DataTableRow({ children }) {
  return <tr className="transition-colors hover:bg-gray-50/80">{children}</tr>;
}

DataTable.Row = DataTableRow;
