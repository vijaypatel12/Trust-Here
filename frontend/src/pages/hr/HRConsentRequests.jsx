import { useState, useMemo } from 'react';
import { LockKeyhole, Send, CheckCircle2, Eye } from 'lucide-react';
import Card from '../../components/Card';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import CandidateDetailsModal from '../../components/hr/CandidateDetailsModal';
import { useHR } from '../../context/HRContext';
import { formatDate } from '../../utils/helpers';

const consentBadge = {
  Approved: 'success',
  Pending: 'warning',
  Rejected: 'danger',
  Revoked: 'gray',
  'Not Requested': 'gray',
};

export default function HRConsentRequests() {
  const { candidates, requestConsent, updateVerification } = useHR();
  const [filter, setFilter] = useState('All');
  const [selectedCandidateId, setSelectedCandidateId] = useState(null);

  const selectedCandidate =
    candidates.find((c) => c.id === selectedCandidateId) || null;

  const filtered = useMemo(() => {
    if (filter === 'All') return candidates;
    return candidates.filter((c) => c.consentStatus === filter);
  }, [candidates, filter]);

  const approvedCount = candidates.filter((c) => c.consentStatus === 'Approved').length;
  const pendingCount = candidates.filter((c) => c.consentStatus === 'Pending').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Consent Requests</h1>
          <p className="mt-1 text-sm text-gray-500">
            Request candidate permission to inspect compensation details and monitor active approvals.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge color="success" size="md">{approvedCount} Approved</Badge>
          <Badge color="warning" size="md">{pendingCount} Pending</Badge>
        </div>
      </div>

      {/* Privacy Rule Reminder */}
      <div className="flex items-start gap-3 rounded-2xl border border-navy-200 gradient-card p-4 shadow-card">
        <LockKeyhole className="mt-0.5 h-5 w-5 shrink-0 text-navy-700" />
        <p className="text-xs leading-relaxed text-gray-700">
          <strong>Strict Consent Policy:</strong> OfferTrust never exposes private candidate salary figures unless the candidate&apos;s consent status is <strong>Approved</strong>. Candidates may revoke access at any time.
        </p>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap gap-1.5">
        {['All', 'Approved', 'Pending', 'Not Requested', 'Rejected'].map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
              filter === tab
                ? 'bg-navy-700 text-white'
                : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-100'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Table */}
      <Card padding="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-200 bg-gray-50 text-xs font-semibold uppercase tracking-wider text-gray-500">
              <tr>
                <th className="px-6 py-3.5">Candidate</th>
                <th className="px-6 py-3.5">Offer &amp; Role</th>
                <th className="px-6 py-3.5">Permission Status</th>
                <th className="px-6 py-3.5">Compensation Access</th>
                <th className="px-6 py-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.map((cand) => {
                const isApproved =
                  cand.consentStatus === 'Approved' && !!cand.compensation;
                const canRequest =
                  cand.consentStatus === 'Not Requested' ||
                  cand.consentStatus === 'Rejected' ||
                  cand.consentStatus === 'Revoked';

                return (
                  <tr key={cand.id} className="transition-colors hover:bg-gray-50/80">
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
                      <Badge color={consentBadge[cand.consentStatus]} dot size="sm">
                        {cand.consentStatus}
                      </Badge>
                      {cand.consentRequestedAt && (
                        <p className="mt-1 text-[11px] text-gray-400">
                          Requested {formatDate(cand.consentRequestedAt)}
                        </p>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      {isApproved ? (
                        <div>
                          <p className="inline-flex items-center gap-1 text-sm font-bold text-navy-900">
                            <CheckCircle2 className="h-4 w-4 text-success-600" />
                            {cand.compensation.totalCtc}
                          </p>
                          <p className="text-[11px] text-gray-500">
                            Fixed: {cand.compensation.fixedPay}
                          </p>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-400">
                          <LockKeyhole className="h-3.5 w-3.5" />
                          Restricted (No Consent)
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right">
                      {canRequest ? (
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
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <CandidateDetailsModal
        candidate={selectedCandidate}
        onClose={() => setSelectedCandidateId(null)}
        onRequestConsent={requestConsent}
        onUpdateVerification={updateVerification}
      />
    </div>
  );
}
