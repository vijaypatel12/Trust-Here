import { useState } from 'react';
import { ShieldCheck, CheckCircle2, XCircle, Clock, FileText } from 'lucide-react';
import Card from '../../components/Card';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import OfferDetailsModal from '../../components/candidate/OfferDetailsModal';
import { useCandidate } from '../../context/CandidateContext';
import { formatDate } from '../../utils/helpers';

const statusBadge = {
  Verified: 'success',
  Pending: 'warning',
  Rejected: 'danger',
  Expired: 'gray',
};

export default function VerificationHistory() {
  const { offers, consents } = useCandidate();
  const [selectedOffer, setSelectedOffer] = useState(null);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Verification History</h1>
        <p className="mt-1 text-sm text-gray-500">
          Chronological audit log of AI verification checks and document fingerprint scans.
        </p>
      </div>

      <div className="space-y-4">
        {offers.map((offer) => (
          <Card key={offer.id} hover>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-4">
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                    offer.status === 'Verified'
                      ? 'bg-success-50 text-success-600'
                      : offer.status === 'Rejected'
                        ? 'bg-danger-50 text-danger-600'
                        : offer.status === 'Expired'
                          ? 'bg-gray-100 text-gray-500'
                          : 'bg-warning-50 text-warning-600'
                  }`}
                >
                  {offer.status === 'Verified' ? (
                    <CheckCircle2 className="h-5 w-5" />
                  ) : offer.status === 'Rejected' ? (
                    <XCircle className="h-5 w-5" />
                  ) : (
                    <Clock className="h-5 w-5" />
                  )}
                </div>

                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-semibold text-navy-900">
                      {offer.companyName}
                    </h3>
                    <Badge color={statusBadge[offer.status] || 'gray'} dot size="sm">
                      {offer.status}
                    </Badge>
                    <Badge color="navy" size="sm">
                      Trust Score: {offer.trustScore !== null && offer.trustScore !== undefined ? `${offer.trustScore}%` : 'Pending'}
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
                  {offer.notes && (
                    <p className="mt-2 text-xs text-gray-600">{offer.notes}</p>
                  )}
                </div>
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={() => setSelectedOffer(offer)}
              >
                Inspect Report
              </Button>
            </div>
          </Card>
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
