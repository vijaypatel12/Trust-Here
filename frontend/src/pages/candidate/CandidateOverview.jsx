import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FileCheck2,
  ShieldCheck,
  Clock,
  XCircle,
  Upload,
  LockKeyhole,
  ArrowRight,
  Eye,
  EyeOff,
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
import OfferDetailsModal from '../../components/candidate/OfferDetailsModal';
import { useAuth } from '../../context/AuthContext';
import { useCandidate } from '../../context/CandidateContext';
import { formatDate } from '../../utils/helpers';

const activityData = [
  { month: 'Jul', verified: 1, pending: 0 },
  { month: 'Aug', verified: 0, pending: 1 },
  { month: 'Sep', verified: 1, pending: 0 },
  { month: 'Oct', verified: 1, pending: 0 },
  { month: 'Nov', verified: 3, pending: 1 },
];

const statusBadge = {
  Verified: 'success',
  Pending: 'warning',
  Rejected: 'danger',
  Expired: 'gray',
};

export default function CandidateOverview() {
  const { user } = useAuth();
  const { offers, consents, stats } = useCandidate();
  const [selectedOffer, setSelectedOffer] = useState(null);
  const [showCtc, setShowCtc] = useState(false);

  const pendingConsents = consents.filter((c) => c.status === 'Pending');

  const statCards = [
    {
      label: 'Total Offers',
      value: stats.total,
      subtext: 'Uploaded documents',
      icon: FileCheck2,
      bg: 'bg-navy-50',
      text: 'text-navy-700',
    },
    {
      label: 'Verified Offers',
      value: stats.verified,
      subtext: 'Passed AI checks',
      icon: ShieldCheck,
      bg: 'bg-success-50',
      text: 'text-success-600',
    },
    {
      label: 'Pending Offers',
      value: stats.pending,
      subtext: 'Awaiting review',
      icon: Clock,
      bg: 'bg-warning-50',
      text: 'text-warning-600',
    },
    {
      label: 'Rejected Offers',
      value: stats.rejected,
      subtext: 'Flagged as fraudulent',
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
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-navy-900">Candidate Overview</h1>
            <Badge color="accent" size="sm">Verified Account</Badge>
          </div>
          <p className="mt-1 text-sm text-gray-500">
            Welcome back, {user?.name || 'Candidate'}. Manage your offer verifications and salary privacy.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link to="/candidate/consent">
            <Button variant="outline" icon={LockKeyhole}>
              Consent ({pendingConsents.length})
            </Button>
          </Link>
          <Link to="/candidate/upload">
            <Button variant="primary" icon={Upload}>
              Upload Offer
            </Button>
          </Link>
        </div>
      </div>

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

      {/* Chart + Pending Consent Requests */}
      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <Card.Header>
            <div>
              <Card.Title>Verification Activity</Card.Title>
              <Card.Description>Offers verified over recent months</Card.Description>
            </div>
            <Badge color="navy" size="sm">Last 5 months</Badge>
          </Card.Header>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={activityData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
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
                <Bar dataKey="verified" name="Verified" fill="#1e3a5f" radius={[6, 6, 0, 0]} />
                <Bar dataKey="pending" name="Pending" fill="#22b8cf" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Consent Requests Quick Panel */}
        <Card className="lg:col-span-2 flex flex-col justify-between">
          <div>
            <Card.Header>
              <div>
                <Card.Title>Consent Requests</Card.Title>
                <Card.Description>HR salary access requests</Card.Description>
              </div>
              <Badge color={pendingConsents.length > 0 ? 'warning' : 'success'} size="sm">
                {pendingConsents.length} Pending
              </Badge>
            </Card.Header>

            {pendingConsents.length === 0 ? (
              <div className="rounded-xl bg-gray-50 p-6 text-center text-sm text-gray-500">
                No pending HR permission requests. Your compensation data remains private.
              </div>
            ) : (
              <div className="space-y-3">
                {pendingConsents.slice(0, 2).map((req) => (
                  <div
                    key={req.id}
                    className="rounded-xl border border-gray-100 bg-gray-50/80 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-navy-900">{req.companyName}</p>
                        <p className="text-xs text-gray-500">
                          {req.hrName} · {req.requestedScope}
                        </p>
                      </div>
                      <Badge color="warning" size="sm">Pending</Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <Link to="/candidate/consent" className="mt-4 block">
            <Button variant="secondary" className="w-full" iconRight={ArrowRight}>
              Manage Compensation Consent
            </Button>
          </Link>
        </Card>
      </div>

      {/* Recent Offers Preview */}
      <Card padding="p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 p-6 pb-4">
          <div>
            <Card.Title>Recent Offers</Card.Title>
            <Card.Description>
              Compensation is masked by default for your privacy.
            </Card.Description>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              icon={showCtc ? EyeOff : Eye}
              onClick={() => setShowCtc((v) => !v)}
            >
              {showCtc ? 'Hide CTC' : 'Show CTC'}
            </Button>
            <Link to="/candidate/offers">
              <Button variant="ghost" size="sm" iconRight={ArrowRight}>
                View All
              </Button>
            </Link>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-y border-gray-100 bg-gray-50 text-xs font-semibold uppercase tracking-wider text-gray-500">
              <tr>
                <th className="px-6 py-3">Company</th>
                <th className="px-6 py-3">Job Role</th>
                <th className="px-6 py-3">CTC</th>
                <th className="px-6 py-3">Upload Date</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {offers.slice(0, 4).map((offer) => (
                <tr key={offer.id} className="transition-colors hover:bg-gray-50/80">
                  <td className="px-6 py-3.5 font-medium text-navy-900">{offer.companyName}</td>
                  <td className="px-6 py-3.5 text-gray-600">{offer.jobRole}</td>
                  <td className="px-6 py-3.5 font-mono text-gray-700">
                    {showCtc ? offer.ctc : '••••••••'}
                  </td>
                  <td className="px-6 py-3.5 text-gray-500">{formatDate(offer.uploadDate)}</td>
                  <td className="px-6 py-3.5">
                    <Badge color={statusBadge[offer.status]} dot size="sm">
                      {offer.status}
                    </Badge>
                  </td>
                  <td className="px-6 py-3.5 text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setSelectedOffer(offer)}
                    >
                      View Details
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <OfferDetailsModal
        offer={selectedOffer}
        consents={consents}
        onClose={() => setSelectedOffer(null)}
      />
    </div>
  );
}
