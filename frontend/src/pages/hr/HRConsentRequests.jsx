import { useState, useMemo } from 'react';
import { LockKeyhole, Send, CheckCircle2, Eye } from 'lucide-react';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import DataTable from '../../components/common/DataTable';
import FilterPills from '../../components/common/FilterPills';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import CandidateDetailsModal from '../../components/hr/CandidateDetailsModal';
import {
  CONSENT_STATUS,
  canRequestConsent,
  hasCompensationAccess,
} from '../../components/hr/consent';
import { useHR } from '../../context/HRContext';
import { formatDate } from '../../utils/helpers';

const ALL_FILTER = 'All';

const CONSENT_FILTERS = [
  ALL_FILTER,
  CONSENT_STATUS.APPROVED,
  CONSENT_STATUS.PENDING,
  CONSENT_STATUS.NOT_REQUESTED,
  CONSENT_STATUS.REJECTED,
];

const COLUMNS = [
  { label: 'Candidate' },
  { label: 'Offer & Role' },
  { label: 'Permission Status' },
  { label: 'Compensation Access' },
  { label: 'Action', align: 'right' },
];

/**
 * Compensation cell: salary figures when consent is approved, otherwise a
 * "restricted" placeholder.
 *
 * @param {object} props
 * @param {object} props.candidate - Candidate record.
 */
function CompensationAccessCell({ candidate }) {
  if (!hasCompensationAccess(candidate)) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-400">
        <LockKeyhole className="h-3.5 w-3.5" />
        Restricted (No Consent)
      </span>
    );
  }

  return (
    <div>
      <p className="inline-flex items-center gap-1 text-sm font-bold text-navy-900">
        <CheckCircle2 className="h-4 w-4 text-success-600" />
        {candidate.compensation.totalCtc}
      </p>
      <p className="text-[11px] text-gray-500">Fixed: {candidate.compensation.fixedPay}</p>
    </div>
  );
}

/**
 * HR view of compensation consent across candidates: filter by consent
 * status, send permission requests and inspect approved access.
 */
export default function HRConsentRequests() {
  const { candidates, requestConsent, updateVerification } = useHR();
  const [filter, setFilter] = useState(ALL_FILTER);
  const [selectedCandidateId, setSelectedCandidateId] = useState(null);

  const selectedCandidate =
    candidates.find((c) => c.id === selectedCandidateId) || null;

  const filtered = useMemo(() => {
    if (filter === ALL_FILTER) return candidates;
    return candidates.filter((c) => c.consentStatus === filter);
  }, [candidates, filter]);

  const approvedCount = candidates.filter(
    (c) => c.consentStatus === CONSENT_STATUS.APPROVED,
  ).length;
  const pendingCount = candidates.filter(
    (c) => c.consentStatus === CONSENT_STATUS.PENDING,
  ).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Consent Requests"
        description="Request candidate permission to inspect compensation details and monitor active approvals."
        actions={
          <div className="flex items-center gap-2">
            <Badge color="success" size="md">{approvedCount} Approved</Badge>
            <Badge color="warning" size="md">{pendingCount} Pending</Badge>
          </div>
        }
      />

      {/* Privacy rule reminder */}
      <div className="flex items-start gap-3 rounded-2xl border border-navy-200 gradient-card p-4 shadow-card">
        <LockKeyhole className="mt-0.5 h-5 w-5 shrink-0 text-navy-700" />
        <p className="text-xs leading-relaxed text-gray-700">
          <strong>Strict Consent Policy:</strong> OfferTrust never exposes private candidate salary figures unless the candidate&apos;s consent status is <strong>Approved</strong>. Candidates may revoke access at any time.
        </p>
      </div>

      <FilterPills
        label="Filter candidates by consent status"
        options={CONSENT_FILTERS}
        value={filter}
        onChange={setFilter}
        variant="outline"
      />

      <DataTable columns={COLUMNS}>
        {filtered.map((cand) => (
          <DataTable.Row key={cand.id}>
            <td className="px-6 py-4">
              <p className="font-semibold text-navy-900">{cand.name}</p>
              <p className="text-xs text-gray-500">{cand.email}</p>
            </td>
            <td className="px-6 py-4">
              <p className="font-medium text-gray-800">{cand.companyName}</p>
              <p className="text-xs text-gray-500">
                {cand.jobRole} · <span className="font-mono">{cand.offerId}</span>
              </p>
            </td>
            <td className="px-6 py-4">
              <StatusBadge status={cand.consentStatus} />
              {cand.consentRequestedAt && (
                <p className="mt-1 text-[11px] text-gray-400">
                  Requested {formatDate(cand.consentRequestedAt)}
                </p>
              )}
            </td>
            <td className="px-6 py-4">
              <CompensationAccessCell candidate={cand} />
            </td>
            <td className="px-6 py-4 text-right">
              {canRequestConsent(cand) ? (
                <Button
                  variant="primary"
                  size="sm"
                  icon={Send}
                  onClick={() => requestConsent(cand.id)}
                >
                  Request Permission
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  icon={Eye}
                  onClick={() => setSelectedCandidateId(cand.id)}
                >
                  View Details
                </Button>
              )}
            </td>
          </DataTable.Row>
        ))}
      </DataTable>

      <CandidateDetailsModal
        candidate={selectedCandidate}
        onClose={() => setSelectedCandidateId(null)}
        onRequestConsent={requestConsent}
        onUpdateVerification={updateVerification}
      />
    </div>
  );
}
