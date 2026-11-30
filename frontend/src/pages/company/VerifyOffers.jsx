import { useState } from 'react';
import {
  Search,
  ShieldCheck,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  FileSearch,
} from 'lucide-react';
import Card from '../../components/Card';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import CompanyVerificationBanner from '../../components/company/CompanyVerificationBanner';
import IconCardHeader from '../../components/common/IconCardHeader';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import SuccessBanner from '../../components/common/SuccessBanner';
import useTimedMessage from '../../components/common/useTimedMessage';
import { useCompany } from '../../context/CompanyContext';
import { formatDate } from '../../utils/helpers';

/**
 * Outcome of a registry lookup: the matched offer, or a forgery warning.
 *
 * @param {object} props
 * @param {object|null} props.match - Matching issued offer, or null when none was found.
 * @param {string} props.query - Identifier the user searched for.
 * @param {string} props.companyName - Name of the company whose registry was searched.
 */
function RegistryLookupResult({ match, query, companyName }) {
  if (!match) {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-danger-200 bg-danger-50 p-4 text-sm text-danger-600">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
        <div>
          <p className="font-bold">No Matching Offer Found in Organization Registry</p>
          <p className="mt-0.5 text-xs">
            The identifier &ldquo;{query}&rdquo; does not correspond to any offer issued by {companyName}. This document may be forged or unauthorized.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-success-200 bg-success-50/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-success-600">
          <ShieldCheck className="h-5 w-5" />
          Match Found in {companyName} Registry
        </div>
        <StatusBadge status={match.status} />
      </div>
      <div className="mt-3 grid gap-2 text-xs text-gray-700 sm:grid-cols-4">
        <div>
          <span className="text-gray-500">Offer ID:</span>{' '}
          <span className="font-mono font-semibold">{match.id}</span>
        </div>
        <div>
          <span className="text-gray-500">Candidate:</span>{' '}
          <span className="font-semibold">{match.candidateName}</span>
        </div>
        <div>
          <span className="text-gray-500">Role:</span>{' '}
          <span className="font-medium">{match.jobRole}</span>
        </div>
        <div>
          <span className="text-gray-500">Issued:</span>{' '}
          <span>{formatDate(match.issuedAt)}</span>
        </div>
      </div>
    </div>
  );
}

/**
 * Uploaded offer claiming to be issued by the company, with a note field and
 * confirm / reject controls.
 *
 * @param {object} props
 * @param {object} props.claim - Offer claim record.
 * @param {string} props.note - Verification note for this claim.
 * @param {(note: string) => void} props.onNoteChange - Called when the note is edited.
 * @param {(decision: 'Verified'|'Rejected') => void} props.onDecision - Called with the representative's decision.
 */
