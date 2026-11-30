import { useState } from 'react';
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
import DataTable from '../../components/common/DataTable';
import { MASKED_PLACEHOLDER } from '../../components/common/MaskedValue';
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
import { useAuth } from '../../context/AuthContext';
import { useCandidate } from '../../context/CandidateContext';
import { formatDate } from '../../utils/helpers';

/** Demo verification activity shown until the analytics API is wired in. */
const ACTIVITY_DATA = [
  { month: 'Jul', verified: 1, pending: 0 },
  { month: 'Aug', verified: 0, pending: 1 },
  { month: 'Sep', verified: 1, pending: 0 },
  { month: 'Oct', verified: 1, pending: 0 },
  { month: 'Nov', verified: 3, pending: 1 },
];

/** Maximum consent requests previewed on the overview. */
const CONSENT_PREVIEW_LIMIT = 2;
/** Maximum offers previewed in the "Recent Offers" table. */
const RECENT_OFFERS_LIMIT = 4;

const RECENT_OFFER_COLUMNS = [
  { label: 'Company' },
  { label: 'Job Role' },
  { label: 'CTC' },
  { label: 'Upload Date' },
  { label: 'Status' },
  { label: 'Action', align: 'right' },
];

/**
 * Builds the KPI card definitions from the candidate's offer stats.
 *
 * @param {object} stats - Offer statistics from the candidate context.
 * @returns {Array<{label: string, value: number, subtext: string, icon: import('react').ComponentType, tone: string}>}
 */
function buildStatCards(stats) {
  return [
    {
      label: 'Total Offers',
      value: stats.total,
      subtext: 'Uploaded documents',
      icon: FileCheck2,
      tone: 'navy',
    },
    {
      label: 'Verified Offers',
      value: stats.verified,
      subtext: 'Passed AI checks',
      icon: ShieldCheck,
      tone: 'success',
    },
    {
      label: 'Pending Offers',
      value: stats.pending,
      subtext: 'Awaiting review',
      icon: Clock,
      tone: 'warning',
    },
    {
      label: 'Rejected Offers',
      value: stats.rejected,
      subtext: 'Flagged as fraudulent',
      icon: XCircle,
      tone: 'danger',
    },
  ];
}

/**
 * Candidate landing dashboard: offer KPIs, verification activity chart,
 * pending HR consent requests and a privacy-masked list of recent offers.
 */
export default function CandidateOverview() {
  const { user } = useAuth();
  const { offers, consents, stats } = useCandidate();
  const [selectedOffer, setSelectedOffer] = useState(null);
  const [showCtc, setShowCtc] = useState(false);

  const pendingConsents = consents.filter((c) => c.status === 'Pending');
  const statCards = buildStatCards(stats);

  return (
    <div className="space-y-6">
      <PageHeader
        gap="gap-4"
        title="Candidate Overview"
        badge={<Badge color="accent" size="sm">Verified Account</Badge>}
        description={`Welcome back, ${user?.name || 'Candidate'}. Manage your offer verifications and salary privacy.`}
        actions={
          <div className="flex items-center gap-3">
            <Button to="/candidate/consent" variant="outline" icon={LockKeyhole}>
              Consent ({pendingConsents.length})
            </Button>
            <Button to="/candidate/upload" variant="primary" icon={Upload}>
              Upload Offer
            </Button>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((card) => (
          <StatCard key={card.label} {...card} />
        ))}
      </div>

      {/* Chart + pending consent requests */}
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
              <BarChart data={ACTIVITY_DATA} margin={CHART_MARGIN}>
                <CartesianGrid strokeDasharray={CHART_GRID_DASH} stroke={CHART_COLORS.grid} />
                <XAxis dataKey="month" tick={CHART_AXIS_TICK} stroke={CHART_COLORS.axis} />
                <YAxis allowDecimals={false} tick={CHART_AXIS_TICK} stroke={CHART_COLORS.axis} />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                <Bar dataKey="verified" name="Verified" fill={CHART_COLORS.navy} radius={CHART_BAR_RADIUS} />
                <Bar dataKey="pending" name="Pending" fill={CHART_COLORS.accent} radius={CHART_BAR_RADIUS} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <SummaryPanel
          className="lg:col-span-2"
          title="Consent Requests"
          description="HR salary access requests"
          aside={
            <Badge color={pendingConsents.length > 0 ? 'warning' : 'success'} size="sm">
              {pendingConsents.length} Pending
            </Badge>
          }
          linkTo="/candidate/consent"
          linkLabel="Manage Compensation Consent"
        >
          {pendingConsents.length === 0 ? (
            <div className="rounded-xl bg-gray-50 p-6 text-center text-sm text-gray-500">
              No pending HR permission requests. Your compensation data remains private.
            </div>
          ) : (
            <div className="space-y-3">
              {pendingConsents.slice(0, CONSENT_PREVIEW_LIMIT).map((req) => (
                <SummaryPanel.Item
                  key={req.id}
                  title={req.companyName}
                  subtitle={`${req.hrName} · ${req.requestedScope}`}
                  badge={<Badge color="warning" size="sm">Pending</Badge>}
                />
              ))}
            </div>
          )}
        </SummaryPanel>
      </div>

      {/* Recent offers preview */}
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
            <Button to="/candidate/offers" variant="ghost" size="sm" iconRight={ArrowRight}>
              View All
            </Button>
          </div>
        </div>

        <DataTable columns={RECENT_OFFER_COLUMNS} embedded>
          {offers.slice(0, RECENT_OFFERS_LIMIT).map((offer) => (
            <DataTable.Row key={offer.id}>
              <td className="px-6 py-3.5 font-medium text-navy-900">{offer.companyName}</td>
              <td className="px-6 py-3.5 text-gray-600">{offer.jobRole}</td>
              <td className="px-6 py-3.5 font-mono text-gray-700">
                {showCtc ? offer.ctc : MASKED_PLACEHOLDER}
              </td>
              <td className="px-6 py-3.5 text-gray-500">{formatDate(offer.uploadDate)}</td>
              <td className="px-6 py-3.5">
                <StatusBadge status={offer.status} />
              </td>
              <td className="px-6 py-3.5 text-right">
                <Button variant="ghost" size="sm" onClick={() => setSelectedOffer(offer)}>
                  View Details
                </Button>
              </td>
            </DataTable.Row>
          ))}
        </DataTable>
      </Card>

      <OfferDetailsModal
        offer={selectedOffer}
        consents={consents}
        onClose={() => setSelectedOffer(null)}
      />
    </div>
  );
}
