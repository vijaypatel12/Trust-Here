import { useState, useMemo } from 'react';
import {
  Building2,
  CheckCircle2,
  XCircle,
  Globe,
  Mail,
  FileText,
  Eye,
  Clock,
} from 'lucide-react';
import Card from '../../components/Card';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import DataTable from '../../components/common/DataTable';
import EmptyState from '../../components/common/EmptyState';
import FilterPills from '../../components/common/FilterPills';
import Modal from '../../components/common/Modal';
import PageHeader from '../../components/common/PageHeader';
import SearchInput from '../../components/common/SearchInput';
import StatusBadge from '../../components/common/StatusBadge';
import SuccessBanner from '../../components/common/SuccessBanner';
import useTimedMessage from '../../components/common/useTimedMessage';
import { getTrustScoreTextClass } from '../../components/common/statusColors';
import { useAdmin } from '../../context/AdminContext';
import { formatDate } from '../../utils/helpers';

const STATUS = Object.freeze({
  PENDING: 'Pending Approval',
  VERIFIED: 'Verified',
  REJECTED: 'Rejected',
});

const STATUS_FILTERS = ['All', STATUS.PENDING, STATUS.VERIFIED, STATUS.REJECTED];

const COLUMNS = [
  { label: 'Organization' },
  { label: 'Domain & Contact' },
  { label: 'Registration / CIN' },
  { label: 'AI Score' },
  { label: 'Offers Issued' },
  { label: 'Verification' },
  { label: 'Actions', align: 'right' },
];

/** How long the decision confirmation stays visible, in milliseconds. */
const TOAST_DURATION_MS = 4000;

/**
 * One labelled fact in the registration packet grid.
 *
 * @param {object} props
 * @param {import('react').ComponentType<{className?: string}>} props.icon - Lucide icon component.
 * @param {string} props.label - Field name.
 * @param {string} [props.valueClassName='font-medium text-navy-900'] - Classes for the value text.
 * @param {import('react').ReactNode} props.children - Field value.
 */
function PacketField({ icon: Icon, label, valueClassName = 'font-medium text-navy-900', children }) {
  return (
    <div className="flex items-center gap-2">
      <Icon className="h-4 w-4 text-navy-600 shrink-0" />
      <div>
        <p className="text-gray-400">{label}</p>
        <p className={valueClassName}>{children}</p>
      </div>
    </div>
  );
}

/**
 * Dialog for reviewing a company's registration packet and recording an
 * approve / reject / re-open decision.
 *
 * @param {object} props
 * @param {object} props.company - Company record under review.
 * @param {string} props.reviewNote - Admin review note.
 * @param {(value: string) => void} props.onReviewNoteChange - Called when the note changes.
 * @param {boolean} props.submitting - Whether a decision is currently being saved.
 * @param {(decision: string) => void} props.onDecision - Called with the chosen verification status.
 * @param {() => void} props.onClose - Called when the dialog is dismissed.
 */
