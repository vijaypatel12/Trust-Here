import { useState, useMemo } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  FileText,
  Building2,
  FileCheck2,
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
import { getTrustScoreTextClass } from '../../components/common/statusColors';
import { useAdmin } from '../../context/AdminContext';
import { formatDate } from '../../utils/helpers';

const ALL_TYPES = 'All Types';
const COMPANY_REGISTRATION = 'Company Registration';

const STATUS_FILTERS = ['All', 'Pending', 'Approved', 'Rejected'];
const TYPE_FILTERS = [ALL_TYPES, COMPANY_REGISTRATION, 'Offer Verification'];

/**
 * One verification request in the review queue, with its note field and
 * approve / reject controls.
 *
 * @param {object} props
 * @param {object} props.request - Verification request record.
 * @param {string} props.note - Current admin review note for this request.
 * @param {(note: string) => void} props.onNoteChange - Called when the note is edited.
 * @param {(decision: 'Approved'|'Rejected') => void} props.onDecision - Called with the admin's decision.
 */
function VerificationRequestCard({ request, note, onNoteChange, onDecision }) {
  const isCompanyRegistration = request.type === COMPANY_REGISTRATION;
  const TypeIcon = isCompanyRegistration ? Building2 : FileCheck2;

  return (
    <Card hover>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex-1 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-semibold text-navy-700">{request.id}</span>
            <Badge color={isCompanyRegistration ? 'navy' : 'accent'} size="sm">
              <TypeIcon className="h-3 w-3" />
              {request.type}
            </Badge>
            <StatusBadge status={request.status} />
          </div>

          <div>
            <h3 className="text-base font-bold text-navy-900">{request.entityName}</h3>
            <p className="text-xs text-gray-600">{request.detail}</p>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-gray-500">
            <span>
              Submitted by: <strong className="text-gray-700">{request.submittedBy}</strong>
            </span>
            <span>
              AI Trust Score:{' '}
              <strong className={getTrustScoreTextClass(request.aiScore)}>
                {request.aiScore}%
              </strong>
            </span>
            <span>Date: {formatDate(request.submittedAt)}</span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {request.artifacts.map((artifact) => (
              <span
                key={artifact}
                className="inline-flex items-center gap-1 rounded-lg bg-gray-100 px-2.5 py-1 text-[11px] font-medium text-gray-700"
              >
                <FileText className="h-3 w-3 text-navy-600" />
                {artifact}
              </span>
            ))}
          </div>

          {request.adminNote && (
            <p className="rounded-xl bg-gray-50 px-3 py-2 text-xs text-gray-600">
              <span className="font-semibold text-navy-800">Admin Note:</span>{' '}
              {request.adminNote}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-2.5 lg:w-72 shrink-0">
          <input
            type="text"
            placeholder="Admin review note (optional)…"
            aria-label={`Admin review note for request ${request.id}`}
            value={note}
            onChange={(e) => onNoteChange(e.target.value)}
            className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs outline-none focus:border-navy-400 focus:bg-white"
          />
          <div className="flex gap-2">
            <Button
              variant="primary"
              size="sm"
              icon={CheckCircle2}
              className="flex-1"
              disabled={request.status === 'Approved'}
              onClick={() => onDecision('Approved')}
            >
              Approve
            </Button>
            <Button
              variant="danger"
              size="sm"
              icon={XCircle}
              className="flex-1"
              disabled={request.status === 'Rejected'}
              onClick={() => onDecision('Rejected')}
            >
              Reject
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
}

/**
 * Admin queue of company onboarding and offer verification requests with
 * search, type/status filters and inline approve / reject decisions.
 */
export default function VerificationRequests() {
  const { verificationRequests, resolveVerificationRequest } = useAdmin();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState(ALL_TYPES);
  const [notesById, setNotesById] = useState({});
  const [toast, showToast] = useTimedMessage();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return verificationRequests.filter((r) => {
      const matchesStatus = statusFilter === 'All' || r.status === statusFilter;
      const matchesType = typeFilter === ALL_TYPES || r.type === typeFilter;
      const matchesQuery =
        !q ||
        r.id.toLowerCase().includes(q) ||
        r.entityName.toLowerCase().includes(q) ||
        r.submittedBy.toLowerCase().includes(q) ||
        r.detail.toLowerCase().includes(q);
      return matchesStatus && matchesType && matchesQuery;
    });
  }, [verificationRequests, query, statusFilter, typeFilter]);

  const handleDecision = async (req, decision) => {
    const note = notesById[req.id] || '';
    await resolveVerificationRequest(req.id, decision, note);
    showToast(`Verification request ${req.id} (${req.entityName}) marked ${decision}.`);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Verification Requests"
        description="Process pending company onboarding packets and AI-escalated offer letter reviews."
      />

      <SuccessBanner>{toast}</SuccessBanner>

      <Card padding="p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search request ID, company, or offer…"
          />

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              aria-label="Filter by request type"
              className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-navy-800 outline-none focus:border-navy-300"
            >
              {TYPE_FILTERS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>

            <FilterPills
              label="Filter requests by status"
              options={STATUS_FILTERS}
              value={statusFilter}
              onChange={setStatusFilter}
            />
          </div>
        </div>
      </Card>

      <div className="space-y-4">
        {filtered.length === 0 ? (
          <Card className="py-12 text-center">
            <EmptyState icon={ShieldCheck} title="No verification requests match your filters" />
          </Card>
        ) : (
          filtered.map((req) => (
            <VerificationRequestCard
              key={req.id}
              request={req}
              note={notesById[req.id] ?? req.adminNote ?? ''}
              onNoteChange={(value) =>
                setNotesById((prev) => ({ ...prev, [req.id]: value }))
              }
              onDecision={(decision) => handleDecision(req, decision)}
            />
          ))
        )}
      </div>
    </div>
  );
}
