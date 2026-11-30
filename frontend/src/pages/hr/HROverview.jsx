import { useState } from 'react';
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
import DataTable from '../../components/common/DataTable';
import PageHeader from '../../components/common/PageHeader';
import StatCard from '../../components/common/StatCard';
import StatusBadge from '../../components/common/StatusBadge';
import SummaryPanel from '../../components/common/SummaryPanel';
import {
  CHART_AXIS_TICK,
  CHART_COLORS,
  CHART_GRID_DASH,
  CHART_MARGIN,
  CHART_TOOLTIP_STYLE,
} from '../../components/common/chartTheme';
import CandidateDetailsModal from '../../components/hr/CandidateDetailsModal';
import { useAuth } from '../../context/AuthContext';
import { useHR } from '../../context/HRContext';

/** Demo weekly throughput shown until the analytics API is wired in. */
const HR_TREND_DATA = [
  { week: 'W1', verified: 14, alerts: 1 },
  { week: 'W2', verified: 19, alerts: 0 },
  { week: 'W3', verified: 23, alerts: 2 },
  { week: 'W4', verified: 28, alerts: 1 },
];

/** Maximum fraud alerts previewed on the overview. */
const ALERT_PREVIEW_LIMIT = 2;
/** Maximum candidates previewed in the pipeline table. */
const PIPELINE_PREVIEW_LIMIT = 4;

const VERIFIED_GRADIENT_ID = 'hrVerifiedGrad';

const PIPELINE_COLUMNS = [
  { label: 'Candidate Name' },
  { label: 'Company & Role' },
  { label: 'Verification Status' },
  { label: 'Compensation Consent' },
  { label: 'Action', align: 'right' },
];

/**
 * Builds the KPI card definitions from the HR pipeline stats.
 *
 * @param {object} stats - Pipeline statistics from the HR context.
 * @returns {Array<{label: string, value: number, subtext: string, icon: import('react').ComponentType, tone: string}>}
 */
function buildStatCards(stats) {
  return [
    {
      label: 'Total Candidates',
      value: stats.totalCandidates,
      subtext: 'Active verification pipeline',
      icon: Users,
      tone: 'navy',
    },
    {
      label: 'Verified Offers',
      value: stats.verifiedOffers,
      subtext: 'Passed authenticity checks',
      icon: ShieldCheck,
      tone: 'success',
    },
    {
      label: 'Pending Requests',
      value: stats.pendingRequests,
      subtext: 'Consent & verification reviews',
      icon: Clock,
      tone: 'warning',
    },
    {
      label: 'Fraud Alerts',
      value: stats.fraudAlertsCount,
      subtext: 'Flagged documents & domains',
      icon: AlertTriangle,
      tone: 'danger',
    },
  ];
}

/**
 * HR landing dashboard: pipeline KPIs, verification throughput chart, recent
 * fraud alerts and a snapshot of the candidate verification pipeline.
 */
export default function HROverview() {
  const { user } = useAuth();
  const { candidates, fraudAlerts, stats, requestConsent, updateVerification } = useHR();
  const [selectedCandidateId, setSelectedCandidateId] = useState(null);

  const selectedCandidate =
    candidates.find((c) => c.id === selectedCandidateId) || null;
  const statCards = buildStatCards(stats);

  return (
    <div className="space-y-6">
      <PageHeader
        gap="gap-4"
        title="HR Overview"
        badge={
          <Badge color="navy" size="sm">
            {user?.company || 'TechCorp'}
          </Badge>
        }
        description={`Welcome back, ${user?.name || 'HR Professional'}. Review candidate offer verifications and manage consent requests.`}
        actions={
          <div className="flex items-center gap-3">
            <Button to="/hr/candidates" variant="outline" icon={Search}>
              Search Candidates
            </Button>
            <Button to="/hr/verification" variant="primary" icon={ShieldCheck}>
              Verify Offers
            </Button>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((card) => (
          <StatCard key={card.label} {...card} />
        ))}
      </div>

      {/* Chart + fraud alerts */}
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
              <AreaChart data={HR_TREND_DATA} margin={CHART_MARGIN}>
                <defs>
                  <linearGradient id={VERIFIED_GRADIENT_ID} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={CHART_COLORS.navy} stopOpacity={0.28} />
                    <stop offset="100%" stopColor={CHART_COLORS.navy} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray={CHART_GRID_DASH} stroke={CHART_COLORS.grid} />
                <XAxis dataKey="week" tick={CHART_AXIS_TICK} stroke={CHART_COLORS.axis} />
                <YAxis allowDecimals={false} tick={CHART_AXIS_TICK} stroke={CHART_COLORS.axis} />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                <Area
                  type="monotone"
                  dataKey="verified"
                  name="Verified Offers"
                  stroke={CHART_COLORS.navy}
                  strokeWidth={2}
                  fill={`url(#${VERIFIED_GRADIENT_ID})`}
                />
                <Area
                  type="monotone"
                  dataKey="alerts"
                  name="Fraud Alerts"
                  stroke={CHART_COLORS.danger}
                  strokeWidth={2}
                  fill="transparent"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <SummaryPanel
          className="lg:col-span-2"
          title="Fraud Alerts"
          description="Recent high-risk signals"
          aside={<Badge color="danger" size="sm">{fraudAlerts.length} Active</Badge>}
          linkTo="/hr/fraud-reports"
          linkLabel="View All Fraud Reports"
        >
          <div className="space-y-3">
            {fraudAlerts.slice(0, ALERT_PREVIEW_LIMIT).map((alert) => (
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
        </SummaryPanel>
      </div>

      {/* Candidate pipeline snapshot */}
      <Card padding="p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 p-6 pb-4">
          <div>
            <Card.Title>Candidate Verification Pipeline</Card.Title>
            <Card.Description>
              Salary data remains locked until explicit candidate consent is granted.
            </Card.Description>
          </div>
          <Button to="/hr/candidates" variant="ghost" size="sm" iconRight={ArrowRight}>
            Search All Candidates
          </Button>
        </div>

        <DataTable columns={PIPELINE_COLUMNS} embedded>
          {candidates.slice(0, PIPELINE_PREVIEW_LIMIT).map((cand) => (
            <DataTable.Row key={cand.id}>
              <td className="px-6 py-3.5">
                <p className="font-semibold text-navy-900">{cand.name}</p>
                <p className="text-xs text-gray-500">{cand.college}</p>
              </td>
              <td className="px-6 py-3.5">
                <p className="text-gray-800">{cand.companyName}</p>
                <p className="text-xs text-gray-500">{cand.jobRole}</p>
              </td>
              <td className="px-6 py-3.5">
                <StatusBadge status={cand.verificationStatus} />
              </td>
              <td className="px-6 py-3.5">
                <StatusBadge status={cand.consentStatus} dot={false}>
                  <LockKeyhole className="h-3 w-3" />
                  {cand.consentStatus}
                </StatusBadge>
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
            </DataTable.Row>
          ))}
        </DataTable>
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
