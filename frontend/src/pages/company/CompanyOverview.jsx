import { Link } from 'react-router-dom';
import {
  FileCheck2,
  ShieldCheck,
  Clock,
  XCircle,
  Upload,
  Building2,
  ArrowRight,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import Card from '../../components/Card';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import CompanyVerificationBanner from '../../components/company/CompanyVerificationBanner';
import { useCompany } from '../../context/CompanyContext';
import { formatDate } from '../../utils/helpers';

const issuanceData = [
  { month: 'Jul', issued: 6, verified: 5 },
  { month: 'Aug', issued: 9, verified: 8 },
  { month: 'Sep', issued: 7, verified: 7 },
  { month: 'Oct', issued: 12, verified: 10 },
  { month: 'Nov', issued: 15, verified: 11 },
];

const statusBadge = {
  Verified: 'success',
  Pending: 'warning',
  Rejected: 'danger',
};

export default function CompanyOverview() {
  const { profile, offers, claims, stats } = useCompany();

  const pendingClaimsCount = claims.filter((c) => c.status === 'Pending').length;

  const statCards = [
    {
      label: 'Total Offers Issued',
      value: stats.totalIssued,
      subtext: 'Official company registry',
      icon: FileCheck2,
      bg: 'bg-navy-50',
      text: 'text-navy-700',
    },
    {
      label: 'Verified Offers',
      value: stats.verified,
      subtext: 'Confirmed authentic',
      icon: ShieldCheck,
      bg: 'bg-success-50',
      text: 'text-success-600',
    },
    {
      label: 'Pending Offers',
      value: stats.pending,
      subtext: 'Awaiting acceptance / check',
      icon: Clock,
      bg: 'bg-warning-50',
      text: 'text-warning-600',
    },
    {
      label: 'Rejected Offers',
      value: stats.rejected,
      subtext: 'Declined or expired',
      icon: XCircle,
      bg: 'bg-danger-50',
      text: 'text-danger-600',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-navy-900">Company Overview</h1>
            <Badge
              color={profile.approvedByAdmin ? 'success' : 'warning'}
              dot
              size="sm"
            >
              {profile.verificationStatus}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-gray-500">
            Manage official offer letters issued by <span className="font-medium text-navy-900">{profile.companyName}</span> and verify uploaded letters.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link to="/company/verify">
            <Button variant="outline" icon={ShieldCheck}>
              Verify Offers ({pendingClaimsCount})
            </Button>
          </Link>
          <Link to="/company/issue-offer">
            <Button variant="primary" icon={Upload}>
              Issue Offer
            </Button>
          </Link>
        </div>
      </div>

      {/* Persistent Verification Status Banner */}
      <CompanyVerificationBanner profile={profile} />

      {/* Stat Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map(({ label, value, subtext, icon: Icon, bg, text }) => (
          <Card key={label} hover>
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm font-medium text-gray-500">{label}</p>
                <p className="mt-1 text-3xl font-bold text-navy-900">{value}</p>
              </div>
              <div className={`rounded-xl p-2.5 ${bg}`}>
                <Icon className={`h-5 w-5 ${text}`} />
              </div>
            </div>
            <p className="mt-3 text-xs text-gray-400">{subtext}</p>
          </Card>
        ))}
      </div>

      {/* Chart + Verification Queue Summary */}
      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <Card.Header>
            <div>
              <Card.Title>Offer Issuance &amp; Verification</Card.Title>
              <Card.Description>Monthly issued vs verified offers</Card.Description>
            </div>
            <Badge color="navy" size="sm">Last 5 months</Badge>
          </Card.Header>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={issuanceData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} stroke="#9ca3af" />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} stroke="#9ca3af" />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #e5e7eb',
                    boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.08)',
                  }}
                />
                <Bar dataKey="issued" name="Issued" fill="#1e3a5f" radius={[6, 6, 0, 0]} />
                <Bar dataKey="verified" name="Verified" fill="#22b8cf" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Incoming Uploaded Offer Claims */}
        <Card className="lg:col-span-2 flex flex-col justify-between">
          <div>
            <Card.Header>
              <div>
                <Card.Title>Incoming Verify Requests</Card.Title>
                <Card.Description>Uploaded letters claiming your company</Card.Description>
              </div>
              <Badge color={pendingClaimsCount > 0 ? 'warning' : 'success'} size="sm">
                {pendingClaimsCount} Pending
              </Badge>
            </Card.Header>

            <div className="space-y-3">
              {claims.slice(0, 3).map((claim) => (
                <div
                  key={claim.claimId}
                  className="rounded-xl border border-gray-100 bg-gray-50/80 p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-navy-900">{claim.candidateName}</p>
                      <p className="text-xs font-mono text-gray-500">
                        {claim.uploadedOfferId} · {claim.jobRole}
                      </p>
                    </div>
                    <Badge color={statusBadge[claim.status] || 'gray'} size="sm">
                      {claim.status}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <Link to="/company/verify" className="mt-4 block">
            <Button variant="secondary" className="w-full" iconRight={ArrowRight}>
              Open Offer Verifier
            </Button>
          </Link>
        </Card>
      </div>

      {/* Recent Issued Offers */}
      <Card padding="p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 p-6 pb-4">
          <div className="flex items-center gap-2.5">
            <Building2 className="h-5 w-5 text-navy-700" />
            <div>
              <Card.Title>Recently Issued Offers</Card.Title>
              <Card.Description>Latest records in your official offer registry</Card.Description>
            </div>
          </div>
          <Link to="/company/offers">
            <Button variant="ghost" size="sm" iconRight={ArrowRight}>
              Manage All Offers
            </Button>
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-y border-gray-100 bg-gray-50 text-xs font-semibold uppercase tracking-wider text-gray-500">
              <tr>
                <th className="px-6 py-3">Offer ID</th>
                <th className="px-6 py-3">Candidate</th>
                <th className="px-6 py-3">Job Role</th>
                <th className="px-6 py-3">CTC</th>
                <th className="px-6 py-3">Joining Date</th>
                <th className="px-6 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {offers.slice(0, 4).map((offer) => (
                <tr key={offer.id} className="transition-colors hover:bg-gray-50/80">
                  <td className="px-6 py-3.5 font-mono text-xs font-semibold text-navy-700">
                    {offer.id}
                  </td>
                  <td className="px-6 py-3.5">
                    <p className="font-medium text-navy-900">{offer.candidateName}</p>
                    <p className="text-xs text-gray-400">{offer.candidateEmail}</p>
                  </td>
                  <td className="px-6 py-3.5 text-gray-700">{offer.jobRole}</td>
                  <td className="px-6 py-3.5 font-medium text-navy-900">{offer.ctc}</td>
                  <td className="px-6 py-3.5 text-gray-500">{formatDate(offer.joiningDate)}</td>
                  <td className="px-6 py-3.5">
                    <Badge color={statusBadge[offer.status]} dot size="sm">
                      {offer.status}
                    </Badge>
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
