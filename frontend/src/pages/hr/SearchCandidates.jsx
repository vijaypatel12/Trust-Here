import { useState, useMemo } from 'react';
import { Users, LockKeyhole } from 'lucide-react';
import Card from '../../components/Card';
import Button from '../../components/Button';
import DataTable from '../../components/common/DataTable';
import EmptyState from '../../components/common/EmptyState';
import FilterPills from '../../components/common/FilterPills';
import PageHeader from '../../components/common/PageHeader';
import SearchInput from '../../components/common/SearchInput';
import StatusBadge from '../../components/common/StatusBadge';
import CandidateDetailsModal from '../../components/hr/CandidateDetailsModal';
import { useHR } from '../../context/HRContext';

const STATUS_FILTERS = ['All', 'Verified', 'Pending', 'Flagged'];

const COLUMNS = [
  { label: 'Candidate Name' },
  { label: 'Email' },
  { label: 'College' },
  { label: 'Verification Status' },
  { label: 'Action', align: 'right' },
];

/**
 * HR candidate lookup with search and verification-status filtering. Opens
 * the candidate details dialog for consent requests and offer review.
 */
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
      <PageHeader
        title="Search Candidates"
        description="Search candidates by name, email, college, or role to inspect verified offers and request compensation consent."
      />

      {/* Privacy notice */}
      <div className="flex items-start gap-3 rounded-2xl border border-navy-100 bg-navy-50/70 p-4 text-sm text-navy-800">
        <LockKeyhole className="mt-0.5 h-5 w-5 shrink-0 text-navy-700" />
        <div>
          <p className="font-semibold">Privacy-Protected Candidate Lookup</p>
          <p className="mt-0.5 text-xs text-navy-700/80">
            Offer verification status is visible for screening, while private CTC/salary figures remain strictly withheld unless the candidate grants consent.
          </p>
        </div>
      </div>

      <Card padding="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search by candidate name, email, or college…"
            inputClassName="transition-colors"
          />
          <FilterPills
            label="Filter candidates by verification status"
            options={STATUS_FILTERS}
            value={statusFilter}
            onChange={setStatusFilter}
          />
        </div>
      </Card>

      <DataTable
        columns={COLUMNS}
        empty={
          filteredCandidates.length === 0 && (
            <EmptyState
              icon={Users}
              title="No matching candidates found"
              hint="Adjust your search query or status filter."
            />
          )
        }
      >
        {filteredCandidates.map((cand) => (
          <DataTable.Row key={cand.id}>
            <td className="px-6 py-4">
              <p className="font-semibold text-navy-900">{cand.name}</p>
              <p className="text-xs text-gray-400">
                {cand.companyName} · {cand.jobRole}
              </p>
            </td>
            <td className="px-6 py-4 text-gray-600">{cand.email}</td>
            <td className="px-6 py-4 text-gray-700">{cand.college}</td>
            <td className="px-6 py-4">
              <StatusBadge status={cand.verificationStatus} />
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
          </DataTable.Row>
        ))}
      </DataTable>

      <CandidateDetailsModal
        candidate={selectedCandidate}
        onClose={() => setSelectedCandidateId(null)}
        onRequestConsent={requestConsent}
        onUpdateVerification={updateVerification}
      />
    </div>
  );
}
