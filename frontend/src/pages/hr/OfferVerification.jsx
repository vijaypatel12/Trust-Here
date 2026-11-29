import { useState, useMemo } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Lock,
  Search,
} from 'lucide-react';
import Card from '../../components/Card';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import CandidateDetailsModal from '../../components/hr/CandidateDetailsModal';
import { useHR } from '../../context/HRContext';
import { formatDate } from '../../utils/helpers';

const verifyBadge = {
  Verified: 'success',
  Pending: 'warning',
  Flagged: 'danger',
};

export default function OfferVerification() {
  const { candidates, requestConsent, updateVerification } = useHR();
  const [query, setQuery] = useState('');
  const [authFilter, setAuthFilter] = useState('All'); // All | Authorized | External
  const [statusFilter, setStatusFilter] = useState('All');
  const [selectedCandidateId, setSelectedCandidateId] = useState(null);
  const [toast, setToast] = useState('');

  const selectedCandidate =
    candidates.find((c) => c.id === selectedCandidateId) || null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return candidates.filter((c) => {
      const matchesAuth =
        authFilter === 'All' ||
        (authFilter === 'Authorized' && c.authorizedToReview) ||
        (authFilter === 'External' && !c.authorizedToReview);
      const matchesStatus =
        statusFilter === 'All' || c.verificationStatus === statusFilter;
      const matchesQuery =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.offerId.toLowerCase().includes(q) ||
        c.companyName.toLowerCase().includes(q) ||
        c.jobRole.toLowerCase().includes(q);
      return matchesAuth && matchesStatus && matchesQuery;
    });
  }, [candidates, query, authFilter, statusFilter]);

  const handleQuickUpdate = async (cand, newStatus) => {
    await updateVerification(
      cand.id,
      newStatus,
      `Status set to ${newStatus} from Offer Verification queue.`,
    );
    setToast(`${cand.offerId} (${cand.name}) marked as ${newStatus}.`);
    setTimeout(() => setToast(''), 3000);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Offer Verification</h1>
        <p className="mt-1 text-sm text-gray-500">
          Review AI authenticity checks and update verification status for authorized company offers.
        </p>
      </div>

      {toast && (
        <div className="flex items-center gap-2 rounded-xl border border-success-200 bg-success-50 px-4 py-3 text-sm font-medium text-success-600">
          <CheckCircle2 className="h-4 w-4" />
          {toast}
        </div>
      )}

      {/* Filters */}
      <Card padding="p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search offer ID, candidate, or role…"
              className="w-full rounded-xl border border-gray-200 bg-gray-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-navy-300 focus:bg-white focus:ring-2 focus:ring-navy-100"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex gap-1 rounded-xl bg-gray-100 p-1">
              {['All', 'Authorized', 'External'].map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setAuthFilter(opt)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    authFilter === opt
                      ? 'bg-white text-navy-900 shadow-sm'
                      : 'text-gray-600 hover:text-navy-900'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>

            <div className="flex gap-1.5">
              {['All', 'Pending', 'Verified', 'Flagged'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                    statusFilter === st
                      ? 'bg-navy-700 text-white'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
        </div>
      </Card>

      {/* Verification Cards */}
      <div className="space-y-4">
        {filtered.map((cand) => (
          <Card key={cand.id} hover>
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-navy-600">
                    {cand.offerId}
                  </span>
                  <h3 className="text-base font-bold text-navy-900">
                    {cand.name}
                  </h3>
                  <Badge color={verifyBadge[cand.verificationStatus]} dot size="sm">
                    {cand.verificationStatus}
                  </Badge>
                  <Badge color={cand.authorizedToReview ? 'accent' : 'gray'} size="sm">
                    {cand.authorizedToReview ? 'Authorized' : 'Read-Only'}
                  </Badge>
                </div>

                <p className="text-sm text-gray-700">
                  {cand.companyName} · <span className="text-gray-500">{cand.jobRole}</span>
                </p>

                <div className="flex flex-wrap items-center gap-4 text-xs text-gray-500">
                  <span className="inline-flex items-center gap-1 font-medium text-navy-700">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    AI Trust Score: {cand.trustScore}%
                  </span>
                  <span>Uploaded {formatDate(cand.uploadDate)}</span>
                  <span className="inline-flex items-center gap-1">
                    <Lock className="h-3.5 w-3.5 text-gray-400" />
                    Salary Consent: {cand.consentStatus}
                  </span>
                </div>

                <p className="text-xs text-gray-500">{cand.reviewNotes}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedCandidateId(cand.id)}
                >
                  Inspect
                </Button>

                {cand.authorizedToReview ? (
                  <>
                    <Button
                      variant="primary"
                      size="sm"
                      icon={CheckCircle2}
                      disabled={cand.verificationStatus === 'Verified'}
                      onClick={() => handleQuickUpdate(cand, 'Verified')}
                    >
                      Verify
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      icon={XCircle}
                      disabled={cand.verificationStatus === 'Flagged'}
                      onClick={() => handleQuickUpdate(cand, 'Flagged')}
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