function OfferClaimCard({ claim, note, onNoteChange, onDecision }) {
  return (
    <Card hover>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-2 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-semibold text-navy-700">
              {claim.uploadedOfferId}
            </span>
            <h3 className="text-base font-bold text-navy-900">{claim.candidateName}</h3>
            <StatusBadge status={claim.status} />
            <Badge color={claim.registryMatch ? 'accent' : 'danger'} size="sm">
              {claim.registryMatch ? 'Registry Match' : 'Not in Registry'}
            </Badge>
          </div>

          <p className="text-xs text-gray-600">
            {claim.candidateEmail} · <span className="font-medium text-navy-900">{claim.jobRole}</span> · Claimed CTC: <span className="font-semibold">{claim.claimedCtc}</span>
          </p>

          <div className="flex flex-wrap items-center gap-4 text-xs text-gray-500">
            <span>AI Trust Score: <strong className="text-navy-900">{claim.aiTrustScore}%</strong></span>
            <span>Uploaded {formatDate(claim.uploadedAt)}</span>
          </div>

          <p className="text-xs text-gray-600">{claim.notes}</p>
        </div>

        <div className="flex flex-col gap-2.5 lg:w-72 shrink-0">
          <input
            type="text"
            placeholder="Verification note (optional)…"
            aria-label={`Verification note for offer ${claim.uploadedOfferId}`}
            value={note}
            onChange={(e) => onNoteChange(e.target.value)}
            className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs outline-none focus:border-navy-400 focus:bg-white"
          />
          <div className="flex gap-2">
            <Button
              variant="primary"
              size="sm"
              icon={CheckCircle2}
              className="flex-1"
              disabled={claim.status === 'Verified'}
              onClick={() => onDecision('Verified')}
            >
              Confirm Issued
            </Button>
            <Button
              variant="danger"
              size="sm"
              icon={XCircle}
              className="flex-1"
              disabled={claim.status === 'Rejected'}
              onClick={() => onDecision('Rejected')}
            >
              Reject
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
}

/**
 * Company page for checking identifiers against the issued-offer registry
 * and confirming or rejecting uploaded offers that claim the company.
 */
export default function VerifyOffers() {
  const { profile, claims, lookupIssuedOffer, resolveOfferClaim } = useCompany();

  const [lookupInput, setLookupInput] = useState('');
  const [lookupAttempted, setLookupAttempted] = useState(false);
  const [lookupMatch, setLookupMatch] = useState(null);
  const [notesByClaim, setNotesByClaim] = useState({});
  const [toast, showToast] = useTimedMessage();

  const handleLookupInputChange = (e) => {
    setLookupInput(e.target.value);
    if (lookupAttempted) setLookupAttempted(false);
  };

  const handleLookup = (e) => {
    e.preventDefault();
    if (!lookupInput.trim()) return;
    setLookupMatch(lookupIssuedOffer(lookupInput));
    setLookupAttempted(true);
  };

  const handleDecision = async (claim, decision) => {
    await resolveOfferClaim(claim.claimId, decision, notesByClaim[claim.claimId] || '');
    showToast(`${claim.uploadedOfferId} (${claim.candidateName}) marked as ${decision}.`);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Verify Offers"
        description={`Confirm whether uploaded offer letters were legitimately issued by ${profile.companyName}.`}
      />

      <CompanyVerificationBanner profile={profile} compact />

      <SuccessBanner>{toast}</SuccessBanner>

      {/* Registry lookup checker */}
      <Card>
        <IconCardHeader
          icon={FileSearch}
          title="Company Registry Lookup"
          description="Check an uploaded Offer ID, candidate email, or signature hash against your official issued-offer registry."
        />

        <form onSubmit={handleLookup} className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={lookupInput}
              onChange={handleLookupInputChange}
              placeholder="Try OT-TC-2026-1039, OT-FAKE-9981, or priya.sharma@iitd.ac.in…"
              aria-label="Offer ID, candidate email, or signature hash"
              className="w-full rounded-xl border border-gray-300 bg-gray-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-navy-400 focus:bg-white focus:ring-2 focus:ring-navy-100"
            />
          </div>
          <Button type="submit" variant="primary" icon={Search}>
            Check Registry
          </Button>
        </form>

        {lookupAttempted && (
          <div className="mt-4" role="status">
            <RegistryLookupResult
              match={lookupMatch}
              query={lookupInput}
              companyName={profile.companyName}
            />
          </div>
        )}
      </Card>

      {/* Uploaded offer claims queue */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-navy-900">
            Uploaded Offers Claiming {profile.companyName}
          </h2>
          <span className="text-xs text-gray-500">
            Authorized representatives can confirm or reject issuance
          </span>
        </div>

        <div className="space-y-4">
          {claims.map((claim) => (
            <OfferClaimCard
              key={claim.claimId}
              claim={claim}
              note={notesByClaim[claim.claimId] || ''}
              onNoteChange={(value) =>
                setNotesByClaim((prev) => ({ ...prev, [claim.claimId]: value }))
              }
              onDecision={(decision) => handleDecision(claim, decision)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
