import { useState, useMemo } from 'react';
import { Search, Users, LockKeyhole } from 'lucide-react';
import Card from '../../components/Card';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import CandidateDetailsModal from '../../components/hr/CandidateDetailsModal';
import { useHR } from '../../context/HRContext';

const STATUS_FILTERS = ['All', 'Verified', 'Pending', 'Flagged'];

const verifyBadge = {
  Verified: 'success',
  Pending: 'warning',
  Flagged: 'danger',
};

export default function SearchCandidates() {
  const { candidates, requestConsent, updateVerification } = useHR();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [selectedCandidateId, setSelectedCandidateId] = useState(null);

  const selectedCandidate =
    candidates.find((c) => c.id === selectedCandidateId) || null;

  const filteredCandidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return candidates.filter((cand) => {
      const matchesStatus =
        statusFilter === 'All' || cand.verificationStatus === statusFilter;
      const matchesQuery =
        !q ||
        cand.name.toLowerCase().includes(q) ||
        cand.email.toLowerCase().includes(q) ||
        cand.college.toLowerCase().includes(q) ||
        cand.companyName.toLowerCase().includes(q) ||
        cand.jobRole.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [candidates, query, statusFilter]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Search Candidates</h1>
        <p className="mt-1 text-sm text-gray-500">
          Search candidates by name, email, college, or role to inspect verified offers and request compensation consent.
        </p>
      </div>

      {/* Privacy Notice */}
      <div className="flex items-start gap-3 rounded-2xl border border-navy-100 bg-navy-50/70 p-4 text-sm text-navy-800">
        <LockKeyhole className="mt-0.5 h-5 w-5 shrink-0 text-navy-700" />
        <div>
          <p className="font-semibold">Privacy-Protected Candidate Lookup</p>
          <p className="mt-0.5 text-xs text-navy-700/80">
            Offer verification status is visible for screening, while private CTC/salary figures remain strictly withheld unless the candidate grants consent.
          </p>
        </div>
      </div>

      {/* Search & Status Filters */}
      <Card padding="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by candidate name, email, or college…"
              className="w-full rounded-xl border border-gray-200 bg-gray-50 py-2.5 pl-10 pr-4 text-sm outline-none transition-colors focus:border-navy-300 focus:bg-white focus:ring-2 focus:ring-navy-100"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {STATUS_FILTERS.map((filter) => (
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

      {/* Searchable Candidate Table */}
      <Card padding="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-200 bg-gray-50 text-xs font-semibold uppercase tracking-wider text-gray-500">
              <tr>
                <th className="px-6 py-3.5">Candidate Name</th>
                <th className="px-6 py-3.5">Email</th>
                <th className="px-6 py-3.5">College</th>
                <th className="px-6 py-3.5">Verification Status</th>
                <th className="px-6 py-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredCandidates.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center">
                    <Users className="mx-auto h-8 w-8 text-gray-300" />
                    <p className="mt-2 text-sm font-medium text-gray-600">
                      No matching candidates found
                    </p>
                    <p className="mt-1 text-xs text-gray-400">
                      Adjust your search query or status filter.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredCandidates.map((cand) => (
                  <tr key={cand.id} className="transition-colors hover:bg-gray-50/80">
                    <td className="px-6 py-4">
                      <p className="font-semibold text-navy-900">{cand.name}</p>
                      <p className="text-xs text-gray-400">
                        {cand.companyName} · {cand.jobRole}
                      </p>
                    </td>
                    <td className="px-6 py-4 text-gray-600">{cand.email}</td>
                    <td className="px-6 py-4 text-gray-700">{cand.college}</td>
                    <td className="px-6 py-4">
                      <Badge color={verifyBadge[cand.verificationStatus]} dot size="sm">
                        {cand.verificationStatus}
                      </Badge>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setSelectedCandidateId(cand.id)}
                      >
                        View Profile
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <CandidateDetailsModal
        candidate={selectedCandidate}
        onClose={() => setSelectedCandidateId(null)}
        onRequestConsent={requestConsent}
        onUpdateVerification={updateVerification}
      />
    </div>
  );
}
