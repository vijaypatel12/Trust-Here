import { useState, useMemo } from 'react';
import { Search, History, Download } from 'lucide-react';
import Card from '../../components/Card';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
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

const severityBadge = {
  success: 'success',
  warning: 'warning',
  danger: 'danger',
  info: 'navy',
};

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
    const header = ['ID', 'Timestamp', 'Actor', 'Category', 'Action', 'Target', 'Details'];
    const rows = filtered.map((l) =>
      [l.id, l.timestamp, l.actor, l.category, l.action, l.target, l.details]
        .map((cell) => `"${String(cell || '').replace(/"/g, '""')}"`)
        .join(','),
    );
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `offertrust-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Administrative Audit Logs</h1>
          <p className="mt-1 text-sm text-gray-500">
            Timestamped compliance log of company approvals, fraud decisions, blacklist actions, and user governance.
          </p>
        </div>

        <Button variant="outline" icon={Download} onClick={handleExportCsv}>
          Export CSV
        </Button>
      </div>

      {/* Filters */}
      <Card padding="p-4">
        <div className="space-y-3">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search log ID, action, target entity, or details…"
              className="w-full rounded-xl border border-gray-200 bg-gray-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-navy-300 focus:bg-white focus:ring-2 focus:ring-navy-100"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                  categoryFilter === cat
                    ? 'bg-navy-700 text-white'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {/* Audit Log Table */}
      <Card padding="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-200 bg-gray-50 text-xs font-semibold uppercase tracking-wider text-gray-500">
              <tr>
                <th className="px-6 py-3.5">Log ID &amp; Timestamp</th>
                <th className="px-6 py-3.5">Actor</th>
                <th className="px-6 py-3.5">Category</th>
                <th className="px-6 py-3.5">Action &amp; Target</th>
                <th className="px-6 py-3.5">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center">
                    <History className="mx-auto h-8 w-8 text-gray-300" />
                    <p className="mt-2 text-sm font-medium text-gray-600">
                      No audit entries match your filters
                    </p>
                  </td>
                </tr>
              ) : (
                filtered.map((log) => (
                  <tr key={log.id} className="transition-colors hover:bg-gray-50/80">
                    <td className="px-6 py-4">
                      <p className="font-mono text-xs font-semibold text-navy-700">{log.id}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-gray-500">
                        {log.timestamp}
                      </p>
                    </td>
                    <td className="px-6 py-4">
                      <p className="text-xs font-semibold text-navy-900">{log.actor}</p>
                      <p className="text-[11px] text-gray-400">{log.role}</p>
                    </td>
                    <td className="px-6 py-4">
                      <Badge color={severityBadge[log.severity] || 'gray'} size="sm">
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
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
