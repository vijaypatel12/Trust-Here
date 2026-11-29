import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  AlertTriangle,
  ShieldAlert,
  CheckCircle2,
  FileSearch,
  Ban,
  ArrowRight,
} from 'lucide-react';
import Card from '../../components/Card';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import AdminInvestigationPanel from '../../components/fraud/AdminInvestigationPanel';
import { useAdmin } from '../../context/AdminContext';
import { formatDate } from '../../utils/helpers';

const STATUS_FILTERS = [
  'All',
  'Submitted',
  'Under Investigation',
  'Confirmed Fraud',
  'Dismissed',
];

const statusBadge = {
  Submitted: 'warning',
  'Under Investigation': 'accent',
  'Confirmed Fraud': 'danger',
  Dismissed: 'gray',
};

export default function AdminFraudReports() {
  const {
    fraudReports,
    toggleEvidenceVerified,
    addFraudEvidence,
    updateFraudInvestigation,
    blacklistFromFraudReport,
  } = useAdmin();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [selectedId, setSelectedId] = useState(null);
  const [toast, setToast] = useState('');

  const selectedReport = fraudReports.find((f) => f.id === selectedId) || null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return fraudReports.filter((f) => {
      const matchesStatus = statusFilter === 'All' || f.status === statusFilter;
      const matchesQuery =
        !q ||
        f.id.toLowerCase().includes(q) ||
        f.title.toLowerCase().includes(q) ||
        f.reportedEntity.toLowerCase().includes(q) ||
        f.reporter.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [fraudReports, query, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">
            Fraud Reports &amp; Investigation (Module 4)
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Review submitted fraud allegations, inspect supporting evidence previews, record admin remarks, and track decision history.
          </p>
        </div>

        <Link to="/admin/blacklist">
          <Button variant="outline" icon={Ban} iconRight={ArrowRight}>
            Blacklist Registry
          </Button>
        </Link>
      </div>

      {/* Due-process Policy Banner */}
      <div className="flex items-start gap-3 rounded-2xl border border-warning-200 bg-warning-50 px-5 py-4 text-sm text-navy-900">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-warning-600" />
        <div>
          <p className="font-semibold text-navy-900">
            Evidence-First Fraud Governance Policy
          </p>
          <p className="mt-0.5 text-xs text-gray-700">
            OfferTrust never blacklists a candidate, HR professional, or company based solely on an allegation. Supporting evidence must be verified and fraud must be formally confirmed before blacklisting is permitted.
          </p>
        </div>
      </div>

      {toast && (
        <div className="flex items-center gap-2 rounded-xl border border-success-200 bg-success-50 px-4 py-3 text-sm font-medium text-success-600">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {toast}
        </div>
      )}

      {/* Search & Status Filters */}
      <Card padding="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search case ID, reported entity, or reporter…"
              className="w-full rounded-xl border border-gray-200 bg-gray-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-navy-300 focus:bg-white focus:ring-2 focus:ring-navy-100"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setStatusFilter(f)}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                  statusFilter === f
                    ? 'bg-navy-700 text-white'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {/* Fraud Cases List */}
      <div className="space-y-4">
        {filtered.length === 0 ? (
          <Card className="py-12 text-center">
            <AlertTriangle className="mx-auto h-8 w-8 text-gray-300" />
            <p className="mt-2 text-sm font-medium text-gray-600">
              No fraud reports match your filters
            </p>
          </Card>
        ) : (
          filtered.map((report) => {
            const verifiedCount = report.evidence.filter((e) => e.verified).length;
            return (
              <Card key={report.id} hover>
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-navy-700">
                        {report.id}
                      </span>
                      {report.reportType && (
                        <Badge color="navy" size="sm">{report.reportType}</Badge>
                      )}
                      <Badge color={statusBadge[report.status] || 'gray'} dot size="sm">
                        {report.status}
                      </Badge>
                      <Badge
                        color={report.severity === 'High' ? 'danger' : 'warning'}
                        size="sm"
                      >
                        {report.severity} Severity
                      </Badge>
                      {report.blacklisted && (
                        <Badge color="danger" size="sm">
                          Blacklisted ({report.blacklistId})
                        </Badge>
                      )}
                      {!report.evidenceReviewed && (
                        <Badge color="gray" size="sm">
                          Unverified Allegation
                        </Badge>
                      )}
                    </div>

                    <h3 className="text-base font-bold text-navy-900">{report.title}</h3>
                    <p className="text-xs text-gray-600">
                      Reported Entity:{' '}
                      <span className="font-semibold text-navy-900">{report.reportedEntity}</span>{' '}
                      ({report.entityType}) · Reporter: {report.reporter}
                    </p>
                    <p className="text-xs leading-relaxed text-gray-600">
                      {report.description || report.summary}
                    </p>

                    <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-gray-500">
                      <span>
                        Supporting Evidence:{' '}
                        <strong className="text-navy-900">
                          {verifiedCount}/{report.evidence.length} verified
                        </strong>
                      </span>
                      <span>
                        Decision: <strong className="text-navy-900">{report.adminDecision}</strong>
                      </span>
                      <span>Submitted {formatDate(report.submittedAt)}</span>
                    </div>
                  </div>

                  <div className="shrink-0">
                    <Button
                      variant="primary"
                      size="sm"
                      icon={FileSearch}
                      onClick={() => setSelectedId(report.id)}
                    >
                      Investigate Case
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })
        )}
      </div>

      {/* Module 4: Admin Investigation Panel Modal */}
      {selectedReport && (
        <AdminInvestigationPanel
          key={selectedReport.id}
          report={selectedReport}
          onClose={() => setSelectedId(null)}
          onToggleEvidence={toggleEvidenceVerified}
          onAddEvidence={addFraudEvidence}
          onSaveDecision={updateFraudInvestigation}
          onCommitBlacklist={blacklistFromFraudReport}
          onSuccessToast={(msg) => {
            setToast(msg);
            setTimeout(() => setToast(''), 3500);
          }}
        />
      )}
    </div>
  );
}
