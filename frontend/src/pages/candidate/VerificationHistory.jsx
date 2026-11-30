import { useState } from 'react';
import { ShieldCheck, CheckCircle2, XCircle, Clock, FileText } from 'lucide-react';
import Card from '../../components/Card';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import OfferDetailsModal from '../../components/candidate/OfferDetailsModal';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import { useCandidate } from '../../context/CandidateContext';
import { formatDate } from '../../utils/helpers';

/** Icon and tile colours for each offer status; unknown statuses use the pending style. */
const STATUS_TILE = {
  Verified: { icon: CheckCircle2, className: 'bg-success-50 text-success-600' },
  Rejected: { icon: XCircle, className: 'bg-danger-50 text-danger-600' },
  Expired: { icon: Clock, className: 'bg-gray-100 text-gray-500' },
};
const DEFAULT_STATUS_TILE = { icon: Clock, className: 'bg-warning-50 text-warning-600' };

/**
 * Formats an AI trust score for display.
 *
 * @param {number|null|undefined} trustScore - Score from 0 to 100, if computed.
 * @returns {string} Percentage text, or `"Pending"` when not yet scored.
 */
function formatTrustScore(trustScore) {
  return trustScore === null || trustScore === undefined ? 'Pending' : `${trustScore}%`;
}

/**
 * One scanned offer in the verification history list.
 *
 * @param {object} props
 * @param {object} props.offer - Offer record.
 * @param {() => void} props.onInspect - Opens the full verification report.
 */
function VerificationHistoryCard({ offer, onInspect }) {
  const { icon: StatusIcon, className: tileClassName } =
    STATUS_TILE[offer.status] || DEFAULT_STATUS_TILE;

  return (
    <Card hover>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-4">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${tileClassName}`}
          >
            <StatusIcon className="h-5 w-5" />
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold text-navy-900">{offer.companyName}</h3>
              <StatusBadge status={offer.status} />
              <Badge color="navy" size="sm">
                Trust Score: {formatTrustScore(offer.trustScore)}
              </Badge>
            </div>
            <p className="mt-1 text-sm text-gray-600">
              {offer.jobRole} · <span className="font-mono text-xs text-gray-400">{offer.id}</span>
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-gray-500">
              <span className="inline-flex items-center gap-1">
                <FileText className="h-3.5 w-3.5" />
                {offer.fileName}
              </span>
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5" />
                SHA-256: <code className="font-mono">{offer.sha256}</code>
              </span>
              <span>Scanned on {formatDate(offer.uploadDate)}</span>
            </div>
            {offer.notes && <p className="mt-2 text-xs text-gray-600">{offer.notes}</p>}
          </div>
        </div>

        <Button variant="outline" size="sm" onClick={onInspect}>
          Inspect Report
        </Button>
      </div>
    </Card>
  );
}

/**
 * Chronological log of the candidate's offer verification scans, each
 * linking to its full report.
 */
export default function VerificationHistory() {
  const { offers, consents } = useCandidate();
  const [selectedOffer, setSelectedOffer] = useState(null);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Verification History"
        description="Chronological audit log of AI verification checks and document fingerprint scans."
      />

      <div className="space-y-4">
        {offers.map((offer) => (
          <VerificationHistoryCard
            key={offer.id}
            offer={offer}
            onInspect={() => setSelectedOffer(offer)}
          />
        ))}
      </div>

      <OfferDetailsModal
        offer={selectedOffer}
        consents={consents}
        onClose={() => setSelectedOffer(null)}
      />
    </div>
  );
}
