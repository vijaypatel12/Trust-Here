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
import { useCandidate } from '../../context/CandidateContext';
import { formatDate } from '../../utils/helpers';

const statusBadge = {
  Pending: 'warning',
  Approved: 'success',
  Rejected: 'danger',
  Revoked: 'gray',
};

export default function CompensationConsent() {
  const { consents, respondConsent, revokeConsent } = useCandidate();

  const pendingRequests = consents.filter((c) => c.status === 'Pending');
  const historyItems = consents.filter((c) => c.status !== 'Pending');
  const activeGrants = consents.filter((c) => c.status === 'Approved').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Compensation Consent</h1>
          <p className="mt-1 text-sm text-gray-500">
            Control which HR professionals or organizations can view your verified CTC details.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge color="navy" size="md">
            {activeGrants} Active Grant{activeGrants === 1 ? '' : 's'}
          </Badge>
          <Badge color={pendingRequests.length > 0 ? 'warning' : 'success'} size="md">
            {pendingRequests.length} Pending Request{pendingRequests.length === 1 ? '' : 's'}
          </Badge>
        </div>
      </div>

      {/* Privacy Guarantee Banner */}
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

      {/* Pending HR Permission Requests */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-navy-900">
            HR Permission Requests
          </h2>
          <span className="text-xs text-gray-400">
            Requires your explicit approval
          </span>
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
              <Card key={req.id} hover className="flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-100 text-navy-700">
                        <Building2 className="h-5 w-5" />
                      </div>
                      <div>
                        <h3 className="text-base font-semibold text-navy-900">
                          {req.companyName}
                        </h3>
                        <p className="text-xs text-gray-500">
                          Requested by <span className="font-medium text-gray-700">{req.hrName}</span>
                        </p>
                      </div>
                    </div>
                    <Badge color="warning" dot size="sm">Pending</Badge>
                  </div>

                  <div className="mt-4 space-y-2 rounded-xl bg-gray-50 p-3.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500">HR Email</span>
                      <span className="inline-flex items-center gap-1 font-medium text-navy-900">
                        <Mail className="h-3.5 w-3.5 text-gray-400" />
                        {req.hrEmail}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500">Offer Reference</span>
                      <span className="font-mono font-medium text-navy-900">
                        {req.offerId} ({req.jobRole})
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500">Requested Data</span>
                      <span className="font-semibold text-navy-700">{req.requestedScope}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500">Requested On</span>
                      <span className="inline-flex items-center gap-1 text-gray-700">
                        <Clock className="h-3.5 w-3.5 text-gray-400" />
                        {formatDate(req.requestedAt)}
                      </span>
                    </div>
                  </div>

                  <p className="mt-3 text-xs text-gray-600">
                    <span className="font-semibold text-gray-700">Reason: </span>
                    {req.reason}
                  </p>
                </div>

                <div className="mt-5 flex items-center gap-3 border-t border-gray-100 pt-4">
                  <Button
                    variant="primary"
                    size="sm"
                    icon={CheckCircle2}
                    className="flex-1"
                    onClick={() => respondConsent(req.id, 'Approved')}
                  >
                    Accept
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    icon={XCircle}
                    className="flex-1 text-danger-600 border-danger-200 hover:bg-danger-50"
                    onClick={() => respondConsent(req.id, 'Rejected')}
                  >
                    Reject
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Consent History & Active Grants */}
      <Card padding="p-0">
        <div className="p-6 pb-4">
          <Card.Title>Consent History &amp; Active Access</Card.Title>
          <Card.Description>
            Audit log of all compensation sharing decisions. You can revoke any approved access immediately.
          </Card.Description>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-y border-gray-200 bg-gray-50 text-xs font-semibold uppercase tracking-wider text-gray-500">
              <tr>
                <th className="px-6 py-3">HR / Organization</th>
                <th className="px-6 py-3">Offer &amp; Scope</th>
                <th className="px-6 py-3">Decision Date</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3 text-right">Access Control</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {historyItems.map((item) => (
                <tr key={item.id} className="transition-colors hover:bg-gray-50/80">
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
                    <Badge color={statusBadge[item.status]} dot size="sm">
                      {item.status}
                    </Badge>
                  </td>
                  <td className="px-6 py-4 text-right">
                    {item.status === 'Approved' ? (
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
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
