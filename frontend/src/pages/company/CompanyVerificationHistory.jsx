import { History } from 'lucide-react';
import CompanyVerificationBanner from '../../components/company/CompanyVerificationBanner';
import DataTable from '../../components/common/DataTable';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import { useCompany } from '../../context/CompanyContext';
import { formatDate } from '../../utils/helpers';

const COLUMNS = [
  { label: 'Offer ID' },
  { label: 'Candidate & Role' },
  { label: 'Action Taken' },
  { label: 'Result' },
  { label: 'Verified By' },
  { label: 'Date' },
];

/**
 * Company audit record of offer authenticity decisions made by its
 * representatives.
 */
export default function CompanyVerificationHistory() {
  const { profile, history } = useCompany();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Verification History"
        description={`Audit record of offer authenticity decisions performed by ${profile.companyName} representatives.`}
      />

      <CompanyVerificationBanner profile={profile} compact />

      <DataTable columns={COLUMNS}>
        {history.map((item) => (
          <DataTable.Row key={item.id}>
            <td className="px-6 py-4 font-mono text-xs font-semibold text-navy-700">
              {item.offerId}
            </td>
            <td className="px-6 py-4">
              <p className="font-semibold text-navy-900">{item.candidateName}</p>
              <p className="text-xs text-gray-500">{item.jobRole}</p>
            </td>
            <td className="px-6 py-4 text-gray-700">{item.action}</td>
            <td className="px-6 py-4">
              <StatusBadge status={item.status} />
            </td>
            <td className="px-6 py-4 text-gray-600">
              <span className="inline-flex items-center gap-1.5 text-xs">
                <History className="h-3.5 w-3.5 text-gray-400" />
                {item.verifiedBy}
              </span>
            </td>
            <td className="px-6 py-4 text-gray-500">{formatDate(item.date)}</td>
          </DataTable.Row>
        ))}
      </DataTable>
    </div>
  );
}