function CompanyReviewModal({
  company,
  reviewNote,
  onReviewNoteChange,
  submitting,
  onDecision,
  onClose,
}) {
  return (
    <Modal
      onClose={onClose}
      label={`Company verification review: ${company.companyName}`}
      className="max-h-[90vh] max-w-xl overflow-y-auto p-6"
    >
      <div className="flex items-start justify-between border-b border-gray-100 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-semibold text-navy-600">{company.id}</span>
            <StatusBadge status={company.verificationStatus} />
          </div>
          <h3 className="mt-1 text-lg font-bold text-navy-900">{company.companyName}</h3>
          <p className="text-xs text-gray-500">
            {company.industry} · {company.headquarters}
          </p>
        </div>
        <Modal.CloseButton onClick={onClose} />
      </div>

      {/* Registration packet details */}
      <div className="mt-4 grid gap-3 rounded-xl border border-gray-100 bg-gray-50 p-4 text-xs sm:grid-cols-2">
        <PacketField icon={Mail} label="Official Email">
          {company.officialEmail}
        </PacketField>
        <PacketField icon={Globe} label="Website & Domain">
          {company.website}
        </PacketField>
        <PacketField
          icon={FileText}
          label="Registration / CIN"
          valueClassName="font-mono font-semibold text-navy-900"
        >
          {company.registrationNumber}
        </PacketField>
        <PacketField
          icon={Clock}
          label="Submitted / AI Score"
          valueClassName="font-semibold text-navy-900"
        >
          {formatDate(company.submittedAt)} · {company.aiDomainScore}%
        </PacketField>
      </div>

      {/* Verification checklist */}
      <div className="mt-4">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-500">
          Verification Packet Checks
        </p>
        <div className="space-y-2">
          {company.checklist.map((item) => (
            <div
              key={item.label}
              className="flex items-center justify-between rounded-xl border border-gray-100 px-3.5 py-2.5 text-xs"
            >
              <span className="font-medium text-navy-900">{item.label}</span>
              {item.completed ? (
                <Badge color="success" size="sm">Passed</Badge>
              ) : (
                <Badge color="warning" size="sm">Incomplete</Badge>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="mt-4">
        <label
          htmlFor="company-review-note"
          className="mb-1 block text-xs font-medium text-gray-700"
        >
          Admin Verification Review Note
        </label>
        <textarea
          id="company-review-note"
          rows={3}
          value={reviewNote}
          onChange={(e) => onReviewNoteChange(e.target.value)}
          placeholder="Document CIN match, domain ownership validation, or rejection reason…"
          className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm outline-none focus:border-navy-400 focus:ring-2 focus:ring-navy-100"
        />
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
        {company.verificationStatus !== STATUS.PENDING && (
          <Button
            variant="outline"
            size="sm"
            disabled={submitting}
            onClick={() => onDecision(STATUS.PENDING)}
          >
            Re-open as Pending
          </Button>
        )}
        <Button
          variant="danger"
          size="sm"
          icon={XCircle}
          disabled={submitting || company.verificationStatus === STATUS.REJECTED}
          onClick={() => onDecision(STATUS.REJECTED)}
        >
          Reject Verification
        </Button>
        <Button
          variant="primary"
          size="sm"
          icon={CheckCircle2}
          disabled={submitting || company.verificationStatus === STATUS.VERIFIED}
          onClick={() => onDecision(STATUS.VERIFIED)}
        >
          Approve &amp; Verify Company
        </Button>
      </div>
    </Modal>
  );
}

/**
 * Admin page listing company registrations with search, status filtering and
 * a review dialog for approving or rejecting verification.
 */
export default function ManageCompanies() {
  const { companies, reviewCompanyVerification } = useAdmin();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [selectedId, setSelectedId] = useState(null);
  const [reviewNote, setReviewNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [toast, showToast] = useTimedMessage(TOAST_DURATION_MS);

  const selectedCompany = companies.find((c) => c.id === selectedId) || null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return companies.filter((c) => {
      const matchesStatus =
        statusFilter === 'All' || c.verificationStatus === statusFilter;
      const matchesQuery =
        !q ||
        c.id.toLowerCase().includes(q) ||
        c.companyName.toLowerCase().includes(q) ||
        c.officialEmail.toLowerCase().includes(q) ||
        c.domain.toLowerCase().includes(q) ||
        c.registrationNumber.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [companies, query, statusFilter]);

  const openReview = (company) => {
    setSelectedId(company.id);
    setReviewNote(company.reviewNote || '');
  };

  const handleDecision = async (decision) => {
    if (!selectedCompany) return;
    setSubmitting(true);
    try {
      await reviewCompanyVerification(selectedCompany.id, decision, reviewNote);
      showToast(
        `${selectedCompany.companyName} verification status set to "${decision}" and recorded in Audit Logs.`,
      );
      setSelectedId(null);
      setReviewNote('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Manage Companies"
        description="Review company registration packets, validate CIN/domain checks, and approve or reject verification status."
      />

      <SuccessBanner>{toast}</SuccessBanner>

      <Card padding="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search company name, domain, email, or CIN…"
          />
          <FilterPills
            label="Filter companies by verification status"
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
            <EmptyState icon={Building2} title="No companies match your search criteria" />
          )
        }
      >
        {filtered.map((company) => {
          const isPending = company.verificationStatus === STATUS.PENDING;
          return (
            <DataTable.Row key={company.id}>
              <td className="px-6 py-4">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-navy-600">
                    {company.id}
                  </span>
                </div>
                <p className="font-semibold text-navy-900">{company.companyName}</p>
                <p className="text-xs text-gray-400">
                  {company.industry} · {company.headquarters}
                </p>
              </td>
              <td className="px-6 py-4 text-xs">
                <p className="font-medium text-navy-800">{company.domain}</p>
                <p className="text-gray-500">{company.officialEmail}</p>
              </td>
              <td className="px-6 py-4">
                <p className="font-mono text-xs font-medium text-gray-700">
                  {company.registrationNumber}
                </p>
                <p className="text-[11px] text-gray-400">
                  Submitted {formatDate(company.submittedAt)}
                </p>
              </td>
              <td className="px-6 py-4">
                <span
                  className={`text-sm font-bold ${getTrustScoreTextClass(company.aiDomainScore)}`}
                >
                  {company.aiDomainScore}%
                </span>
              </td>
              <td className="px-6 py-4 text-xs text-gray-600">
                <span className="font-semibold text-navy-900">{company.offersIssued}</span>{' '}
                issued ({company.verifiedOffers} verified)
              </td>
              <td className="px-6 py-4">
                <StatusBadge status={company.verificationStatus} />
              </td>
              <td className="px-6 py-4 text-right">
                <Button
                  variant={isPending ? 'primary' : 'outline'}
                  size="sm"
                  icon={Eye}
                  onClick={() => openReview(company)}
                >
                  {isPending ? 'Review' : 'Inspect'}
                </Button>
              </td>
            </DataTable.Row>
          );
        })}
      </DataTable>

      {selectedCompany && (
        <CompanyReviewModal
          company={selectedCompany}
          reviewNote={reviewNote}
          onReviewNoteChange={setReviewNote}
          submitting={submitting}
          onDecision={handleDecision}
          onClose={() => setSelectedId(null)}
        />
      )}
    </div>
  );
}
