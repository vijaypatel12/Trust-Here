import { useState, useMemo } from 'react';
import { Upload, CheckCircle2, XCircle, Eye, FileCheck2 } from 'lucide-react';
import Card from '../../components/Card';
import Button from '../../components/Button';
import CompanyVerificationBanner from '../../components/company/CompanyVerificationBanner';
import DataTable from '../../components/common/DataTable';
import DetailRow from '../../components/common/DetailRow';
import EmptyState from '../../components/common/EmptyState';
import FilterPills from '../../components/common/FilterPills';
import Modal from '../../components/common/Modal';
import PageHeader from '../../components/common/PageHeader';
import SearchInput from '../../components/common/SearchInput';
import StatusBadge from '../../components/common/StatusBadge';
import { useCompany } from '../../context/CompanyContext';
import { formatDate } from '../../utils/helpers';

const STATUS_FILTERS = ['All', 'Verified', 'Pending', 'Rejected'];

const COLUMNS = [
  { label: 'Offer ID' },
  { label: 'Candidate' },
  { label: 'Job Role & CTC' },
  { label: 'Joining / Expiry' },
  { label: 'Status' },
  { label: 'Actions', align: 'right' },
];

/**
 * Read-only dialog showing the full record of an issued offer.
 *
 * @param {object} props
 * @param {object} props.offer - Issued offer record.
 * @param {() => void} props.onClose - Called when the dialog is dismissed.
 */
function IssuedOfferModal({ offer, onClose }) {
  return (
    <Modal onClose={onClose} label={`Offer ${offer.id} details`} className="max-w-lg p-6">
      <div className="flex items-start justify-between border-b border-gray-100 pb-4">
        <div>
          <p className="font-mono text-xs font-semibold text-navy-600">{offer.id}</p>
          <h3 className="text-lg font-bold text-navy-900">{offer.candidateName}</h3>
          <p className="text-xs text-gray-500">{offer.candidateEmail}</p>
        </div>
        <Modal.CloseButton onClick={onClose} />
      </div>

      <div className="mt-4 space-y-2.5 text-sm">
        <DetailRow label="Job Role">
          <span className="font-medium text-navy-900">{offer.jobRole}</span>
        </DetailRow>
        <DetailRow label="Offered CTC">
          <span className="font-bold text-navy-900">{offer.ctc}</span>
        </DetailRow>
        <DetailRow label="Issued On">
          <span className="text-gray-700">{formatDate(offer.issuedAt)}</span>
        </DetailRow>
        <DetailRow label="Joining Date">
          <span className="text-gray-700">{formatDate(offer.joiningDate)}</span>
        </DetailRow>
        <DetailRow label="Expiry Date">
          <span className="text-gray-700">{formatDate(offer.expiryDate)}</span>
        </DetailRow>
        <DetailRow label="Signature Hash">
          <span className="font-mono text-xs text-gray-700">{offer.signatureHash}</span>
        </DetailRow>
        <DetailRow label="Status">
          <StatusBadge status={offer.status} />
        </DetailRow>
      </div>

      <div className="mt-6 flex justify-end">
        <Button variant="primary" size="sm" onClick={onClose}>
          Close
        </Button>
      </div>
    </Modal>
  );
}

/**
 * Company page listing every issued offer with search, status filtering,
 * quick verify / reject actions and a details dialog.
 */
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
      <PageHeader
        gap="gap-4"
        title="Manage Offers"
        description={`View, monitor, and manage all recruitment offers issued by ${profile.companyName}.`}
        actions={
          <Button to="/company/issue-offer" className="self-start sm:self-auto" variant="primary" icon={Upload}>
            Issue New Offer
          </Button>
        }
      />

      <CompanyVerificationBanner profile={profile} compact />

      <Card padding="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search offer ID, candidate name, or role…"
          />
          <FilterPills
            label="Filter offers by status"
            options={STATUS_FILTERS}
            value={statusFilter}
            onChange={setStatusFilter}
          />
        </div>
      </Card>

      <DataTable
        columns={COLUMNS}
        empty={
          filtered.length === 0 && (
            <EmptyState icon={FileCheck2} title="No issued offers match your filters" />
          )
        }
      >
        {filtered.map((offer) => (
          <DataTable.Row key={offer.id}>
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
              <StatusBadge status={offer.status} />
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
                    aria-label={`Confirm offer ${offer.id} as verified`}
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
                    aria-label={`Mark offer ${offer.id} as rejected or revoked`}
                    className="text-danger-600 hover:bg-danger-50"
                    onClick={() => setOfferStatus(offer.id, 'Rejected')}
                  >
                    <XCircle className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </td>
          </DataTable.Row>
        ))}
      </DataTable>

      {selectedOffer && (
        <IssuedOfferModal offer={selectedOffer} onClose={() => setSelectedOffer(null)} />
      )}
    </div>
  );
}
