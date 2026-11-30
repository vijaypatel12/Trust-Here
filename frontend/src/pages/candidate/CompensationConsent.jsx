import {
  LockKeyhole,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Ban,
  Building2,
  Clock,
  Mail,
} from 'lucide-react';
import Card from '../../components/Card';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import DataTable from '../../components/common/DataTable';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import { useCandidate } from '../../context/CandidateContext';
import { formatDate } from '../../utils/helpers';

const CONSENT_STATUS = Object.freeze({
  PENDING: 'Pending',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
});

const HISTORY_COLUMNS = [
  { label: 'HR / Organization' },
  { label: 'Offer & Scope' },
  { label: 'Decision Date' },
  { label: 'Status' },
  { label: 'Access Control', align: 'right' },
];

/**
 * Returns `"s"` when a count needs a plural noun.
 *
 * @param {number} count - Number of items.
 * @returns {string} Plural suffix, or an empty string for exactly one.
 */
function pluralSuffix(count) {
  return count === 1 ? '' : 's';
}

/**
 * Label/value line inside a consent request summary.
 *
 * @param {object} props
 * @param {string} props.label - Field name.
 * @param {import('react').ReactNode} props.children - Styled value element.
 */
function RequestDetail({ label, children }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-gray-500">{label}</span>
      {children}
    </div>
  );
}

/**
 * Pending HR request for compensation access, with accept / reject actions.
 *
 * @param {object} props
 * @param {object} props.request - Consent request record.
 * @param {(decision: 'Approved'|'Rejected') => void} props.onRespond - Called with the candidate's decision.
 */
function ConsentRequestCard({ request, onRespond }) {
  return (
    <Card hover className="flex flex-col justify-between">
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-100 text-navy-700">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-navy-900">{request.companyName}</h3>
              <p className="text-xs text-gray-500">
                Requested by <span className="font-medium text-gray-700">{request.hrName}</span>
              </p>
            </div>
          </div>
          <StatusBadge status={CONSENT_STATUS.PENDING} />
        </div>

        <div className="mt-4 space-y-2 rounded-xl bg-gray-50 p-3.5 text-xs">
          <RequestDetail label="HR Email">
            <span className="inline-flex items-center gap-1 font-medium text-navy-900">
              <Mail className="h-3.5 w-3.5 text-gray-400" />
              {request.hrEmail}
            </span>
          </RequestDetail>
          <RequestDetail label="Offer Reference">
            <span className="font-mono font-medium text-navy-900">
              {request.offerId} ({request.jobRole})
            </span>
          </RequestDetail>
          <RequestDetail label="Requested Data">
            <span className="font-semibold text-navy-700">{request.requestedScope}</span>
          </RequestDetail>
          <RequestDetail label="Requested On">
            <span className="inline-flex items-center gap-1 text-gray-700">
              <Clock className="h-3.5 w-3.5 text-gray-400" />
              {formatDate(request.requestedAt)}
            </span>
          </RequestDetail>
        </div>

        <p className="mt-3 text-xs text-gray-600">
          <span className="font-semibold text-gray-700">Reason: </span>
          {request.reason}
        </p>
      </div>

      <div className="mt-5 flex items-center gap-3 border-t border-gray-100 pt-4">
        <Button
          variant="primary"
          size="sm"
          icon={CheckCircle2}
          className="flex-1"
          onClick={() => onRespond(CONSENT_STATUS.APPROVED)}
        >
          Accept
        </Button>
        <Button
          variant="outline"
          size="sm"
          icon={XCircle}
          className="flex-1 text-danger-600 border-danger-200 hover:bg-danger-50"
          onClick={() => onRespond(CONSENT_STATUS.REJECTED)}
        >
          Reject
        </Button>
      </div>
    </Card>
  );
}

/**
 * Candidate control centre for compensation privacy: respond to pending HR
 * access requests and revoke previously approved access.
 */
