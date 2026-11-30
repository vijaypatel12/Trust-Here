import { useState, useMemo } from 'react';
import { ShieldCheck, CheckCircle2, XCircle, Lock } from 'lucide-react';
import Card from '../../components/Card';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import FilterPills from '../../components/common/FilterPills';
import PageHeader from '../../components/common/PageHeader';
import SearchInput from '../../components/common/SearchInput';
import StatusBadge from '../../components/common/StatusBadge';
import SuccessBanner from '../../components/common/SuccessBanner';
import useTimedMessage from '../../components/common/useTimedMessage';
import CandidateDetailsModal from '../../components/hr/CandidateDetailsModal';
import { useHR } from '../../context/HRContext';
import { formatDate } from '../../utils/helpers';

const AUTH_FILTERS = ['All', 'Authorized', 'External'];
const STATUS_FILTERS = ['All', 'Pending', 'Verified', 'Flagged'];

/** How long the status-update confirmation stays visible, in milliseconds. */
const TOAST_DURATION_MS = 3000;

/**
 * Whether a candidate's offer passes the authorization filter.
 *
 * @param {object} candidate - Candidate record.
 * @param {'All'|'Authorized'|'External'} authFilter - Selected authorization filter.
 * @returns {boolean} True when the candidate should be listed.
 */
function matchesAuthFilter(candidate, authFilter) {
  if (authFilter === 'Authorized') return candidate.authorizedToReview;
  if (authFilter === 'External') return !candidate.authorizedToReview;
  return true;
}

/**
 * Segmented control for choosing between authorized and external offers.
 *
 * @param {object} props
 * @param {string} props.value - Selected option.
 * @param {(option: string) => void} props.onChange - Called with the clicked option.
 */
function AuthorizationToggle({ value, onChange }) {
  return (
    <div
      role="group"
      aria-label="Filter offers by review authorization"
      className="flex gap-1 rounded-xl bg-gray-100 p-1"
    >
      {AUTH_FILTERS.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => onChange(option)}
          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
            value === option
              ? 'bg-white text-navy-900 shadow-sm'
              : 'text-gray-600 hover:text-navy-900'
          }`}
        >
          {option}
        </button>
      ))}
    </div>
  );
}

/**
 * Offer awaiting HR verification, with inspect and quick verify / flag actions.
 *
 * @param {object} props
 * @param {object} props.candidate - Candidate record carrying the offer under review.
 * @param {() => void} props.onInspect - Opens the candidate details dialog.
 * @param {(status: 'Verified'|'Flagged') => void} props.onQuickUpdate - Applies a status from the queue.
 */
function VerificationQueueCard({ candidate, onInspect, onQuickUpdate }) {
  return (
    <Card hover>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-semibold text-navy-600">
              {candidate.offerId}
            </span>
            <h3 className="text-base font-bold text-navy-900">{candidate.name}</h3>
            <StatusBadge status={candidate.verificationStatus} />
            <Badge color={candidate.authorizedToReview ? 'accent' : 'gray'} size="sm">
              {candidate.authorizedToReview ? 'Authorized' : 'Read-Only'}
            </Badge>
          </div>

          <p className="text-sm text-gray-700">
            {candidate.companyName} · <span className="text-gray-500">{candidate.jobRole}</span>
          </p>

          <div className="flex flex-wrap items-center gap-4 text-xs text-gray-500">
            <span className="inline-flex items-center gap-1 font-medium text-navy-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              AI Trust Score: {candidate.trustScore}%
            </span>
            <span>Uploaded {formatDate(candidate.uploadDate)}</span>
            <span className="inline-flex items-center gap-1">
              <Lock className="h-3.5 w-3.5 text-gray-400" />
              Salary Consent: {candidate.consentStatus}
            </span>
          </div>

          <p className="text-xs text-gray-500">{candidate.reviewNotes}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button variant="outline" size="sm" onClick={onInspect}>
            Inspect
          </Button>

          {candidate.authorizedToReview ? (
            <>
              <Button
                variant="primary"
                size="sm"
                icon={CheckCircle2}
                disabled={candidate.verificationStatus === 'Verified'}
                onClick={() => onQuickUpdate('Verified')}
              >
                Verify
              </Button>
              <Button
                variant="danger"
                size="sm"
                icon={XCircle}
                disabled={candidate.verificationStatus === 'Flagged'}
                onClick={() => onQuickUpdate('Flagged')}
              >
                Flag
              </Button>
            </>
          ) : (
            <span className="rounded-xl bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-500">
              External Company
            </span>
          )}
        </div>
      </div>
    </Card>
  );
}

/**
 * HR verification queue: search and filter uploaded offers, inspect AI
 * checks, and verify or flag offers the HR user is authorized to review.
 */
export default function OfferVerification() {
  const { candidates, requestConsent, updateVerification } = useHR();
  const [query, setQuery] = useState('');
  const [authFilter, setAuthFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [selectedCandidateId, setSelectedCandidateId] = useState(null);
  const [toast, showToast] = useTimedMessage(TOAST_DURATION_MS);

  const selectedCandidate =
    candidates.find((c) => c.id === selectedCandidateId) || null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return candidates.filter((c) => {
      const matchesStatus =
        statusFilter === 'All' || c.verificationStatus === statusFilter;
      const matchesQuery =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.offerId.toLowerCase().includes(q) ||
        c.companyName.toLowerCase().includes(q) ||
        c.jobRole.toLowerCase().includes(q);
      return matchesAuthFilter(c, authFilter) && matchesStatus && matchesQuery;
    });
  }, [candidates, query, authFilter, statusFilter]);

  const handleQuickUpdate = async (cand, newStatus) => {
    await updateVerification(
      cand.id,
      newStatus,
      `Status set to ${newStatus} from Offer Verification queue.`,
    );
    showToast(`${cand.offerId} (${cand.name}) marked as ${newStatus}.`);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Offer Verification"
        description="Review AI authenticity checks and update verification status for authorized company offers."
      />

      <SuccessBanner>{toast}</SuccessBanner>

      <Card padding="p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search offer ID, candidate, or role…"
          />

          <div className="flex flex-wrap items-center gap-3">
            <AuthorizationToggle value={authFilter} onChange={setAuthFilter} />
            <FilterPills
              label="Filter offers by verification status"
              options={STATUS_FILTERS}
              value={statusFilter}
              onChange={setStatusFilter}
              size="sm"
              className="flex gap-1.5"
            />
          </div>
        </div>
      </Card>

      <div className="space-y-4">
        {filtered.map((cand) => (
          <VerificationQueueCard
            key={cand.id}
            candidate={cand}
            onInspect={() => setSelectedCandidateId(cand.id)}
            onQuickUpdate={(status) => handleQuickUpdate(cand, status)}
          />
        ))}
      </div>

      <CandidateDetailsModal
        candidate={selectedCandidate}
        onClose={() => setSelectedCandidateId(null)}
        onRequestConsent={requestConsent}
        onUpdateVerification={updateVerification}
      />
    </div>
  );
}
