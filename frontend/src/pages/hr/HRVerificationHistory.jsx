import { History, ArrowRight } from 'lucide-react';
import Card from '../../components/Card';
import Badge from '../../components/Badge';
import { useHR } from '../../context/HRContext';
import { formatDate } from '../../utils/helpers';

const statusBadge = {
  Verified: 'success',
  Pending: 'warning',
  Flagged: 'danger',
};

export default function HRVerificationHistory() {
  const { history } = useHR();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Verification History</h1>
        <p className="mt-1 text-sm text-gray-500">
          Audit trail of offer verification status changes performed by your HR team and AI review engine.
        </p>
      </div>

      <Card padding="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-200 bg-gray-50 text-xs font-semibold uppercase tracking-wider text-gray-500">
              <tr>
                <th className="px-6 py-3.5">Offer &amp; Candidate</th>
                <th className="px-6 py-3.5">Company &amp; Role</th>
                <th className="px-6 py-3.5">Status Transition</th>
                <th className="px-6 py-3.5">Reviewed By</th>
                <th className="px-6 py-3.5">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {history.map((item) => (
                <tr key={item.id} className="transition-colors hover:bg-gray-50/80">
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
                      <Badge color={statusBadge[item.previousStatus] || 'gray'} size="sm">
                        {item.previousStatus}
                      </Badge>
                      <ArrowRight className="h-3.5 w-3.5 text-gray-400" />
                      <Badge color={statusBadge[item.newStatus] || 'gray'} dot size="sm">
                        {item.newStatus}
                      </Badge>
                    </div>
                    {item.note && (
                      <p className="mt-1 text-xs text-gray-500">{item.note}</p>
                    )}
                  </td>
                  <td className="px-6 py-4 text-gray-700">
                    <span className="inline-flex items-center gap-1.5">
                      <History className="h-3.5 w-3.5 text-gray-400" />
                      {item.reviewer}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-gray-500">
                    {formatDate(item.date)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
