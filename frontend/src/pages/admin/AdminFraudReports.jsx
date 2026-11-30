import { useState, useMemo } from 'react';
import {
  AlertTriangle,
  ShieldAlert,
  FileSearch,
  Ban,
  ArrowRight,
} from 'lucide-react';
import Card from '../../components/Card';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import EmptyState from '../../components/common/EmptyState';
import FilterPills from '../../components/common/FilterPills';
import PageHeader from '../../components/common/PageHeader';
import SearchInput from '../../components/common/SearchInput';
import StatusBadge from '../../components/common/StatusBadge';
import SuccessBanner from '../../components/common/SuccessBanner';
import useTimedMessage from '../../components/common/useTimedMessage';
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

/**
 * Summary card for one fraud case in the admin queue.
 *
 * @param {object} props
 * @param {object} props.report - Fraud report record.
 * @param {() => void} props.onInvestigate - Called when the admin opens the investigation panel.
 */
function FraudCaseCard({ report, onInvestigate }) {
  const verifiedCount = report.evidence.filter((e) => e.verified).length;

  return (
    <Card hover>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-semibold text-navy-700">{report.id}</span>
            {report.reportType && (
              <Badge color="navy" size="sm">{report.reportType}</Badge>
            )}
            <StatusBadge status={report.status} />
            <Badge color={report.severity === 'High' ? 'danger' : 'warning'} size="sm">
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
          <Button variant="primary" size="sm" icon={FileSearch} onClick={onInvestigate}>
            Investigate Case
          </Button>
        </div>
      </div>
    </Card>
  );
}

/**
 * Admin fraud queue: searchable, filterable list of fraud reports with an
 * investigation panel for evidence review, decisions and blacklisting.
 */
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
  const [toast, showToast] = useTimedMessage();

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
      <PageHeader
        title="Fraud Reports & Investigation (Module 4)"
        description="Review submitted fraud allegations, inspect supporting evidence previews, record admin remarks, and track decision history."
        actions={
          <Button to="/admin/blacklist" className="self-start sm:self-auto" variant="outline" icon={Ban} iconRight={ArrowRight}>
            Blacklist Registry
          </Button>
        }
      />

      {/* Due-process policy banner */}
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

      <SuccessBanner>{toast}</SuccessBanner>

      <Card padding="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search case ID, reported entity, or reporter…"
          />
          <FilterPills
            label="Filter fraud reports by status"
            options={STATUS_FILTERS}
            value={statusFilter}
            onChange={setStatusFilter}
          />
        </div>
      </Card>

      <div className="space-y-4">
        {filtered.length === 0 ? (
          <Card className="py-12 text-center">
            <EmptyState icon={AlertTriangle} title="No fraud reports match your filters" />
          </Card>
        ) : (
          filtered.map((report) => (
            <FraudCaseCard
              key={report.id}
              report={report}
              onInvestigate={() => setSelectedId(report.id)}
            />
          ))
        )}
      </div>

      {selectedReport && (
        <AdminInvestigationPanel
          key={selectedReport.id}
          report={selectedReport}
          onClose={() => setSelectedId(null)}
          onToggleEvidence={toggleEvidenceVerified}
          onAddEvidence={addFraudEvidence}
          onSaveDecision={updateFraudInvestigation}
          onCommitBlacklist={blacklistFromFraudReport}
          onSuccessToast={showToast}
        />
      )}
    </div>
  );
}
