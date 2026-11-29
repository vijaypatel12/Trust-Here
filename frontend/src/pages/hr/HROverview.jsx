import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  ShieldCheck,
  Clock,
  AlertTriangle,
  Search,
  LockKeyhole,
  ArrowRight,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import Card from '../../components/Card';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import CandidateDetailsModal from '../../components/hr/CandidateDetailsModal';
import { useAuth } from '../../context/AuthContext';
import { useHR } from '../../context/HRContext';

const hrTrendData = [
  { week: 'W1', verified: 14, alerts: 1 },
  { week: 'W2', verified: 19, alerts: 0 },
  { week: 'W3', verified: 23, alerts: 2 },
  { week: 'W4', verified: 28, alerts: 1 },
];

const verifyBadge = {
  Verified: 'success',
  Pending: 'warning',
  Flagged: 'danger',
};

const consentBadge = {
  Approved: 'success',
  Pending: 'warning',
  Rejected: 'danger',
  Revoked: 'gray',
  'Not Requested': 'gray',
};

export default function HROverview() {
  const { user } = useAuth();
  const {
    candidates,
    fraudAlerts,
    stats,
    requestConsent,
    updateVerification,
  } = useHR();
  const [selectedCandidateId, setSelectedCandidateId] = useState(null);

  const selectedCandidate =
    candidates.find((c) => c.id === selectedCandidateId) || null;

  const statCards = [
    {
      label: 'Total Candidates',
      value: stats.totalCandidates,
      subtext: 'Active verification pipeline',
      icon: Users,
      bg: 'bg-navy-50',
      text: 'text-navy-700',
    },
    {
      label: 'Verified Offers',
      value: stats.verifiedOffers,
      subtext: 'Passed authenticity checks',
      icon: ShieldCheck,
      bg: 'bg-success-50',
      text: 'text-success-600',
    },
    {
      label: 'Pending Requests',
      value: stats.pendingRequests,
      subtext: 'Consent & verification reviews',
      icon: Clock,
      bg: 'bg-warning-50',
      text: 'text-warning-600',
    },
    {
      label: 'Fraud Alerts',
      value: stats.fraudAlertsCount,
      subtext: 'Flagged documents & domains',
      icon: AlertTriangle,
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
            <h1 className="text-2xl font-bold text-navy-900">HR Overview</h1>
            <Badge color="navy" size="sm">
              {user?.company || 'TechCorp'}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-gray-500">
            Welcome back, {user?.name || 'HR Professional'}. Review candidate offer verifications and manage consent requests.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link to="/hr/candidates">
            <Button variant="outline" icon={Search}>
              Search Candidates
            </Button>
          </Link>
          <Link to="/hr/verification">
            <Button variant="primary" icon={ShieldCheck}>
              Verify Offers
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

      {/* Chart + Fraud Alerts */}
      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <Card.Header>
            <div>
              <Card.Title>Verification Throughput</Card.Title>
              <Card.Description>Weekly verified offers vs fraud alerts</Card.Description>
            </div>
            <Badge color="accent" size="sm">November 2026</Badge>
          </Card.Header>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={hrTrendData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="hrVerifiedGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#1e3a5f" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="#1e3a5f" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="week" tick={{ fontSize: 12 }} stroke="#9ca3af" />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} stroke="#9ca3af" />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #e5e7eb',
                    boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.08)',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="verified"
                  name="Verified Offers"
                  stroke="#1e3a5f"
                  strokeWidth={2}
                  fill="url(#hrVerifiedGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="alerts"
                  name="Fraud Alerts"
                  stroke="#fa5252"
                  strokeWidth={2}
                  fill="transparent"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Active Fraud Alerts */}
        <Card className="lg:col-span-2 flex flex-col justify-between">
          <div>
            <Card.Header>
              <div>
                <Card.Title>Fraud Alerts</Card.Title>
                <Card.Description>Recent high-risk signals</Card.Description>
              </div>
              <Badge color="danger" size="sm">{fraudAlerts.length} Active</Badge>
            </Card.Header>
            <div className="space-y-3">
              {fraudAlerts.slice(0, 2).map((alert) => (
                <div
                  key={alert.id}
                  className="rounded-xl border border-danger-100 bg-danger-50/50 p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-navy-900">{alert.title}</p>
                    <Badge color={alert.severity === 'High' ? 'danger' : 'warning'} size="sm">
                      {alert.severity}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-gray-600">{alert.details}</p>
                </div>
              ))}
            </div>
          </div>

          <Link to="/hr/fraud-reports" className="mt-4 block">
            <Button variant="secondary" className="w-full" iconRight={ArrowRight}>
              View All Fraud Reports
            </Button>
          </Link>
        </Card>
      </div>

      {/* Candidate Pipeline Snapshot */}
      <Card padding="p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 p-6 pb-4">
          <div>
            <Card.Title>Candidate Verification Pipeline</Card.Title>
            <Card.Description>
              Salary data remains locked until explicit candidate consent is granted.
            </Card.Description>
          </div>
          <Link to="/hr/candidates">
            <Button variant="ghost" size="sm" iconRight={ArrowRight}>
              Search All Candidates
            </Button>
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-y border-gray-100 bg-gray-50 text-xs font-semibold uppercase tracking-wider text-gray-500">
              <tr>
                <th className="px-6 py-3">Candidate Name</th>
                <th className="px-6 py-3">Company &amp; Role</th>
                <th className="px-6 py-3">Verification Status</th>
                <th className="px-6 py-3">Compensation Consent</th>
                <th className="px-6 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {candidates.slice(0, 4).map((cand) => (
                <tr key={cand.id} className="transition-colors hover:bg-gray-50/80">
                  <td className="px-6 py-3.5">
                    <p className="font-semibold text-navy-900">{cand.name}</p>
                    <p className="text-xs text-gray-500">{cand.college}</p>
                  </td>
                  <td className="px-6 py-3.5">
                    <p className="text-gray-800">{cand.companyName}</p>
                    <p className="text-xs text-gray-500">{cand.jobRole}</p>
                  </td>
                  <td className="px-6 py-3.5">
                    <Badge color={verifyBadge[cand.verificationStatus]} dot size="sm">
                      {cand.verificationStatus}
                    </Badge>
                  </td>
                  <td className="px-6 py-3.5">
                    <Badge color={consentBadge[cand.consentStatus]} size="sm">
                      <LockKeyhole className="h-3 w-3" />
                      {cand.consentStatus}
                    </Badge>
                  </td>
                  <td className="px-6 py-3.5 text-right">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setSelectedCandidateId(cand.id)}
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

      <CandidateDetailsModal
        candidate={selectedCandidate}
        onClose={() => setSelectedCandidateId(null)}
        onRequestConsent={requestConsent}
        onUpdateVerification={updateVerification}
      />
    </div>
  );
}
