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
import { useCompany } from '../../context/CompanyContext';
import { formatDate } from '../../utils/helpers';

const statusBadge = {
  Verified: 'success',
  Pending: 'warning',
  Rejected: 'danger',
};

export default function VerifyOffers() {
  const { profile, claims, lookupIssuedOffer, resolveOfferClaim } = useCompany();

  const [lookupInput, setLookupInput] = useState('');
  const [lookupAttempted, setLookupAttempted] = useState(false);
  const [lookupMatch, setLookupMatch] = useState(null);
  const [notesByClaim, setNotesByClaim] = useState({});
  const [toast, setToast] = useState('');

  const handleLookup = (e) => {
    e.preventDefault();
    if (!lookupInput.trim()) return;
    const match = lookupIssuedOffer(lookupInput);
    setLookupMatch(match);
    setLookupAttempted(true);
  };

  const handleDecision = async (claim, decision) => {
    await resolveOfferClaim(
      claim.claimId,
      decision,
      notesByClaim[claim.claimId] || '',
    );
    setToast(
      `${claim.uploadedOfferId} (${claim.candidateName}) marked as ${decision}.`,
    );
    setTimeout(() => setToast(''), 3500);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Verify Offers</h1>
        <p className="mt-1 text-sm text-gray-500">
          Confirm whether uploaded offer letters were legitimately issued by {profile.companyName}.
        </p>
      </div>

      <CompanyVerificationBanner profile={profile} compact />

      {toast && (
        <div className="flex items-center gap-2 rounded-xl border border-success-200 bg-success-50 px-4 py-3 text-sm font-medium text-success-600">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {toast}
        </div>
      )}

      {/* Registry Lookup Checker */}
      <Card>
        <Card.Header>
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-navy-50 p-2 text-navy-700">
              <FileSearch className="h-5 w-5" />
            </div>
            <div>
              <Card.Title>Company Registry Lookup</Card.Title>
              <Card.Description>
                Check an uploaded Offer ID, candidate email, or signature hash against your official issued-offer registry.
              </Card.Description>
            </div>
          </div>
        </Card.Header>

        <form onSubmit={handleLookup} className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={lookupInput}
              onChange={(e) => {
                setLookupInput(e.target.value);
                if (lookupAttempted) setLookupAttempted(false);
              }}
              placeholder="Try OT-TC-2026-1039, OT-FAKE-9981, or priya.sharma@iitd.ac.in…"
              className="w-full rounded-xl border border-gray-300 bg-gray-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-navy-400 focus:bg-white focus:ring-2 focus:ring-navy-100"
            />
          </div>
          <Button type="submit" variant="primary" icon={Search}>
            Check Registry
          </Button>
        </form>

        {lookupAttempted && (
          <div className="mt-4">
            {lookupMatch ? (
              <div className="rounded-xl border border-success-200 bg-success-50/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-success-600">
                    <ShieldCheck className="h-5 w-5" />
                    Match Found in {profile.companyName} Registry
                  </div>
                  <Badge color={statusBadge[lookupMatch.status]} dot size="sm">
                    {lookupMatch.status}
                  </Badge>
                </div>
                <div className="mt-3 grid gap-2 text-xs text-gray-700 sm:grid-cols-4">
                  <div>
                    <span className="text-gray-500">Offer ID:</span>{' '}
                    <span className="font-mono font-semibold">{lookupMatch.id}</span>
                  </div>
                  <div>
                    <span className="text-gray-500">Candidate:</span>{' '}
                    <span className="font-semibold">{lookupMatch.candidateName}</span>
                  </div>
                  <div>
                    <span className="text-gray-500">Role:</span>{' '}
                    <span className="font-medium">{lookupMatch.jobRole}</span>
                  </div>
                  <div>
                    <span className="text-gray-500">Issued:</span>{' '}
                    <span>{formatDate(lookupMatch.issuedAt)}</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-3 rounded-xl border border-danger-200 bg-danger-50 p-4 text-sm text-danger-600">
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <p className="font-bold">No Matching Offer Found in Organization Registry</p>
                  <p className="mt-0.5 text-xs">
                    The identifier &ldquo;{lookupInput}&rdquo; does not correspond to any offer issued by {profile.companyName}. This document may be forged or unauthorized.
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Uploaded Offer Claims Queue */}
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
            <Card key={claim.claimId} hover>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="space-y-2 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-navy-700">
                      {claim.uploadedOfferId}
                    </span>
                    <h3 className="text-base font-bold text-navy-900">
                      {claim.candidateName}
                    </h3>
                    <Badge color={statusBadge[claim.status]} dot size="sm">
                      {claim.status}
                    </Badge>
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
                    value={notesByClaim[claim.claimId] || ''}
                    onChange={(e) =>
                      setNotesByClaim((p) => ({
                        ...p,
                        [claim.claimId]: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs outline-none focus:border-navy-400 focus:bg-white"
                  />
                  <div className="flex gap-2">
                    <Button
                      variant="primary"
                      size="sm"
                      icon={CheckCircle2}
                      className="flex-1"
                      disabled={claim.status === 'Verified'}
                      onClick={() => handleDecision(claim, 'Verified')}
                    >
                      Confirm Issued
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      icon={XCircle}
                      className="flex-1"
                      disabled={claim.status === 'Rejected'}
                      onClick={() => handleDecision(claim, 'Rejected')}
                    >
                      Reject
                    </Button>
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
