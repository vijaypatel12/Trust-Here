import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Lock, Upload, FileCheck2 } from 'lucide-react';
import Card from '../../components/Card';
import Button from '../../components/Button';
import OfferDetailsModal from '../../components/candidate/OfferDetailsModal';
import DataTable from '../../components/common/DataTable';
import EmptyState from '../../components/common/EmptyState';
import FilterPills from '../../components/common/FilterPills';
import MaskedValue from '../../components/common/MaskedValue';
import PageHeader from '../../components/common/PageHeader';
import SearchInput from '../../components/common/SearchInput';
import StatusBadge from '../../components/common/StatusBadge';
import { useCandidate } from '../../context/CandidateContext';
import { formatDate } from '../../utils/helpers';

const STATUS_FILTERS = ['All', 'Verified', 'Pending', 'Rejected', 'Expired'];

const COLUMNS = [
  { label: 'Company Name' },
  { label: 'Job Role' },
  { label: 'CTC' },
  { label: 'Upload Date' },
  { label: 'Verification Status' },
  { label: 'Details', align: 'right' },
];

/**
 * Candidate's uploaded offers with search, status filtering, per-row CTC
 * reveal and a details dialog with the full verification report.
 */
export default function MyOffers() {
  const { offers, consents } = useCandidate();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [revealedIds, setRevealedIds] = useState({});
  const [selectedOffer, setSelectedOffer] = useState(null);

  const filteredOffers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return offers.filter((offer) => {
      const matchesStatus =
        statusFilter === 'All' || offer.status === statusFilter;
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
      <PageHeader
        gap="gap-4"
        title="My Offers"
        description="Track verification status and inspect AI authenticity reports for your uploaded offers."
        actions={
          <Button to="/candidate/upload" className="self-start sm:self-auto" variant="primary" icon={Upload}>
            Upload New Offer
          </Button>
        }
      />

      {/* Privacy notice */}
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

      <Card padding="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search by company, job role, or offer ID…"
            inputClassName="transition-colors"
          />
          <FilterPills
            label="Filter offers by verification status"
            options={STATUS_FILTERS}
            value={statusFilter}
            onChange={setStatusFilter}
          />
        </div>
      </Card>

      <DataTable
        columns={COLUMNS}
        empty={
          filteredOffers.length === 0 && (
            <EmptyState
              icon={FileCheck2}
              title="No matching offer letters found"
              hint="Try clearing your search filters or upload a new offer letter."
            />
          )
        }
      >
        {filteredOffers.map((offer) => (
          <DataTable.Row key={offer.id}>
            <td className="px-6 py-4">
              <p className="font-semibold text-navy-900">{offer.companyName}</p>
              <p className="text-xs font-mono text-gray-400">{offer.id}</p>
            </td>
            <td className="px-6 py-4 text-gray-700">{offer.jobRole}</td>
            <td className="px-6 py-4">
              <MaskedValue
                value={offer.ctc}
                revealed={Boolean(revealedIds[offer.id])}
                onToggle={() => toggleReveal(offer.id)}
                subject="CTC"
              />
              <span className="text-[11px] text-gray-400">
                {hasApprovedConsent(offer.id) ? 'Consent granted (1 HR)' : 'Private'}
              </span>
            </td>
            <td className="px-6 py-4 text-gray-500">{formatDate(offer.uploadDate)}</td>
            <td className="px-6 py-4">
              <StatusBadge status={offer.status} />
            </td>
            <td className="px-6 py-4 text-right">
              <Button variant="outline" size="sm" onClick={() => setSelectedOffer(offer)}>
                View Details
              </Button>
            </td>
          </DataTable.Row>
        ))}
      </DataTable>

      <OfferDetailsModal
        offer={selectedOffer}
        consents={consents}
        onClose={() => setSelectedOffer(null)}
      />
    </div>
  );
}
