import { useState, useMemo } from 'react';
import { UserCheck, Eye, ShieldAlert } from 'lucide-react';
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

const STATUS_FILTERS = ['All', 'Active', 'Pending Review', 'Suspended', 'Blacklisted'];

const COLUMNS = [
  { label: 'ID' },
  { label: 'HR Professional' },
  { label: 'Organization' },
  { label: 'Verification Activity' },
  { label: 'Status' },
  { label: 'Joined' },
  { label: 'Action', align: 'right' },
];

/**
 * Dialog for reviewing an HR account and changing its standing.
 *
 * @param {object} props
 * @param {object} props.hr - HR user record being managed.
 * @param {string} props.reason - Governance note typed by the admin.
 * @param {(value: string) => void} props.onReasonChange - Called when the governance note changes.
 * @param {string} props.errorMsg - Error from the last failed status change, if any.
 * @param {(status: string) => void} props.onStatusChange - Called with the requested account status.
 * @param {() => void} props.onClose - Called when the dialog is dismissed.
 */
function HRAccountModal({ hr, reason, onReasonChange, errorMsg, onStatusChange, onClose }) {
  return (
    <Modal onClose={onClose} label={`HR account: ${hr.name}`} className="max-w-lg p-6">
      <div className="flex items-start justify-between border-b border-gray-100 pb-4">
        <div>
          <p className="font-mono text-xs font-semibold text-navy-600">{hr.id}</p>
          <h3 className="text-lg font-bold text-navy-900">{hr.name}</h3>
          <p className="text-xs text-gray-500">{hr.email}</p>
        </div>
        <Modal.CloseButton onClick={onClose} />
      </div>

      <div className="mt-4 space-y-2.5 text-sm">
        <DetailRow label="Organization">
          <span className="font-medium text-navy-900">{hr.company}</span>
        </DetailRow>
        <DetailRow label="Designation">
          <span className="text-gray-700">{hr.designation}</span>
        </DetailRow>
        <DetailRow label="Verifications Reviewed">
          <span className="font-semibold text-navy-900">{hr.verificationsReviewed}</span>
        </DetailRow>
        <DetailRow label="Consent Requests Sent">
          <span className="text-gray-700">{hr.consentRequestsSent}</span>
        </DetailRow>
        <DetailRow label="Account Status">
          <StatusBadge status={hr.accountStatus} />
        </DetailRow>
      </div>

      <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-warning-200 bg-warning-50 p-3 text-xs text-warning-600">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          HR professionals cannot be blacklisted based on unverified allegations. Confirmed evidence via Fraud Reports is required.
        </span>
      </div>

      <ErrorBanner className="mt-3">{errorMsg}</ErrorBanner>

      <div className="mt-4">
        <label htmlFor="hr-audit-note" className="mb-1 block text-xs font-medium text-gray-700">
          Audit Reason / Governance Note
        </label>
        <input
          id="hr-audit-note"
          type="text"
          value={reason}
          onChange={(e) => onReasonChange(e.target.value)}
          placeholder="Document reason for HR status change…"
          className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-sm outline-none focus:border-navy-400 focus:ring-2 focus:ring-navy-100"
        />
      </div>

      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Button
          variant="primary"
          size="sm"
          disabled={hr.accountStatus === 'Active'}
          onClick={() => onStatusChange('Active')}
        >
          Approve / Activate
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={hr.accountStatus === 'Pending Review'}
          onClick={() => onStatusChange('Pending Review')}
        >
          Flag for Review
        </Button>
        <Button
          variant="danger"
          size="sm"
          disabled={hr.accountStatus === 'Suspended'}
          onClick={() => onStatusChange('Suspended')}
        >
          Suspend Account
        </Button>
      </div>
    </Modal>
  );
}

/**
 * Admin page listing HR professional accounts with search, status filtering
 * and a dialog for changing account standing.
 */
export default function ManageHR() {
  const { hrUsers, updateHRStatus } = useAdmin();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [selectedId, setSelectedId] = useState(null);
  const [reason, setReason] = useState('');
  const [toast, showToast] = useTimedMessage();
  const [errorMsg, setErrorMsg] = useState('');

  const selectedHR = hrUsers.find((h) => h.id === selectedId) || null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return hrUsers.filter((h) => {
      const matchesStatus = statusFilter === 'All' || h.accountStatus === statusFilter;
      const matchesQuery =
        !q ||
        h.id.toLowerCase().includes(q) ||
        h.name.toLowerCase().includes(q) ||
        h.email.toLowerCase().includes(q) ||
        h.company.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [hrUsers, query, statusFilter]);

  const openAccount = (hrId) => {
    setSelectedId(hrId);
    setReason('');
    setErrorMsg('');
  };

  const handleStatusChange = async (newStatus) => {
    if (!selectedHR) return;
    setErrorMsg('');
    try {
      await updateHRStatus(selectedHR.id, newStatus, reason);
      showToast(`${selectedHR.name} HR account status updated to ${newStatus}.`);
      setReason('');
      setSelectedId(null);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Manage HR Professionals"
        description="Oversee recruiter accounts, consent audit metrics, and compliance standing across organizations."
      />

      <SuccessBanner>{toast}</SuccessBanner>

      <Card padding="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search HR name, email, or company…"
          />
          <FilterPills
            label="Filter HR accounts by status"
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
            <EmptyState icon={UserCheck} title="No HR accounts match your filters" />
          )
        }
      >
        {filtered.map((hr) => (
          <DataTable.Row key={hr.id}>
            <td className="px-6 py-4 font-mono text-xs font-semibold text-navy-700">{hr.id}</td>
            <td className="px-6 py-4">
              <p className="font-semibold text-navy-900">{hr.name}</p>
              <p className="text-xs text-gray-500">{hr.email}</p>
            </td>
            <td className="px-6 py-4">
              <p className="text-gray-800">{hr.company}</p>
              <p className="text-xs text-gray-400">{hr.designation}</p>
            </td>
            <td className="px-6 py-4 text-xs text-gray-600">
              <p>{hr.verificationsReviewed} offers reviewed</p>
              <p className="text-gray-400">
                {hr.consentRequestsSent} consents · {hr.fraudEscalations} alerts
              </p>
            </td>
            <td className="px-6 py-4">
              <StatusBadge status={hr.accountStatus} />
            </td>
            <td className="px-6 py-4 text-xs text-gray-500">{formatDate(hr.joinedAt)}</td>
            <td className="px-6 py-4 text-right">
              <Button variant="outline" size="sm" icon={Eye} onClick={() => openAccount(hr.id)}>
                Manage
              </Button>
            </td>
          </DataTable.Row>
        ))}
      </DataTable>

      {selectedHR && (
        <HRAccountModal
          hr={selectedHR}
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
