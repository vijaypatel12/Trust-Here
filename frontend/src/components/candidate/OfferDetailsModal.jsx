import { Lock, Building2 } from 'lucide-react';
import Badge from '../Badge';
import Button from '../Button';
import Modal from '../common/Modal';
import StatusBadge from '../common/StatusBadge';
import OfferVerificationCard from '../verification/OfferVerificationCard';
import DuplicateDetectionPanel from '../verification/DuplicateDetectionPanel';
import { MATCH_STATUS, inferMatchStatus } from '../verification/duplicateDetection';

/** A rejected offer with no backend scan result is presumed to be an exact duplicate. */
const REJECTED_OFFER_FAILURE = Object.freeze({
  status: 'Rejected',
  matchStatus: MATCH_STATUS.EXACT_DUPLICATE,
});

/**
 * Builds a placeholder duplicate-detection result for offers the backend has
 * not scanned yet.
 *
 * @param {object} offer - Candidate offer record.
 * @returns {object} Duplicate-detection result for `DuplicateDetectionPanel`.
 */
function buildFallbackDuplicateDetection(offer) {
  return {
    documentHash: offer.sha256 || 'Pending SHA-256 digest',
    matchStatus: inferMatchStatus(offer.status, REJECTED_OFFER_FAILURE),
    matchingDocumentRef: null,
    suspiciousIndicators: [],
  };
}

/**
 * Candidate-facing dialog with the full verification report for one offer:
 * extracted details, duplicate detection and who can currently see the CTC.
 * Renders nothing while no offer is selected.
 *
 * @param {object} props
 * @param {object|null} props.offer - Offer to show, or null to keep the dialog closed.
 * @param {Array<object>} [props.consents=[]] - The candidate's compensation consent records.
 * @param {() => void} props.onClose - Called when the dialog is dismissed.
 */
export default function OfferDetailsModal({ offer, consents = [], onClose }) {
  if (!offer) return null;

  const activeConsents = consents.filter(
    (c) => c.offerId === offer.id && c.status === 'Approved',
  );
  const fileSizeSuffix = offer.fileSize ? ` (${offer.fileSize})` : '';

  return (
    <Modal
      onClose={onClose}
      label={`Offer details: ${offer.companyName}`}
      className="max-w-3xl overflow-hidden"
    >
      <div className="flex items-start justify-between border-b border-gray-100 px-6 py-5">
        <div>
          <div className="flex items-center gap-2.5">
            <h3 className="text-xl font-bold text-navy-900">{offer.companyName}</h3>
            <StatusBadge status={offer.status} />
          </div>
          <p className="mt-1 text-sm text-gray-500">
            {offer.jobRole} · <span className="font-mono text-xs text-gray-400">{offer.id}</span>
          </p>
        </div>
        <Modal.CloseButton
          onClick={onClose}
          label="Close modal"
          className="rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
        />
      </div>

      <div className="max-h-[76vh] space-y-5 overflow-y-auto bg-gray-50/40 p-6">
        {/* Module 1: extracted info & verification status */}
        <OfferVerificationCard
          record={offer}
          ctcVisibility="owner"
          title="Offer Verification Summary"
          subtitle={`File: ${offer.fileName || 'Uploaded PDF'}${fileSizeSuffix}`}
        />

        {/* Module 2: duplicate detection result */}
        <DuplicateDetectionPanel
          duplicateDetection={offer.duplicateDetection || buildFallbackDuplicateDetection(offer)}
          title="Duplicate Detection & Fingerprinting"
        />

        {/* Compensation privacy status */}
        <div className="rounded-2xl border border-navy-100 bg-navy-50/50 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-navy-900">
            <Lock className="h-4 w-4 text-navy-700" />
            Compensation Privacy Status
          </div>
          {activeConsents.length === 0 ? (
            <p className="mt-1.5 text-xs text-gray-600">
              Your compensation details for this offer are completely private. No HR or external organization currently has permission to view your CTC.
            </p>
          ) : (
            <div className="mt-2 space-y-1.5">
              <p className="text-xs text-gray-600">
                Explicitly shared with {activeConsents.length} authorized recipient(s):
              </p>
              {activeConsents.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-lg bg-white px-3 py-2 text-xs"
                >
                  <span className="inline-flex items-center gap-1.5 font-medium text-navy-900">
                    <Building2 className="h-3.5 w-3.5 text-navy-600" />
                    {c.hrName} ({c.companyName})
                  </span>
                  <Badge color="success" size="sm">Approved</Badge>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="flex justify-end border-t border-gray-100 bg-white px-6 py-4">
        <Button variant="primary" size="sm" onClick={onClose}>
          Close
        </Button>
      </div>
    </Modal>
  );
}
