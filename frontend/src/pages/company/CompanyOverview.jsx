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
import DataTable from '../../components/common/DataTable';
import PageHeader from '../../components/common/PageHeader';
import StatCard from '../../components/common/StatCard';
import StatusBadge from '../../components/common/StatusBadge';
import SummaryPanel from '../../components/common/SummaryPanel';
import {
  CHART_AXIS_TICK,
  CHART_BAR_RADIUS,
  CHART_COLORS,
  CHART_GRID_DASH,
  CHART_MARGIN,
  CHART_TOOLTIP_STYLE,
} from '../../components/common/chartTheme';
import { useCompany } from '../../context/CompanyContext';
import { formatDate } from '../../utils/helpers';

/** Demo issuance trend shown until the analytics API is wired in. */
const ISSUANCE_DATA = [
  { month: 'Jul', issued: 6, verified: 5 },
  { month: 'Aug', issued: 9, verified: 8 },
  { month: 'Sep', issued: 7, verified: 7 },
  { month: 'Oct', issued: 12, verified: 10 },
  { month: 'Nov', issued: 15, verified: 11 },
];

/** Maximum claims previewed in the "Incoming Verify Requests" panel. */
const CLAIM_PREVIEW_LIMIT = 3;
/** Maximum rows previewed in the "Recently Issued Offers" table. */
const RECENT_OFFERS_LIMIT = 4;

const RECENT_OFFER_COLUMNS = [
  { label: 'Offer ID' },
  { label: 'Candidate' },
  { label: 'Job Role' },
  { label: 'CTC' },
  { label: 'Joining Date' },
  { label: 'Status' },
];

/**
 * Builds the KPI card definitions from the company's offer stats.
 *
 * @param {object} stats - Offer statistics from the company context.
 * @returns {Array<{label: string, value: number, subtext: string, icon: import('react').ComponentType, tone: string}>}
 */
function buildStatCards(stats) {
  return [
    {
      label: 'Total Offers Issued',
      value: stats.totalIssued,
      subtext: 'Official company registry',
      icon: FileCheck2,
      tone: 'navy',
    },
    {
      label: 'Verified Offers',
      value: stats.verified,
      subtext: 'Confirmed authentic',
      icon: ShieldCheck,
      tone: 'success',
    },
    {
      label: 'Pending Offers',
      value: stats.pending,
      subtext: 'Awaiting acceptance / check',
      icon: Clock,
      tone: 'warning',
    },
    {
      label: 'Rejected Offers',
      value: stats.rejected,
      subtext: 'Declined or expired',
      icon: XCircle,
      tone: 'danger',
    },
  ];
}

/**
 * Company landing dashboard: offer KPIs, issuance chart, incoming
 * verification claims and the most recently issued offers.
 */
export default function CompanyOverview() {
  const { profile, offers, claims, stats } = useCompany();

  const pendingClaimsCount = claims.filter((c) => c.status === 'Pending').length;
  const statCards = buildStatCards(stats);

  return (
    <div className="space-y-6">
      <PageHeader
        gap="gap-4"
        title="Company Overview"
        badge={
          <Badge color={profile.approvedByAdmin ? 'success' : 'warning'} dot size="sm">
            {profile.verificationStatus}
          </Badge>
        }
        description={
          <>
            Manage official offer letters issued by <span className="font-medium text-navy-900">{profile.companyName}</span> and verify uploaded letters.
          </>
        }
        actions={
          <div className="flex items-center gap-3">
            <Button to="/company/verify" variant="outline" icon={ShieldCheck}>
              Verify Offers ({pendingClaimsCount})
            </Button>
            <Button to="/company/issue-offer" variant="primary" icon={Upload}>
              Issue Offer
            </Button>
          </div>
        }
      />

      <CompanyVerificationBanner profile={profile} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((card) => (
          <StatCard key={card.label} {...card} />
        ))}
      </div>

      {/* Chart + verification queue summary */}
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
              <BarChart data={ISSUANCE_DATA} margin={CHART_MARGIN}>
                <CartesianGrid strokeDasharray={CHART_GRID_DASH} stroke={CHART_COLORS.grid} />
                <XAxis dataKey="month" tick={CHART_AXIS_TICK} stroke={CHART_COLORS.axis} />
                <YAxis allowDecimals={false} tick={CHART_AXIS_TICK} stroke={CHART_COLORS.axis} />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                <Bar dataKey="issued" name="Issued" fill={CHART_COLORS.navy} radius={CHART_BAR_RADIUS} />
                <Bar dataKey="verified" name="Verified" fill={CHART_COLORS.accent} radius={CHART_BAR_RADIUS} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <SummaryPanel
          className="lg:col-span-2"
          title="Incoming Verify Requests"
          description="Uploaded letters claiming your company"
          aside={
            <Badge color={pendingClaimsCount > 0 ? 'warning' : 'success'} size="sm">
              {pendingClaimsCount} Pending
            </Badge>
          }
          linkTo="/company/verify"
          linkLabel="Open Offer Verifier"
        >
          <div className="space-y-3">
            {claims.slice(0, CLAIM_PREVIEW_LIMIT).map((claim) => (
              <SummaryPanel.Item
                key={claim.claimId}
                title={claim.candidateName}
                subtitle={`${claim.uploadedOfferId} · ${claim.jobRole}`}
                subtitleClassName="font-mono"
                badge={<StatusBadge status={claim.status} dot={false} />}
              />
            ))}
          </div>
        </SummaryPanel>
      </div>

      {/* Recent issued offers */}
      <Card padding="p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 p-6 pb-4">
          <div className="flex items-center gap-2.5">
            <Building2 className="h-5 w-5 text-navy-700" />
            <div>
              <Card.Title>Recently Issued Offers</Card.Title>
              <Card.Description>Latest records in your official offer registry</Card.Description>
            </div>
          </div>
          <Button to="/company/offers" variant="ghost" size="sm" iconRight={ArrowRight}>
            Manage All Offers
          </Button>
        </div>

        <DataTable columns={RECENT_OFFER_COLUMNS} embedded>
          {offers.slice(0, RECENT_OFFERS_LIMIT).map((offer) => (
            <DataTable.Row key={offer.id}>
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
                <StatusBadge status={offer.status} />
              </td>
            </DataTable.Row>
          ))}
        </DataTable>
      </Card>
    </div>
  );
}
