import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Search, Upload, CheckCircle2, XCircle, Eye, X, FileCheck2 } from 'lucide-react';
import Card from '../../components/Card';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import CompanyVerificationBanner from '../../components/company/CompanyVerificationBanner';
import { useCompany } from '../../context/CompanyContext';
import { formatDate } from '../../utils/helpers';

const FILTERS = ['All', 'Verified', 'Pending', 'Rejected'];

const statusBadge = {
  Verified: 'success',
  Pending: 'warning',
  Rejected: 'danger',
};

export default function ManageOffers() {
  const { profile, offers, setOfferStatus } = useCompany();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [selectedOffer, setSelectedOffer] = useState(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return offers.filter((o) => {
      const matchesStatus = statusFilter === 'All' || o.status === statusFilter;
      const matchesQuery =
        !q ||
        o.id.toLowerCase().includes(q) ||
        o.candidateName.toLowerCase().includes(q) ||
        o.candidateEmail.toLowerCase().includes(q) ||
        o.jobRole.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [offers, query, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Manage Offers</h1>
          <p className="mt-1 text-sm text-gray-500">
            View, monitor, and manage all recruitment offers issued by {profile.companyName}.
          </p>
        </div>
        <Link to="/company/issue-offer">
          <Button variant="primary" icon={Upload}>
            Issue New Offer
          </Button>
        </Link>
      </div>

      <CompanyVerificationBanner profile={profile} compact />

      {/* Search & Filters */}
      <Card padding="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search offer ID, candidate name, or role…"
              className="w-full rounded-xl border border-gray-200 bg-gray-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-navy-300 focus:bg-white focus:ring-2 focus:ring-navy-100"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setStatusFilter(f)}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                  statusFilter === f
                    ? 'bg-navy-700 text-white'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {f}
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
                <th className="px-6 py-3.5">Offer ID</th>
                <th className="px-6 py-3.5">Candidate</th>
                <th className="px-6 py-3.5">Job Role &amp; CTC</th>
                <th className="px-6 py-3.5">Joining / Expiry</th>
                <th className="px-6 py-3.5">Status</th>
                <th className="px-6 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center">
                    <FileCheck2 className="mx-auto h-8 w-8 text-gray-300" />
                    <p className="mt-2 text-sm font-medium text-gray-600">
                      No issued offers match your filters
                    </p>
                  </td>
                </tr>
              ) : (
                filtered.map((offer) => (
                  <tr key={offer.id} className="transition-colors hover:bg-gray-50/80">
                    <td className="px-6 py-4 font-mono text-xs font-semibold text-navy-700">
                      {offer.id}
                    </td>
                    <td className="px-6 py-4">
                      <p className="font-semibold text-navy-900">{offer.candidateName}</p>
                      <p className="text-xs text-gray-500">{offer.candidateEmail}</p>
                    </td>
                    <td className="px-6 py-4">
                      <p className="text-gray-800">{offer.jobRole}</p>
                      <p className="text-xs font-semibold text-navy-700">{offer.ctc}</p>
                    </td>
                    <td className="px-6 py-4 text-xs text-gray-500">
                      <p>Join: {formatDate(offer.joiningDate)}</p>
                      <p>Exp: {formatDate(offer.expiryDate)}</p>
                    </td>
                    <td className="px-6 py-4">
                      <Badge color={statusBadge[offer.status]} dot size="sm">
                        {offer.status}
                      </Badge>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          variant="outline"
                          size="sm"
                          icon={Eye}
                          onClick={() => setSelectedOffer(offer)}
                        >
                          Details
                        </Button>
                        {offer.status !== 'Verified' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            title="Confirm Verified"
                            className="text-success-600 hover:bg-success-50"
                            onClick={() => setOfferStatus(offer.id, 'Verified')}
                          >
                            <CheckCircle2 className="h-4 w-4" />
                          </Button>
                        )}
                        {offer.status !== 'Rejected' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            title="Mark Rejected / Revoked"
                            className="text-danger-600 hover:bg-danger-50"
                            onClick={() => setOfferStatus(offer.id, 'Rejected')}
                          >
                            <XCircle className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Offer Details Modal */}
      {selectedOffer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/50 p-4 backdrop-blur-sm"
          onClick={() => setSelectedOffer(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-6 shadow-elevated"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-gray-100 pb-4">
              <div>
                <p className="font-mono text-xs font-semibold text-navy-600">{selectedOffer.id}</p>
                <h3 className="text-lg font-bold text-navy-900">{selectedOffer.candidateName}</h3>
                <p className="text-xs text-gray-500">{selectedOffer.candidateEmail}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOffer(null)}
                className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-500">Job Role</span>
                <span className="font-medium text-navy-900">{selectedOffer.jobRole}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Offered CTC</span>
                <span className="font-bold text-navy-900">{selectedOffer.ctc}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Issued On</span>
                <span className="text-gray-700">{formatDate(selectedOffer.issuedAt)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Joining Date</span>
                <span className="text-gray-700">{formatDate(selectedOffer.joiningDate)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Expiry Date</span>
                <span className="text-gray-700">{formatDate(selectedOffer.expiryDate)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Signature Hash</span>
                <span className="font-mono text-xs text-gray-700">{selectedOffer.signatureHash}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Status</span>
                <Badge color={statusBadge[selectedOffer.status]} dot size="sm">
                  {selectedOffer.status}
                </Badge>
              </div>
            </div>

            <div className="mt-6 flex justify-end">
              <Button variant="primary" size="sm" onClick={() => setSelectedOffer(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
