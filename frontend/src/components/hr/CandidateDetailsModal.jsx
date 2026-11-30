import { useState } from 'react';
import {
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
import Modal from '../common/Modal';
import StatusBadge from '../common/StatusBadge';
import DuplicateDetectionPanel from '../verification/DuplicateDetectionPanel';
import { MATCH_STATUS, inferMatchStatus } from '../verification/duplicateDetection';
import { formatDate } from '../../utils/helpers';
import { CONSENT_STATUS, canRequestConsent, hasCompensationAccess } from './consent';

const VERIFICATION_STATUS = Object.freeze({
  VERIFIED: 'Verified',
  PENDING: 'Pending',
  FLAGGED: 'Flagged',
});

/** Data scopes HR can request access to; the first is the default. */
const CONSENT_SCOPES = [
  'Verified CTC & Bonus Breakdown',
  'Base Salary Verification',
  'Fixed CTC Confirmation',
];

const DEFAULT_CONSENT_REASON = 'Pre-joining compensation parity verification';

/** A flagged offer with no backend scan result is presumed to be a template clone. */
const FLAGGED_OFFER_FAILURE = Object.freeze({
  status: VERIFICATION_STATUS.FLAGGED,
  matchStatus: MATCH_STATUS.TEMPLATE_CLONE,
});

const SECTION_LABEL_CLASS = 'text-xs font-semibold uppercase tracking-wide text-gray-400';
const CONSENT_FIELD_LABEL_CLASS = 'mb-1 block text-[11px] font-medium text-gray-600';
const CONSENT_FIELD_CLASS =
  'w-full rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-xs outline-none focus:border-navy-400';

/**
 * Builds a placeholder duplicate-detection result for offers the backend has
 * not scanned yet. Never includes compensation data.
 *
 * @param {object} candidate - Candidate record.
 * @returns {object} Duplicate-detection result for `DuplicateDetectionPanel`.
 */
function buildFallbackDuplicateDetection(candidate) {
  const isFlagged = candidate.verificationStatus === VERIFICATION_STATUS.FLAGGED;
  return {
    documentHash: `SHA-256 pending Flask lookup (${candidate.offerId})`,
    matchStatus: inferMatchStatus(candidate.verificationStatus, FLAGGED_OFFER_FAILURE),
    matchingDocumentRef: null,
    suspiciousIndicators: isFlagged ? [candidate.reviewNotes] : [],
  };
}

/**
 * Single compensation figure tile, shown only once consent is approved.
 *
 * @param {object} props
 * @param {string} props.label - Figure name.
 * @param {import('react').ReactNode} props.value - Figure value.
 * @param {boolean} [props.highlight=false] - Emphasise the tile (used for total CTC).
 */
function CompensationFigure({ label, value, highlight = false }) {
  return (
    <div
      className={`rounded-xl border bg-white p-3.5 ${
        highlight ? 'border-success-200' : 'border-gray-200'
      }`}
    >
      <p className="text-[11px] font-medium text-gray-500">{label}</p>
      <p
        className={`mt-1 text-navy-900 ${
          highlight ? 'text-lg font-bold' : 'text-base font-semibold'
        }`}
      >
        {value}
      </p>
    </div>
  );
}

/**
 * Consent-gated compensation section: figures when access is approved,
 * otherwise the pending notice and/or the permission request form.
 *
 * @param {object} props
 * @param {object} props.candidate - Candidate record.
 * @param {boolean} props.requesting - Whether a permission request is being sent.
 * @param {(scope: string, reason: string) => void} props.onRequestPermission - Sends a permission request.
 */
function CompensationAccessSection({ candidate, requesting, onRequestPermission }) {
  const [scope, setScope] = useState(CONSENT_SCOPES[0]);
  const [reason, setReason] = useState(DEFAULT_CONSENT_REASON);

  return (
    <div className="rounded-2xl border border-navy-200 bg-navy-50/40 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <LockKeyhole className="h-4 w-4 text-navy-700" />
          <h4 className="text-sm font-bold text-navy-900">Compensation Access</h4>
        </div>
        <StatusBadge status={candidate.consentStatus}>
          Permission: {candidate.consentStatus}
        </StatusBadge>
      </div>

      {hasCompensationAccess(candidate) ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <CompensationFigure label="Total CTC" value={candidate.compensation.totalCtc} highlight />
          <CompensationFigure label="Fixed Pay" value={candidate.compensation.fixedPay} />
          <CompensationFigure
            label="Variable Bonus"
            value={candidate.compensation.variableBonus}
          />
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          <p className="text-xs leading-relaxed text-gray-600">
            Salary and CTC details are <strong>encrypted and hidden</strong> until the candidate explicitly approves your permission request.
          </p>

          {candidate.consentStatus === CONSENT_STATUS.PENDING && (
            <div className="rounded-xl border border-warning-200 bg-warning-50/70 px-3.5 py-2.5 text-xs text-warning-600">
              Permission request sent on {formatDate(candidate.consentRequestedAt)} ({candidate.consentScope}). Waiting for candidate response.
            </div>
          )}

          {canRequestConsent(candidate) && (
            <div className="space-y-2.5 rounded-xl border border-gray-200 bg-white p-3.5">
              <div className="grid gap-2.5 sm:grid-cols-2">
                <div>
                  <label htmlFor="consent-scope" className={CONSENT_FIELD_LABEL_CLASS}>
                    Requested Scope
                  </label>
                  <select
                    id="consent-scope"
                    value={scope}
                    onChange={(e) => setScope(e.target.value)}
                    className={CONSENT_FIELD_CLASS}
                  >
                    {CONSENT_SCOPES.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="consent-reason" className={CONSENT_FIELD_LABEL_CLASS}>
                    Reason for Access
                  </label>
                  <input
                    id="consent-reason"
                    type="text"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className={CONSENT_FIELD_CLASS}
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <Button
                  variant="primary"
                  size="sm"
                  disabled={requesting}
                  icon={requesting ? Loader2 : Send}
                  onClick={() => onRequestPermission(scope, reason)}
                >
                  {requesting ? 'Sending…' : 'Request Permission'}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Dialog body. Kept separate from the public wrapper so all form state is
 * created fresh for each candidate the dialog is opened for.
 *
 * @param {object} props - Same as {@link CandidateDetailsModal}, with a non-null candidate.
 */
function CandidateDetailsDialog({ candidate, onClose, onRequestConsent, onUpdateVerification }) {
  const [requesting, setRequesting] = useState(false);
  const [reviewNote, setReviewNote] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [feedback, setFeedback] = useState('');

  const handleRequestPermission = async (scope, reason) => {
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

  const isStatusLocked = (status) => updatingStatus || candidate.verificationStatus === status;

  return (
    <Modal
      onClose={onClose}
      label={`Candidate details: ${candidate.name}`}
      className="max-w-2xl overflow-hidden"
    >
      <div className="flex items-start justify-between border-b border-gray-100 px-6 py-5">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-navy-100 text-navy-700">
            <User className="h-6 w-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xl font-bold text-navy-900">{candidate.name}</h3>
              <StatusBadge status={candidate.verificationStatus} />
            </div>
            <p className="mt-0.5 text-xs text-gray-500">
              {candidate.id} · Offer <span className="font-mono">{candidate.offerId}</span>
            </p>
          </div>
        </div>

        <Modal.CloseButton
          onClick={onClose}
          label="Close modal"
          className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
        />
      </div>

      <div className="max-h-[75vh] space-y-6 overflow-y-auto p-6">
        {feedback && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-success-200 bg-success-50 px-4 py-2.5 text-xs font-medium text-success-600"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {feedback}
          </div>
        )}

        {/* Candidate profile & offer summary */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-4 space-y-2.5">
            <p className={SECTION_LABEL_CLASS}>Candidate Profile</p>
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
            <p className={SECTION_LABEL_CLASS}>Offer Summary</p>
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

        <CompensationAccessSection
          candidate={candidate}
          requesting={requesting}
          onRequestPermission={handleRequestPermission}
        />

        {/* Duplicate detection result (never exposes private CTC) */}
        <DuplicateDetectionPanel
          duplicateDetection={
            candidate.duplicateDetection || buildFallbackDuplicateDetection(candidate)
          }
        />

        {/* Verification checks & HR review controls */}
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
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-success-600" role="img" aria-label="Passed" />
                ) : (
                  <XCircle className="h-4 w-4 shrink-0 text-danger-500" role="img" aria-label="Failed" />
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
                aria-label="Verification note"
                className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs outline-none focus:border-navy-400"
              />
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={isStatusLocked(VERIFICATION_STATUS.PENDING)}
                  onClick={() => handleStatusChange(VERIFICATION_STATUS.PENDING)}
                >
                  Mark Pending
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  disabled={isStatusLocked(VERIFICATION_STATUS.FLAGGED)}
                  icon={XCircle}
                  onClick={() => handleStatusChange(VERIFICATION_STATUS.FLAGGED)}
                >
                  Flag Fraudulent
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={isStatusLocked(VERIFICATION_STATUS.VERIFIED)}
                  icon={CheckCircle2}
                  onClick={() => handleStatusChange(VERIFICATION_STATUS.VERIFIED)}
                >
                  Verify Offer
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="flex justify-end border-t border-gray-100 bg-gray-50 px-6 py-4">
        <Button variant="outline" size="sm" onClick={onClose}>
          Close
        </Button>
      </div>
    </Modal>
  );
}

/**
 * HR dialog for a candidate's offer: profile and offer summary,
 * consent-gated compensation access, duplicate detection and (when the HR
 * user is authorized) verification review controls. Renders nothing while no
 * candidate is selected.
 *
 * @param {object} props
 * @param {object|null} props.candidate - Candidate to show, or null to keep the dialog closed.
 * @param {() => void} props.onClose - Called when the dialog is dismissed.
 * @param {(candidateId: string, scope: string, reason: string) => Promise<unknown>} props.onRequestConsent
 *   - Sends a compensation permission request to the candidate.
 * @param {(candidateId: string, status: string, note: string) => Promise<unknown>} [props.onUpdateVerification]
 *   - Updates the offer's verification status; review controls are hidden when omitted.
 */
export default function CandidateDetailsModal({ candidate, ...dialogProps }) {
  if (!candidate) return null;

  return <CandidateDetailsDialog key={candidate.id} candidate={candidate} {...dialogProps} />;
}
