import {
  Users,
  Building2,
  FileCheck2,
  ShieldCheck,
  Clock,
  AlertTriangle,
  Ban,
  History,
} from 'lucide-react';
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import Card from '../../components/Card';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import PageHeader from '../../components/common/PageHeader';
import StatCard from '../../components/common/StatCard';
import SummaryPanel from '../../components/common/SummaryPanel';
import {
  CHART_AXIS_TICK,
  CHART_AXIS_TICK_COMPACT,
  CHART_COLORS,
  CHART_TOOLTIP_STYLE,
} from '../../components/common/chartTheme';
import { getSeverityColor } from '../../components/common/statusColors';
import { useAdmin } from '../../context/AdminContext';
import {
  ADMIN_ANALYTICS_TREND,
  ADMIN_ENTITY_VERIFICATION_CHART,
} from '../../services/admin';
import { formatDate } from '../../utils/helpers';

/** Maximum rows previewed in each action-queue panel. */
const QUEUE_PREVIEW_LIMIT = 3;
/** Maximum audit entries previewed on the overview. */
const AUDIT_PREVIEW_LIMIT = 4;

const TREND_CHART_MARGIN = { top: 8, right: 12, left: -18, bottom: 0 };
const BREAKDOWN_CHART_MARGIN = { top: 8, right: 8, left: -20, bottom: 0 };
const BREAKDOWN_BAR_RADIUS = [4, 4, 0, 0];

/** Point markers filled with the series colour and ringed in the card surface. */
const trendDot = (color) => ({ r: 4, fill: color, stroke: '#ffffff', strokeWidth: 2 });
const trendActiveDot = (color) => ({ r: 6, fill: color, stroke: '#ffffff', strokeWidth: 2 });
const TREND_DOTS = Object.freeze({
  blue: trendDot(CHART_COLORS.blue),
  warning: trendDot(CHART_COLORS.warning),
  danger: trendDot(CHART_COLORS.danger),
});
const TREND_ACTIVE_DOTS = Object.freeze({
  blue: trendActiveDot(CHART_COLORS.blue),
  warning: trendActiveDot(CHART_COLORS.warning),
  danger: trendActiveDot(CHART_COLORS.danger),
});
const TOOLTIP_CURSOR_LINE = { stroke: CHART_COLORS.axis, strokeWidth: 1 };
const TOOLTIP_CURSOR_BAND = { fill: 'rgb(15 31 54 / 0.05)' };
const LEGEND_WRAPPER_STYLE = { paddingBottom: 12 };

/** Legend labels stay in text ink; the swatch beside them carries the colour. */
const renderLegendLabel = (value) => (
  <span className="text-xs font-medium text-gray-700">{value}</span>
);

/**
 * Builds the KPI card definitions from the platform stats.
 *
 * @param {object} stats - Aggregated platform statistics from the admin context.
 * @returns {Array<{label: string, value: number, subtext: string, icon: import('react').ComponentType, tone: string}>}
 */
function buildStatCards(stats) {
  return [
    {
      label: 'Total Users',
      value: stats.totalUsers,
      subtext: `${stats.totalCandidates} candidates · ${stats.totalHR} HR · ${stats.totalCompanies} companies`,
      icon: Users,
      tone: 'navy',
    },
    {
      label: 'Total Companies',
      value: stats.totalCompanies,
      subtext: `${stats.verifiedCompanies} verified · ${stats.pendingCompanies} pending approval`,
      icon: Building2,
      tone: 'accent',
    },
    {
      label: 'Total Offers',
      value: stats.totalOffers,
      subtext: 'Across registered company registries',
      icon: FileCheck2,
      tone: 'navy',
    },
    {
      label: 'Verified Offers',
      value: stats.verifiedOffers,
      subtext: 'Authenticated by AI & issuers',
      icon: ShieldCheck,
      tone: 'success',
    },
    {
      label: 'Pending Verifications',
      value: stats.pendingVerifications,
      subtext: 'Awaiting Admin review decision',
      icon: Clock,
      tone: 'warning',
    },
    {
      label: 'Fraud Reports',
      value: stats.totalFraudReports,
      subtext: `${stats.openFraudReports} active · ${stats.confirmedFraudReports} confirmed`,
      icon: AlertTriangle,
      tone: 'danger',
    },
  ];
}

