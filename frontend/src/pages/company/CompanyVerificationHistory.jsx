import { History } from 'lucide-react';
import Card from '../../components/Card';
import Badge from '../../components/Badge';
import CompanyVerificationBanner from '../../components/company/CompanyVerificationBanner';
import { useCompany } from '../../context/CompanyContext';
import { formatDate } from '../../utils/helpers';

const statusBadge = {
  Verified: 'success',
  Pending: 'warning',
  Rejected: 'danger',
};

export default function CompanyVerificationHistory() {
  const { profile, history } = useCompany();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Verification History</h1>
        <p className="mt-1 text-sm text-gray-500">
          Audit record of offer authenticity decisions performed by {profile.companyName} representatives.
        </p>
      </div>

      <CompanyVerificationBanner profile={profile} compact />

      <Card padding="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-200 bg-gray-50 text-xs font-semibold uppercase tracking-wider text-gray-500">
              <tr>
                <th className="px-6 py-3.5">Offer ID</th>
                <th className="px-6 py-3.5">Candidate &amp; Role</th>
                <th className="px-6 py-3.5">Action Taken</th>
                <th className="px-6 py-3.5">Result</th>
                <th className="px-6 py-3.5">Verified By</th>
                <th className="px-6 py-3.5">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {history.map((item) => (
                <tr key={item.id} className="transition-colors hover:bg-gray-50/80">
                  <td className="px-6 py-4 font-mono text-xs font-semibold text-navy-700">
                    {item.offerId}
                  </td>
                  <td className="px-6 py-4">
                    <p className="font-semibold text-navy-900">{item.candidateName}</p>
                    <p className="text-xs text-gray-500">{item.jobRole}</p>
                  </td>
                  <td className="px-6 py-4 text-gray-700">{item.action}</td>
                  <td className="px-6 py-4">
                    <Badge color={statusBadge[item.status] || 'gray'} dot size="sm">
                      {item.status}
                    </Badge>
                  </td>
                  <td className="px-6 py-4 text-gray-600">
                    <span className="inline-flex items-center gap-1.5 text-xs">
                      <History className="h-3.5 w-3.5 text-gray-400" />
                      {item.verifiedBy}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-gray-500">{formatDate(item.date)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
