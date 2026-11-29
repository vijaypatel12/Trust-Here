import { Link } from 'react-router-dom';
import {
  Users,
  Building2,
  FileCheck2,
  ShieldCheck,
  Clock,
  AlertTriangle,
  ArrowRight,
  Ban,
  History,
} from 'lucide-react';
import {
  AreaChart,
  Area,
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
import { useAdmin } from '../../context/AdminContext';
import {
  ADMIN_ANALYTICS_TREND,
  ADMIN_ENTITY_VERIFICATION_CHART,
} from '../../services/admin';
import { formatDate } from '../../utils/helpers';

const severityBadge = {
  success: 'success',
  warning: 'warning',
  danger: 'danger',
  info: 'navy',
};

export default function AdminOverview() {
  const {
    stats,
    companies,
    fraudReports,
    auditLogs,
  } = useAdmin();

  const pendingCompaniesList = companies.filter(
    (c) => c.verificationStatus === 'Pending Approval',
  );
  const openFraudList = fraudReports.filter(
    (f) => f.status === 'Submitted' || f.status === 'Under Investigation',
  );

  const statCards = [
    {
      label: 'Total Users',
      value: stats.totalUsers,
      subtext: `${stats.totalCandidates} candidates · ${stats.totalHR} HR · ${stats.totalCompanies} companies`,
      icon: Users,
      bg: 'bg-navy-50',
      text: 'text-navy-700',
    },
    {
      label: 'Total Companies',
      value: stats.totalCompanies,
      subtext: `${stats.verifiedCompanies} verified · ${stats.pendingCompanies} pending approval`,
      icon: Building2,
      bg: 'bg-accent-50',
      text: 'text-accent-600',
    },
    {
      label: 'Total Offers',
      value: stats.totalOffers,
      subtext: 'Across registered company registries',
      icon: FileCheck2,
      bg: 'bg-navy-50',
      text: 'text-navy-700',
    },
    {
      label: 'Verified Offers',
      value: stats.verifiedOffers,
      subtext: 'Authenticated by AI & issuers',
      icon: ShieldCheck,
      bg: 'bg-success-50',
      text: 'text-success-600',
    },
    {
      label: 'Pending Verifications',
      value: stats.pendingVerifications,
      subtext: 'Awaiting Admin review decision',
      icon: Clock,
      bg: 'bg-warning-50',
      text: 'text-warning-600',
    },
    {
      label: 'Fraud Reports',
      value: stats.totalFraudReports,
      subtext: `${stats.openFraudReports} active · ${stats.confirmedFraudReports} confirmed`,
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
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-navy-900">Admin Control Center</h1>
            <Badge color="navy" dot size="sm">
              Platform Governance
            </Badge>
          </div>
          <p className="mt-1 text-sm text-gray-500">
            Monitor platform verification health, approve company registrations, and enforce evidence-backed fraud governance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link to="/admin/verification-requests">
            <Button variant="outline" icon={ShieldCheck}>
              Requests ({stats.pendingVerifications})
            </Button>
          </Link>
          <Link to="/admin/fraud-reports">
            <Button variant="primary" icon={AlertTriangle}>
              Fraud Queue ({stats.openFraudReports})
            </Button>
          </Link>
        </div>
      </div>

      {/* 6 KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
            <p className="mt-3 text-xs text-gray-500">{subtext}</p>
          </Card>
        ))}
      </div>

      {/* Recharts Analytics */}
      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <Card.Header>
            <div>
              <Card.Title>Verification &amp; Fraud Trend</Card.Title>
              <Card.Description>
                Monthly verified offers, pending reviews, and confirmed fraud incidents
              </Card.Description>
            </div>
            <Badge color="accent" size="sm">Last 6 months</Badge>
          </Card.Header>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={ADMIN_ANALYTICS_TREND}
                margin={{ top: 8, right: 12, left: -18, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="adminGradVerified" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#1e3a5f" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="#1e3a5f" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="adminGradPending" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#22b8cf" stopOpacity={0.25} />
                    <stop offset="100%" stopColor="#22b8cf" stopOpacity={0} />
                  </linearGradient>
                </defs>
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
                <Area
                  type="monotone"
                  dataKey="offersVerified"
                  name="Verified Offers"
                  stroke="#1e3a5f"
                  strokeWidth={2.5}
                  fill="url(#adminGradVerified)"
                />
                <Area
                  type="monotone"
                  dataKey="pendingChecks"
                  name="Pending Checks"
                  stroke="#22b8cf"
                  strokeWidth={2}
                  fill="url(#adminGradPending)"
                />
                <Area
                  type="monotone"
                  dataKey="fraudConfirmed"
                  name="Confirmed Fraud"
                  stroke="#fa5252"
                  strokeWidth={2}
                  fill="transparent"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <Card.Header>
            <div>
              <Card.Title>Verification Breakdown</Card.Title>
              <Card.Description>Current standing across platform entities</Card.Description>
            </div>
            <Badge color="navy" size="sm">Live</Badge>
          </Card.Header>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={ADMIN_ENTITY_VERIFICATION_CHART}
                margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="category" tick={{ fontSize: 11 }} stroke="#9ca3af" />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} stroke="#9ca3af" />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #e5e7eb',
                    boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.08)',
                  }}
                />
                <Bar dataKey="verified" name="Verified / Confirmed" fill="#2f9e44" radius={[4, 4, 0, 0]} />
                <Bar dataKey="pending" name="Pending" fill="#f59f00" radius={[4, 4, 0, 0]} />
                <Bar dataKey="rejected" name="Rejected / Dismissed" fill="#fa5252" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Action Queues + Audit Preview */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Pending Company Approvals */}
        <Card className="flex flex-col justify-between">
          <div>
            <Card.Header>
              <div>
                <Card.Title>Company Approvals</Card.Title>
                <Card.Description>Registrations requiring verification</Card.Description>
              </div>
              <Badge color={pendingCompaniesList.length > 0 ? 'warning' : 'success'} size="sm">
                {pendingCompaniesList.length} Pending
              </Badge>
            </Card.Header>

            <div className="space-y-3">
              {pendingCompaniesList.length === 0 ? (
                <p className="rounded-xl bg-gray-50 p-4 text-center text-xs text-gray-500">
                  All company registrations have been reviewed.
                </p>
              ) : (
                pendingCompaniesList.slice(0, 3).map((comp) => (
                  <div
                    key={comp.id}
                    className="rounded-xl border border-gray-100 bg-gray-50/80 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-navy-900">{comp.companyName}</p>
                        <p className="text-xs text-gray-500">
                          {comp.domain} · AI Score {comp.aiDomainScore}%
                        </p>
                      </div>
                      <Badge color="warning" size="sm">Pending</Badge>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <Link to="/admin/companies" className="mt-4 block">
            <Button variant="secondary" className="w-full" iconRight={ArrowRight}>
              Review Companies
            </Button>
          </Link>
        </Card>

        {/* Active Fraud Investigations */}
        <Card className="flex flex-col justify-between">
          <div>
            <Card.Header>
              <div>
                <Card.Title>Active Fraud Cases</Card.Title>
                <Card.Description>Evidence review required before action</Card.Description>
              </div>
              <Badge color={openFraudList.length > 0 ? 'danger' : 'success'} size="sm">
                {openFraudList.length} Open
              </Badge>
            </Card.Header>

            <div className="space-y-3">
              {openFraudList.length === 0 ? (
                <p className="rounded-xl bg-gray-50 p-4 text-center text-xs text-gray-500">
                  No open fraud investigations right now.
                </p>
              ) : (
                openFraudList.slice(0, 3).map((report) => (
                  <div
                    key={report.id}
                    className="rounded-xl border border-gray-100 bg-gray-50/80 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-navy-900 line-clamp-1">
                          {report.title}
                        </p>
                        <p className="text-xs text-gray-500">
                          {report.id} · {formatDate(report.submittedAt)}
                        </p>
                      </div>
                      <Badge
                        color={report.status === 'Under Investigation' ? 'warning' : 'danger'}
                        size="sm"
                      >
                        {report.status}
                      </Badge>
                    </div>
                  </div>
                ))
              )}

              <div className="flex items-center gap-2 rounded-xl border border-navy-100 bg-navy-50/70 px-3 py-2 text-xs text-navy-700">
                <Ban className="h-4 w-4 shrink-0 text-navy-600" />
                <span>
                  <strong>{stats.activeBlacklist}</strong> confirmed blacklist record(s) active.
                </span>
              </div>
            </div>
          </div>

          <Link to="/admin/fraud-reports" className="mt-4 block">
            <Button variant="secondary" className="w-full" iconRight={ArrowRight}>
              Investigate Fraud Reports
            </Button>
          </Link>
        </Card>

        {/* Recent Audit Trail */}
        <Card className="flex flex-col justify-between">
          <div>
            <Card.Header>
              <div>
                <Card.Title>Recent Audit Logs</Card.Title>
                <Card.Description>Latest administrative governance activity</Card.Description>
              </div>
              <History className="h-4 w-4 text-gray-400" />
            </Card.Header>

            <div className="space-y-3">
              {auditLogs.slice(0, 4).map((log) => (
                <div
                  key={log.id}
                  className="rounded-xl border border-gray-100 bg-gray-50/80 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge color={severityBadge[log.severity] || 'gray'} size="sm">
                      {log.category}
                    </Badge>
                    <span className="text-[11px] font-mono text-gray-400">
                      {log.timestamp.split(' ')[0]}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs font-semibold text-navy-900">{log.action}</p>
                  <p className="text-[11px] text-gray-500 truncate">{log.target}</p>
                </div>
              ))}
            </div>
          </div>

          <Link to="/admin/audit-logs" className="mt-4 block">
            <Button variant="ghost" className="w-full" iconRight={ArrowRight}>
              View Full Audit Trail
            </Button>
          </Link>
        </Card>
      </div>
    </div>
  );
}