/** Line chart of monthly verified offers, pending checks and confirmed fraud. */
function VerificationTrendChart() {
  return (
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
      <div className="h-80">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={ADMIN_ANALYTICS_TREND} margin={TREND_CHART_MARGIN}>
            <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} />
            <XAxis
              dataKey="month"
              tick={CHART_AXIS_TICK}
              tickLine={false}
              stroke={CHART_COLORS.axis}
              padding={{ left: 16, right: 16 }}
            />
            <YAxis allowDecimals={false} tick={CHART_AXIS_TICK} tickLine={false} axisLine={false} />
            <Tooltip contentStyle={CHART_TOOLTIP_STYLE} cursor={TOOLTIP_CURSOR_LINE} />
            <Legend
              verticalAlign="top"
              align="left"
              iconType="plainline"
              formatter={renderLegendLabel}
              itemSorter={null}
              wrapperStyle={LEGEND_WRAPPER_STYLE}
            />
            <Line
              type="monotone"
              dataKey="offersVerified"
              name="Verified offers"
              stroke={CHART_COLORS.blue}
              strokeWidth={2.5}
              dot={TREND_DOTS.blue}
              activeDot={TREND_ACTIVE_DOTS.blue}
            />
            <Line
              type="monotone"
              dataKey="pendingChecks"
              name="Pending checks"
              stroke={CHART_COLORS.warning}
              strokeWidth={2.5}
              dot={TREND_DOTS.warning}
              activeDot={TREND_ACTIVE_DOTS.warning}
            />
            <Line
              type="monotone"
              dataKey="fraudConfirmed"
              name="Confirmed fraud"
              stroke={CHART_COLORS.danger}
              strokeWidth={2.5}
              dot={TREND_DOTS.danger}
              activeDot={TREND_ACTIVE_DOTS.danger}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

/** Bar chart of verified / pending / rejected counts per entity category. */
function VerificationBreakdownChart() {
  return (
    <Card className="lg:col-span-2">
      <Card.Header>
        <div>
          <Card.Title>Verification Breakdown</Card.Title>
          <Card.Description>Current standing across platform entities</Card.Description>
        </div>
        <Badge color="navy" size="sm">Live</Badge>
      </Card.Header>
      <div className="h-80">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={ADMIN_ENTITY_VERIFICATION_CHART}
            margin={BREAKDOWN_CHART_MARGIN}
            barGap={2}
            barCategoryGap="22%"
          >
            <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} />
            <XAxis
              dataKey="category"
              tick={CHART_AXIS_TICK_COMPACT}
              tickLine={false}
              stroke={CHART_COLORS.axis}
              interval={0}
            />
            <YAxis allowDecimals={false} tick={CHART_AXIS_TICK} tickLine={false} axisLine={false} />
            <Tooltip contentStyle={CHART_TOOLTIP_STYLE} cursor={TOOLTIP_CURSOR_BAND} />
            <Legend
              verticalAlign="top"
              align="left"
              iconType="square"
              iconSize={10}
              formatter={renderLegendLabel}
              itemSorter={null}
              wrapperStyle={LEGEND_WRAPPER_STYLE}
            />
            <Bar
              dataKey="verified"
              name="Verified / confirmed"
              fill={CHART_COLORS.success}
              radius={BREAKDOWN_BAR_RADIUS}
            />
            <Bar
              dataKey="pending"
              name="Pending"
              fill={CHART_COLORS.warning}
              radius={BREAKDOWN_BAR_RADIUS}
            />
            <Bar
              dataKey="rejected"
              name="Rejected / dismissed"
              fill={CHART_COLORS.danger}
              radius={BREAKDOWN_BAR_RADIUS}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

/**
 * Centered placeholder shown when an action queue has nothing pending.
 *
 * @param {object} props
 * @param {import('react').ReactNode} props.children - Message text.
 */
function QueueEmptyMessage({ children }) {
  return (
    <p className="rounded-xl bg-gray-50 p-4 text-center text-xs text-gray-500">{children}</p>
  );
}

/**
 * Admin landing dashboard: platform KPIs, verification/fraud charts, and
 * previews of the company approval queue, open fraud cases and audit trail.
 */
export default function AdminOverview() {
  const { stats, companies, fraudReports, auditLogs } = useAdmin();

  const pendingCompanies = companies.filter(
    (c) => c.verificationStatus === 'Pending Approval',
  );
  const openFraudReports = fraudReports.filter(
    (f) => f.status === 'Submitted' || f.status === 'Under Investigation',
  );
  const statCards = buildStatCards(stats);

  return (
    <div className="space-y-6">
      <PageHeader
        gap="gap-4"
        title="Admin Control Center"
        badge={
          <Badge color="navy" dot size="sm">
            Platform Governance
          </Badge>
        }
        description="Monitor platform verification health, approve company registrations, and enforce evidence-backed fraud governance."
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <Button to="/admin/verification-requests" variant="outline" icon={ShieldCheck}>
              Requests ({stats.pendingVerifications})
            </Button>
            <Button to="/admin/fraud-reports" variant="primary" icon={AlertTriangle}>
              Fraud Queue ({stats.openFraudReports})
            </Button>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {statCards.map((card) => (
          <StatCard key={card.label} {...card} subtextClassName="text-gray-500" />
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <VerificationTrendChart />
        <VerificationBreakdownChart />
      </div>

      {/* Action queues + audit preview */}
      <div className="grid gap-6 lg:grid-cols-3">
        <SummaryPanel
          title="Company Approvals"
          description="Registrations requiring verification"
          aside={
            <Badge color={pendingCompanies.length > 0 ? 'warning' : 'success'} size="sm">
              {pendingCompanies.length} Pending
            </Badge>
          }
          linkTo="/admin/companies"
          linkLabel="Review Companies"
        >
          <div className="space-y-3">
            {pendingCompanies.length === 0 ? (
              <QueueEmptyMessage>All company registrations have been reviewed.</QueueEmptyMessage>
            ) : (
              pendingCompanies.slice(0, QUEUE_PREVIEW_LIMIT).map((company) => (
                <SummaryPanel.Item
                  key={company.id}
                  title={company.companyName}
                  subtitle={`${company.domain} · AI Score ${company.aiDomainScore}%`}
                  badge={<Badge color="warning" size="sm">Pending</Badge>}
                />
              ))
            )}
          </div>
        </SummaryPanel>

        <SummaryPanel
          title="Active Fraud Cases"
          description="Evidence review required before action"
          aside={
            <Badge color={openFraudReports.length > 0 ? 'danger' : 'success'} size="sm">
              {openFraudReports.length} Open
            </Badge>
          }
          linkTo="/admin/fraud-reports"
          linkLabel="Investigate Fraud Reports"
        >
          <div className="space-y-3">
            {openFraudReports.length === 0 ? (
              <QueueEmptyMessage>No open fraud investigations right now.</QueueEmptyMessage>
            ) : (
              openFraudReports.slice(0, QUEUE_PREVIEW_LIMIT).map((report) => (
                <SummaryPanel.Item
                  key={report.id}
                  title={report.title}
                  titleClassName="line-clamp-1"
                  subtitle={`${report.id} · ${formatDate(report.submittedAt)}`}
                  badge={
                    <Badge
                      color={report.status === 'Under Investigation' ? 'warning' : 'danger'}
                      size="sm"
                    >
                      {report.status}
                    </Badge>
                  }
                />
              ))
            )}

            <div className="flex items-center gap-2 rounded-xl border border-navy-100 bg-navy-50/70 px-3 py-2 text-xs text-navy-700">
              <Ban className="h-4 w-4 shrink-0 text-navy-600" />
              <span>
                <strong>{stats.activeBlacklist}</strong> confirmed blacklist record(s) active.
              </span>
            </div>
          </div>
        </SummaryPanel>

        <SummaryPanel
          title="Recent Audit Logs"
          description="Latest administrative governance activity"
          aside={<History className="h-4 w-4 text-gray-400" />}
          linkTo="/admin/audit-logs"
          linkLabel="View Full Audit Trail"
          linkVariant="ghost"
        >
          <div className="space-y-3">
            {auditLogs.slice(0, AUDIT_PREVIEW_LIMIT).map((log) => (
              <div key={log.id} className="rounded-xl border border-gray-100 bg-gray-50/80 p-3">
                <div className="flex items-center justify-between gap-2">
                  <Badge color={getSeverityColor(log.severity)} size="sm">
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
        </SummaryPanel>
      </div>
    </div>
  );
}
