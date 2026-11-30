import { useState, useMemo } from 'react';
import { Users, Eye, LockKeyhole, ShieldAlert } from 'lucide-react';
import Card from '../../components/Card';
import Button from '../../components/Button';
import DataTable from '../../components/common/DataTable';
import DetailRow from '../../components/common/DetailRow';
import EmptyState from '../../components/common/EmptyState';
import ErrorBanner from '../../components/common/ErrorBanner';
import FilterPills from '../../components/common/FilterPills';
import Modal from '../../components/common/Modal';
import PageHeader from '../../components/common/PageHeader';
import SearchInput from '../../components/common/SearchInput';
import StatusBadge from '../../components/common/StatusBadge';
import SuccessBanner from '../../components/common/SuccessBanner';
import useTimedMessage from '../../components/common/useTimedMessage';
import { useAdmin } from '../../context/AdminContext';
import { formatDate } from '../../utils/helpers';

const STATUS_FILTERS = ['All', 'Active', 'Under Review', 'Suspended', 'Blacklisted'];

const COLUMNS = [
  { label: 'ID' },
  { label: 'Candidate' },
  { label: 'College & Cohort' },
  { label: 'Offers Breakdown' },
  { label: 'Status' },
  { label: 'Joined' },
  { label: 'Action', align: 'right' },
];

/**
 * Dialog for inspecting a candidate account and changing its standing.
 *
 * @param {object} props
 * @param {object} props.candidate - Candidate record being inspected.
 * @param {string} props.reason - Audit note typed by the admin.
 * @param {(value: string) => void} props.onReasonChange - Called when the audit note changes.
 * @param {string} props.errorMsg - Error from the last failed status change, if any.
 * @param {(status: string) => void} props.onStatusChange - Called with the requested account status.
 * @param {() => void} props.onClose - Called when the dialog is dismissed.
 */
function CandidateInspectionModal({
  candidate,
  reason,
  onReasonChange,
  errorMsg,
  onStatusChange,
  onClose,
}) {
  return (
    <Modal onClose={onClose} label={`Candidate account: ${candidate.name}`} className="max-w-lg p-6">
      <div className="flex items-start justify-between border-b border-gray-100 pb-4">
        <div>
          <p className="font-mono text-xs font-semibold text-navy-600">{candidate.id}</p>
          <h3 className="text-lg font-bold text-navy-900">{candidate.name}</h3>
          <p className="text-xs text-gray-500">{candidate.email}</p>
        </div>
        <Modal.CloseButton onClick={onClose} />
      </div>

      <div className="mt-4 space-y-2.5 text-sm">
        <DetailRow label="College / Institution">
          <span className="font-medium text-navy-900">
            {candidate.college} ({candidate.graduationYear})
          </span>
        </DetailRow>
        <DetailRow label="Offer Submissions">
          <span className="font-medium text-navy-900">
            {candidate.offersCount} total ({candidate.verifiedCount} verified,{' '}
            {candidate.pendingCount} pending, {candidate.flaggedCount} flagged)
          </span>
        </DetailRow>
        <DetailRow label="Account Status">
          <StatusBadge status={candidate.accountStatus} />
        </DetailRow>
      </div>

      <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-navy-100 bg-navy-50 p-3 text-xs text-navy-700">
        <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0 text-navy-600" />
        <span>
          Candidate CTC &amp; salary records remain consent-gated and hidden from administrative views.
        </span>
      </div>

      <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-warning-200 bg-warning-50 p-3 text-xs text-warning-600">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          Blacklisting cannot be triggered from user listings. Confirmed fraud evidence and admin investigation via Fraud Reports are mandatory.
        </span>
      </div>

      <ErrorBanner className="mt-3">{errorMsg}</ErrorBanner>

      <div className="mt-4">
        <label
          htmlFor="candidate-audit-note"
          className="mb-1 block text-xs font-medium text-gray-700"
        >
          Administrative Audit Note
        </label>
        <input
          id="candidate-audit-note"
          type="text"
          value={reason}
          onChange={(e) => onReasonChange(e.target.value)}
          placeholder="Reason for status change (recorded in Audit Logs)…"
          className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-sm outline-none focus:border-navy-400 focus:ring-2 focus:ring-navy-100"
        />
      </div>

      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={candidate.accountStatus === 'Active'}
          onClick={() => onStatusChange('Active')}
        >
          Mark Active
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={candidate.accountStatus === 'Under Review'}
          onClick={() => onStatusChange('Under Review')}
        >
          Place Under Review
        </Button>
        <Button
          variant="danger"
          size="sm"
          disabled={candidate.accountStatus === 'Suspended'}
          onClick={() => onStatusChange('Suspended')}
        >
          Suspend Account
        </Button>
      </div>
    </Modal>
  );
}

