import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Search, Eye, EyeOff, Lock, Upload, FileCheck2 } from 'lucide-react';
import Card from '../../components/Card';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import OfferDetailsModal from '../../components/candidate/OfferDetailsModal';
import { useCandidate } from '../../context/CandidateContext';
import { formatDate } from '../../utils/helpers';

const FILTERS = ['All', 'Verified', 'Pending', 'Rejected', 'Expired'];

const statusBadge = {
  Verified: 'success',
  Pending: 'warning',
  Rejected: 'danger',
  Expired: 'gray',
};

export default function MyOffers() {
  const { offers, consents } = useCandidate();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [revealedIds, setRevealedIds] = useState({});
  const [selectedOffer, setSelectedOffer] = useState(null);

  const filteredOffers = useMemo(() => {
    return offers.filter((offer) => {
      const matchesStatus =
        statusFilter === 'All' || offer.status === statusFilter;
      const q = query.trim().toLowerCase();
      const matchesQuery =
        !q ||
        offer.companyName.toLowerCase().includes(q) ||
        offer.jobRole.toLowerCase().includes(q) ||
        offer.id.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [offers, query, statusFilter]);

  const toggleReveal = (id) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const hasApprovedConsent = (offerId) =>
    consents.some((c) => c.offerId === offerId && c.status === 'Approved');

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">My Offers</h1>
          <p className="mt-1 text-sm text-gray-500">
            Track verification status and inspect AI authenticity reports for your uploaded offers.
          </p>
        </div>
        <Link to="/candidate/upload">
          <Button variant="primary" icon={Upload}>
            Upload New Offer
          </Button>
        </Link>
      </div>

      {/* Privacy Notice */}
      <div className="flex items-start gap-3 rounded-2xl border border-navy-100 bg-navy-50/70 p-4 text-sm text-navy-800">
        <Lock className="mt-0.5 h-5 w-5 shrink-0 text-navy-700" />
        <div>
          <p className="font-semibold">Compensation Privacy Active</p>
          <p className="mt-0.5 text-xs text-navy-700/80">
            Your CTC is masked by default and remains strictly private. External HR teams can only access compensation details if you explicitly approve their request under{' '}
            <Link to="/candidate/consent" className="font-semibold underline">
              Compensation Consent
            </Link>.
          </p>
        </div>
      </div>

      {/* Search & Filter Controls */}
      <Card padding="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by company, job role, or offer ID…"
              className="w-full rounded-xl border border-gray-200 bg-gray-50 py-2.5 pl-10 pr-4 text-sm outline-none transition-colors focus:border-navy-300 focus:bg-white focus:ring-2 focus:ring-navy-100"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map((filter) => (
              <button
                key={filter}
                type="button"
                onClick={() => setStatusFilter(filter)}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                  statusFilter === filter
                    ? 'bg-navy-700 text-white'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {filter}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {/* Offers Table */}
      <Card padding="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-200 bg-gray-50 text-xs font-semibold uppercase tracking-wider text-gray-500">
              <tr>
                <th className="px-6 py-3.5">Company Name</th>
                <th className="px-6 py-3.5">Job Role</th>
                <th className="px-6 py-3.5">CTC</th>
                <th className="px-6 py-3.5">Upload Date</th>
                <th className="px-6 py-3.5">Verification Status</th>
                <th className="px-6 py-3.5 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredOffers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center">
                    <FileCheck2 className="mx-auto h-8 w-8 text-gray-300" />
                    <p className="mt-2 text-sm font-medium text-gray-600">
                      No matching offer letters found
                    </p>
                    <p className="mt-1 text-xs text-gray-400">
                      Try clearing your search filters or upload a new offer letter.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredOffers.map((offer) => {
                  const isRevealed = !!revealedIds[offer.id];
                  const shared = hasApprovedConsent(offer.id);
                  return (
                    <tr key={offer.id} className="transition-colors hover:bg-gray-50/80">
                      <td className="px-6 py-4">
                        <p className="font-semibold text-navy-900">{offer.companyName}</p>
                        <p className="text-xs font-mono text-gray-400">{offer.id}</p>
                      </td>
                      <td className="px-6 py-4 text-gray-700">{offer.jobRole}</td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm text-navy-900">
                            {isRevealed ? offer.ctc : '••••••••'}
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleReveal(offer.id)}
                            aria-label={isRevealed ? 'Hide CTC' : 'Reveal CTC'}
                            className="rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-navy-700"
                          >
                            {isRevealed ? (
                              <EyeOff className="h-3.5 w-3.5" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                        <span className="text-[11px] text-gray-400">
                          {shared ? 'Consent granted (1 HR)' : 'Private'}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-gray-500">
                        {formatDate(offer.uploadDate)}
                      </td>
                      <td className="px-6 py-4">
                        <Badge color={statusBadge[offer.status]} dot size="sm">
                          {offer.status}
                        </Badge>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setSelectedOffer(offer)}
                        >
                          View Details
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <OfferDetailsModal
        offer={selectedOffer}
        consents={consents}
        onClose={() => setSelectedOffer(null)}
      />
    </div>
  );
}
