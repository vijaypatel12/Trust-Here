import { useState, useMemo } from 'react';
import { History, Download } from 'lucide-react';
import Card from '../../components/Card';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import DataTable from '../../components/common/DataTable';
import EmptyState from '../../components/common/EmptyState';
import FilterPills from '../../components/common/FilterPills';
import PageHeader from '../../components/common/PageHeader';
import SearchInput from '../../components/common/SearchInput';
import { getSeverityColor } from '../../components/common/statusColors';
import { useAdmin } from '../../context/AdminContext';

const CATEGORIES = [
  'All',
  'Company Verification',
  'Verification Request',
  'Fraud Investigation',
  'Blacklist Action',
  'User Management',
  'Settings',
];

const COLUMNS = [
  { label: 'Log ID & Timestamp' },
  { label: 'Actor' },
  { label: 'Category' },
  { label: 'Action & Target' },
  { label: 'Details' },
];

const CSV_HEADER = ['ID', 'Timestamp', 'Actor', 'Category', 'Action', 'Target', 'Details'];
const CSV_MIME_TYPE = 'text/csv;charset=utf-8;';
const CSV_FILE_PREFIX = 'offertrust-audit-logs';

/**
 * Quotes a value for CSV output, doubling any embedded quotes.
 *
 * @param {unknown} cell - Raw cell value.
 * @returns {string} Quoted CSV cell.
 */
function toCsvCell(cell) {
  return `"${String(cell || '').replace(/"/g, '""')}"`;
}

/**
 * Serialises audit log entries to CSV text (header row included).
 *
 * @param {Array<object>} logs - Audit log entries.
 * @returns {string} CSV document.
 */
function buildAuditCsv(logs) {
  const rows = logs.map((log) =>
    [log.id, log.timestamp, log.actor, log.category, log.action, log.target, log.details]
      .map(toCsvCell)
      .join(','),
  );
  return [CSV_HEADER.join(','), ...rows].join('\n');
}

/**
 * Triggers a browser download of the given text as a file.
 *
 * @param {string} content - File contents.
 * @param {string} fileName - Suggested download name.
 * @param {string} mimeType - MIME type of the file.
 */
function downloadTextFile(content, fileName, mimeType) {
  const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * Admin audit trail with search, category filtering and CSV export of the
 * currently filtered entries.
 */
export default function AuditLogs() {
  const { auditLogs } = useAdmin();
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return auditLogs.filter((log) => {
      const matchesCat = categoryFilter === 'All' || log.category === categoryFilter;
      const matchesQuery =
        !q ||
        log.id.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        log.target.toLowerCase().includes(q) ||
        log.details.toLowerCase().includes(q) ||
        log.actor.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [auditLogs, query, categoryFilter]);

  const handleExportCsv = () => {
    const exportDate = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      buildAuditCsv(filtered),
      `${CSV_FILE_PREFIX}-${exportDate}.csv`,
      CSV_MIME_TYPE,
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Administrative Audit Logs"
        description="Timestamped compliance log of company approvals, fraud decisions, blacklist actions, and user governance."
        actions={
          <Button variant="outline" icon={Download} onClick={handleExportCsv}>
            Export CSV
          </Button>
        }
      />

      <Card padding="p-4">
        <div className="space-y-3">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search log ID, action, target entity, or details…"
            className="relative max-w-md"
          />
          <FilterPills
            label="Filter audit logs by category"
            options={CATEGORIES}
            value={categoryFilter}
            onChange={setCategoryFilter}
            size="sm"
          />
        </div>
      </Card>

      <DataTable
        columns={COLUMNS}
        empty={
          filtered.length === 0 && (
            <EmptyState icon={History} title="No audit entries match your filters" />
          )
        }
      >
        {filtered.map((log) => (
          <DataTable.Row key={log.id}>
            <td className="px-6 py-4">
              <p className="font-mono text-xs font-semibold text-navy-700">{log.id}</p>
              <p className="mt-0.5 font-mono text-[11px] text-gray-500">{log.timestamp}</p>
            </td>
            <td className="px-6 py-4">
              <p className="text-xs font-semibold text-navy-900">{log.actor}</p>
              <p className="text-[11px] text-gray-400">{log.role}</p>
            </td>
            <td className="px-6 py-4">
              <Badge color={getSeverityColor(log.severity)} size="sm">
                {log.category}
              </Badge>
            </td>
            <td className="px-6 py-4">
              <p className="font-semibold text-navy-900">{log.action}</p>
              <p className="text-xs text-navy-700">{log.target}</p>
            </td>
            <td className="px-6 py-4 text-xs leading-relaxed text-gray-600 max-w-md">
              {log.details}
            </td>
          </DataTable.Row>
        ))}
      </DataTable>
    </div>
  );
}
