import { useState } from 'react';
import {
  X,
  User,
  Mail,
  GraduationCap,
  Building2,
  Briefcase,
  ShieldCheck,
  LockKeyhole,
  CheckCircle2,
  XCircle,
  Send,
  Loader2,
} from 'lucide-react';
import Badge from '../Badge';
import Button from '../Button';
import DuplicateDetectionPanel from '../verification/DuplicateDetectionPanel';
import { formatDate } from '../../utils/helpers';

const verifyBadge = {
  Verified: 'success',
  Pending: 'warning',
  Flagged: 'danger',
};

const consentBadge = {
  Approved: 'success',
  Pending: 'warning',
  Rejected: 'danger',
  Revoked: 'gray',
  'Not Requested': 'gray',
};

export default function CandidateDetailsModal({
  candidate,
  onClose,
  onRequestConsent,
  onUpdateVerification,
}) {
  const [scope, setScope] = useState('Verified CTC & Bonus Breakdown');
  const [reason, setReason] = useState('Pre-joining compensation parity verification');
  const [requesting, setRequesting] = useState(false);

  const [reviewNote, setReviewNote] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [feedback, setFeedback] = useState('');

  if (!candidate) return null;

  const isCompensationAccessible =
    candidate.consentStatus === 'Approved' && !!candidate.compensation;

  const canRequestPermission =
    candidate.consentStatus === 'Not Requested' ||
    candidate.consentStatus === 'Rejected' ||
    candidate.consentStatus === 'Revoked';

  const handleRequestPermission = async () => {
    setRequesting(true);
    setFeedback('');
    try {
      await onRequestConsent(candidate.id, scope, reason);
      setFeedback('Compensation permission request sent to the candidate.');
    } finally {
      setRequesting(false);
    }
  };

  const handleStatusChange = async (newStatus) => {
    setUpdatingStatus(true);
    setFeedback('');
    try {
      await onUpdateVerification(candidate.id, newStatus, reviewNote);
      setFeedback(`Offer verification status updated to ${newStatus}.`);
      setReviewNote('');
    } finally {
      setUpdatingStatus(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-elevated"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-gray-100 px-6 py-5">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-navy-100 text-navy-700">
              <User className="h-6 w-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-xl font-bold text-navy-900">{candidate.name}</h3>
                <Badge color={verifyBadge[candidate.verificationStatus] || 'gray'} dot size="sm">
                  {candidate.verificationStatus}
                </Badge>
              </div>
              <p className="mt-0.5 text-xs text-gray-500">
                {candidate.id} · Offer <span className="font-mono">{candidate.offerId}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="max-h-[75vh] space-y-6 overflow-y-auto p-6">
          {feedback && (
            <div className="flex items-center gap-2 rounded-xl border border-success-200 bg-success-50 px-4 py-2.5 text-xs font-medium text-success-600">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {feedback}
            </div>
          )}

          {/* Candidate Profile & Offer Summary */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-4 space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">
                Candidate Profile
              </p>
              <div className="flex items-center gap-2 text-sm text-navy-900">
                <Mail className="h-4 w-4 text-gray-400" />
                <span className="truncate">{candidate.email}</span>
              </div>
              <div className="flex items-center gap-2 text-sm text-navy-900">
                <GraduationCap className="h-4 w-4 text-gray-400" />
                <span>
                  {candidate.college} (Class of {candidate.graduationYear})
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-4 space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">
                Offer Summary
              </p>
              <div className="flex items-center gap-2 text-sm font-medium text-navy-900">
                <Building2 className="h-4 w-4 text-gray-400" />
                <span>{candidate.companyName}</span>
              </div>
              <div className="flex items-center gap-2 text-sm text-gray-700">
                <Briefcase className="h-4 w-4 text-gray-400" />
                <span>{candidate.jobRole}</span>
              </div>
              <div className="flex items-center justify-between pt-1 text-xs text-gray-500">
                <span className="inline-flex items-center gap-1 font-semibold text-navy-700">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  AI Trust Score: {candidate.trustScore}%
                </span>
                <span>Uploaded {formatDate(candidate.uploadDate)}</span>
              </div>
            </div>
          </div>

          {/* Compensation Access (Consent-Gated) */}
          <div className="rounded-2xl border border-navy-200 bg-navy-50/40 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <LockKeyhole className="h-4 w-4 text-navy-700" />
                <h4 className="text-sm font-bold text-navy-900">
                  Compensation Access
                </h4>
              </div>
              <Badge color={consentBadge[candidate.consentStatus] || 'gray'} dot size="sm">
                Permission: {candidate.consentStatus}
              </Badge>
            </div>

            {isCompensationAccessible ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-success-200 bg-white p-3.5">
                  <p className="text-[11px] font-medium text-gray-500">Total CTC</p>
                  <p className="mt-1 text-lg font-bold text-navy-900">
                    {candidate.compensation.totalCtc}
                  </p>
                </div>
                <div className="rounded-xl border border-gray-200 bg-white p-3.5">
                  <p className="text-[11px] font-medium text-gray-500">Fixed Pay</p>
                  <p className="mt-1 text-base font-semibold text-navy-900">
                    {candidate.compensation.fixedPay}
                  </p>
                </div>
                <div className="rounded-xl border border-gray-200 bg-white p-3.5">
                  <p className="text-[11px] font-medium text-gray-500">Variable Bonus</p>
                  <p className="mt-1 text-base font-semibold text-navy-900">
                    {candidate.compensation.variableBonus}
                  </p>
                </div>
              </div>
            ) : (
              <div className="mt-3 space-y-3">
                <p className="text-xs leading-relaxed text-gray-600">
                  Salary and CTC details are <strong>encrypted and hidden</strong> until the candidate explicitly approves your permission request.
                </p>

                {candidate.consentStatus === 'Pending' && (
                  <div className="rounded-xl border border-warning-200 bg-warning-50/70 px-3.5 py-2.5 text-xs text-warning-600">
                    Permission request sent on {formatDate(candidate.consentRequestedAt)} ({candidate.consentScope}). Waiting for candidate response.
                  </div>
                )}

                {canRequestPermission && (
                  <div className="space-y-2.5 rounded-xl border border-gray-200 bg-white p-3.5">
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-gray-600">
                          Requested Scope
                        </label>
                        <select
                          value={scope}
                          onChange={(e) => setScope(e.target.value)}
                          className="w-full rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-xs outline-none focus:border-navy-400"
                        >
                          <option value="Verified CTC & Bonus Breakdown">Verified CTC &amp; Bonus Breakdown</option>
                          <option value="Base Salary Verification">Base Salary Verification</option>
                          <option value="Fixed CTC Confirmation">Fixed CTC Confirmation</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-gray-600">
                          Reason for Access
                        </label>
                        <input
                          type="text"
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                          className="w-full rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-xs outline-none focus:border-navy-400"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={requesting}
                        icon={requesting ? Loader2 : Send}
                        onClick={handleRequestPermission}
                      >
                        {requesting ? 'Sending…' : 'Request Permission'}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Duplicate Detection Result (Without exposing private CTC) */}
          <DuplicateDetectionPanel
            duplicateDetection={
              candidate.duplicateDetection || {
                documentHash: `SHA-256 pending Flask lookup (${candidate.offerId})`,
                matchStatus:
                  candidate.verificationStatus === 'Flagged'
                    ? 'Suspected Template Clone'
                    : candidate.verificationStatus === 'Pending'
                      ? 'Pending Backend Scan'
                      : 'No Match Found',
                matchingDocumentRef: null,
                suspiciousIndicators:
                  candidate.verificationStatus === 'Flagged'
                    ? [candidate.reviewNotes]
                    : [],
              }
            }
          />

          {/* Verification Checks & HR Review Controls */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold text-navy-900">
                Verification Checks &amp; Review
              </h4>
              <Badge color={candidate.authorizedToReview ? 'accent' : 'gray'} size="sm">
                {candidate.authorizedToReview ? 'Authorized to Review' : 'External Offer (Read-Only)'}
              </Badge>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              {candidate.aiChecks?.map((check) => (
                <div
                  key={check.label}
                  className="flex items-center justify-between rounded-xl border border-gray-100 bg-gray-50 px-3 py-2 text-xs"
                >
                  <span className="text-gray-700">{check.label}</span>
                  {check.passed ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-success-600" />
                  ) : (
                    <XCircle className="h-4 w-4 shrink-0 text-danger-500" />
                  )}
                </div>
              ))}
            </div>

            {candidate.authorizedToReview && onUpdateVerification && (
              <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-4 space-y-3">
                <input
                  type="text"
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder="Add verification note (optional)…"
                  className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs outline-none focus:border-navy-400"
                />
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={updatingStatus || candidate.verificationStatus === 'Pending'}
                    onClick={() => handleStatusChange('Pending')}
                  >
                    Mark Pending
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    disabled={updatingStatus || candidate.verificationStatus === 'Flagged'}
                    icon={XCircle}
                    onClick={() => handleStatusChange('Flagged')}
                  >
                    Flag Fraudulent
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={updatingStatus || candidate.verificationStatus === 'Verified'}
                    icon={CheckCircle2}
                    onClick={() => handleStatusChange('Verified')}
                  >
                    Verify Offer
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end border-t border-gray-100 bg-gray-50 px-6 py-4">
          <Button variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}
