import { X, Lock, Building2 } from 'lucide-react';
import Badge from '../Badge';
import Button from '../Button';
import OfferVerificationCard from '../verification/OfferVerificationCard';
import DuplicateDetectionPanel from '../verification/DuplicateDetectionPanel';

const statusColor = {
  Verified: 'success',
  Pending: 'warning',
  Rejected: 'danger',
  Expired: 'gray',
};

export default function OfferDetailsModal({ offer, consents = [], onClose }) {
  if (!offer) return null;

  const activeConsents = consents.filter(
    (c) => c.offerId === offer.id && c.status === 'Approved',
  );

  const duplicateData = offer.duplicateDetection || {
    documentHash: offer.sha256 || 'Pending SHA-256 digest',
    matchStatus:
      offer.status === 'Rejected'
        ? 'Exact Hash Duplicate'
        : offer.status === 'Pending'
          ? 'Pending Backend Scan'
          : 'No Match Found',
    matchingDocumentRef: null,
    suspiciousIndicators: [],
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-elevated"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-gray-100 px-6 py-5">
          <div>
            <div className="flex items-center gap-2.5">
              <h3 className="text-xl font-bold text-navy-900">{offer.companyName}</h3>
              <Badge color={statusColor[offer.status] || 'gray'} dot size="sm">
                {offer.status}
              </Badge>
            </div>
            <p className="mt-1 text-sm text-gray-500">
              {offer.jobRole} · <span className="font-mono text-xs text-gray-400">{offer.id}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="max-h-[76vh] space-y-5 overflow-y-auto bg-gray-50/40 p-6">
          {/* Module 1: Extracted Info & Verification Status */}
          <OfferVerificationCard
            record={offer}
            ctcVisibility="owner"
            title="Offer Verification Summary"
            subtitle={`File: ${offer.fileName || 'Uploaded PDF'}${offer.fileSize ? ` (${offer.fileSize})` : ''}`}
          />

          {/* Module 2: Duplicate Detection Result */}
          <DuplicateDetectionPanel
            duplicateDetection={duplicateData}
            title="Duplicate Detection & Fingerprinting"
          />

          {/* Compensation Privacy Status */}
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

        {/* Footer */}
        <div className="flex justify-end border-t border-gray-100 bg-white px-6 py-4">
          <Button variant="primary" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}