/**
 * Admin page listing registered candidates with search, status filtering and
 * an inspection dialog for changing account standing.
 */
export default function ManageCandidates() {
  const { candidates, updateCandidateStatus } = useAdmin();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [selectedId, setSelectedId] = useState(null);
  const [reason, setReason] = useState('');
  const [toast, showToast] = useTimedMessage();
  const [errorMsg, setErrorMsg] = useState('');

  const selectedCandidate =
    candidates.find((c) => c.id === selectedId) || null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return candidates.filter((c) => {
      const matchesStatus = statusFilter === 'All' || c.accountStatus === statusFilter;
      const matchesQuery =
        !q ||
        c.id.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.college.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [candidates, query, statusFilter]);

  const openInspection = (candidateId) => {
    setSelectedId(candidateId);
    setReason('');
    setErrorMsg('');
  };

  const handleStatusChange = async (newStatus) => {
    if (!selectedCandidate) return;
    setErrorMsg('');
    try {
      await updateCandidateStatus(selectedCandidate.id, newStatus, reason);
      showToast(`${selectedCandidate.name} account status updated to ${newStatus}.`);
      setReason('');
      setSelectedId(null);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Manage Candidates"
        description="Review registered student accounts, verification activity, and account standing. Private salary data remains encrypted."
      />

      <SuccessBanner>{toast}</SuccessBanner>

      <Card padding="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search name, email, college, or ID…"
          />
          <FilterPills
            label="Filter candidates by account status"
            options={STATUS_FILTERS}
            value={statusFilter}
            onChange={setStatusFilter}
          />
        </div>
      </Card>

      <DataTable
        columns={COLUMNS}
        empty={
          filtered.length === 0 && (
            <EmptyState icon={Users} title="No candidates match your filter criteria" />
          )
        }
      >
        {filtered.map((candidate) => (
          <DataTable.Row key={candidate.id}>
            <td className="px-6 py-4 font-mono text-xs font-semibold text-navy-700">
              {candidate.id}
            </td>
            <td className="px-6 py-4">
              <p className="font-semibold text-navy-900">{candidate.name}</p>
              <p className="text-xs text-gray-500">{candidate.email}</p>
            </td>
            <td className="px-6 py-4">
              <p className="text-gray-800">{candidate.college}</p>
              <p className="text-xs text-gray-400">Class of {candidate.graduationYear}</p>
            </td>
            <td className="px-6 py-4 text-xs text-gray-600">
              <span className="font-semibold text-navy-900">{candidate.offersCount} total</span>{' '}
              · <span className="text-success-600">{candidate.verifiedCount} verified</span>
              {candidate.flaggedCount > 0 && (
                <>
                  {' '}· <span className="text-danger-600">{candidate.flaggedCount} flagged</span>
                </>
              )}
            </td>
            <td className="px-6 py-4">
              <StatusBadge status={candidate.accountStatus} />
            </td>
            <td className="px-6 py-4 text-xs text-gray-500">
              {formatDate(candidate.joinedAt)}
            </td>
            <td className="px-6 py-4 text-right">
              <Button
                variant="outline"
                size="sm"
                icon={Eye}
                onClick={() => openInspection(candidate.id)}
              >
                Inspect
              </Button>
            </td>
          </DataTable.Row>
        ))}
      </DataTable>

      {selectedCandidate && (
        <CandidateInspectionModal
          candidate={selectedCandidate}
          reason={reason}
          onReasonChange={setReason}
          errorMsg={errorMsg}
          onStatusChange={handleStatusChange}
          onClose={() => setSelectedId(null)}
        />
      )}
    </div>
  );
}
