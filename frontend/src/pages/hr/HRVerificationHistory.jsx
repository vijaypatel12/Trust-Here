import { History, ArrowRight } from 'lucide-react';
import DataTable from '../../components/common/DataTable';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import { useHR } from '../../context/HRContext';
import { formatDate } from '../../utils/helpers';

const COLUMNS = [
  { label: 'Offer & Candidate' },
  { label: 'Company & Role' },
  { label: 'Status Transition' },
  { label: 'Reviewed By' },
  { label: 'Date' },
];

/**
 * HR audit trail of offer verification status changes made by the HR team
 * and the AI review engine.
 */
export default function HRVerificationHistory() {
  const { history } = useHR();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Verification History"
        description="Audit trail of offer verification status changes performed by your HR team and AI review engine."
      />

      <DataTable columns={COLUMNS}>
        {history.map((item) => (
          <DataTable.Row key={item.id}>
            <td className="px-6 py-4">
              <p className="font-semibold text-navy-900">{item.candidateName}</p>
              <p className="text-xs font-mono text-gray-400">{item.offerId}</p>
            </td>
            <td className="px-6 py-4">
              <p className="text-gray-800">{item.companyName}</p>
              <p className="text-xs text-gray-500">{item.jobRole}</p>
            </td>
            <td className="px-6 py-4">
              <div className="flex items-center gap-2">
                <StatusBadge status={item.previousStatus} dot={false} />
                <ArrowRight className="h-3.5 w-3.5 text-gray-400" />
                <StatusBadge status={item.newStatus} />
              </div>
              {item.note && <p className="mt-1 text-xs text-gray-500">{item.note}</p>}
            </td>
            <td className="px-6 py-4 text-gray-700">
              <span className="inline-flex items-center gap-1.5">
                <History className="h-3.5 w-3.5 text-gray-400" />
                {item.reviewer}
              </span>
            </td>
            <td className="px-6 py-4 text-gray-500">{formatDate(item.date)}</td>
          </DataTable.Row>
        ))}
      </DataTable>
    </div>
  );
}