export default function CompensationConsent() {
  const { consents, respondConsent, revokeConsent } = useCandidate();

  const pendingRequests = consents.filter((c) => c.status === CONSENT_STATUS.PENDING);
  const historyItems = consents.filter((c) => c.status !== CONSENT_STATUS.PENDING);
  const activeGrants = consents.filter((c) => c.status === CONSENT_STATUS.APPROVED).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Compensation Consent"
        description="Control which HR professionals or organizations can view your verified CTC details."
        actions={
          <div className="flex items-center gap-2">
            <Badge color="navy" size="md">
              {activeGrants} Active Grant{pluralSuffix(activeGrants)}
            </Badge>
            <Badge color={pendingRequests.length > 0 ? 'warning' : 'success'} size="md">
              {pendingRequests.length} Pending Request{pluralSuffix(pendingRequests.length)}
            </Badge>
          </div>
        }
      />

      {/* Privacy guarantee banner */}
      <div className="flex items-start gap-3.5 rounded-2xl border border-navy-200 gradient-card p-5 shadow-card">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-700 text-white">
          <LockKeyhole className="h-5 w-5" />
        </div>
        <div>
          <h3 className="text-sm font-bold text-navy-900">
            Zero-Default Compensation Privacy
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-gray-600">
            Your salary and CTC figures are encrypted and strictly private by default. HR teams can never view your compensation unless you explicitly click <strong>Accept</strong> below, and you can <strong>Revoke Access</strong> at any time with immediate effect.
          </p>
        </div>
      </div>

      {/* Pending HR permission requests */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-navy-900">HR Permission Requests</h2>
          <span className="text-xs text-gray-400">Requires your explicit approval</span>
        </div>

        {pendingRequests.length === 0 ? (
          <Card className="text-center py-10">
            <ShieldCheck className="mx-auto h-9 w-9 text-success-500" />
            <p className="mt-3 text-sm font-semibold text-navy-900">
              All Caught Up — No Pending Requests
            </p>
            <p className="mt-1 text-xs text-gray-500">
              Your compensation information remains completely private.
            </p>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {pendingRequests.map((req) => (
              <ConsentRequestCard
                key={req.id}
                request={req}
                onRespond={(decision) => respondConsent(req.id, decision)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Consent history & active grants */}
      <Card padding="p-0">
        <div className="p-6 pb-4">
          <Card.Title>Consent History &amp; Active Access</Card.Title>
          <Card.Description>
            Audit log of all compensation sharing decisions. You can revoke any approved access immediately.
          </Card.Description>
        </div>

        <DataTable columns={HISTORY_COLUMNS} embedded headBorderClassName="border-y border-gray-200">
          {historyItems.map((item) => (
            <DataTable.Row key={item.id}>
              <td className="px-6 py-4">
                <p className="font-semibold text-navy-900">{item.companyName}</p>
                <p className="text-xs text-gray-500">
                  {item.hrName} · {item.hrEmail}
                </p>
              </td>
              <td className="px-6 py-4">
                <p className="text-sm font-medium text-gray-800">{item.requestedScope}</p>
                <p className="text-xs font-mono text-gray-400">
                  {item.offerId} · {item.jobRole}
                </p>
              </td>
              <td className="px-6 py-4 text-gray-500">
                {item.respondedAt ? formatDate(item.respondedAt) : '—'}
              </td>
              <td className="px-6 py-4">
                <StatusBadge status={item.status} />
              </td>
              <td className="px-6 py-4 text-right">
                {item.status === CONSENT_STATUS.APPROVED ? (
                  <Button
                    variant="danger"
                    size="sm"
                    icon={Ban}
                    onClick={() => revokeConsent(item.id)}
                  >
                    Revoke Access
                  </Button>
                ) : (
                  <span className="text-xs text-gray-400">No active access</span>
                )}
              </td>
            </DataTable.Row>
          ))}
        </DataTable>
      </Card>
    </div>
  );
}
