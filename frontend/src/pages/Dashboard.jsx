import {
  FileCheck2,
  ShieldCheck,
  AlertTriangle,
  TrendingUp,
  ArrowUpRight,
  ArrowDownRight,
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
import Card from '../components/Card';
import Badge from '../components/Badge';
import Button from '../components/Button';
import { useAuth } from '../context/AuthContext';
import { getRoleLabel } from '../utils/roles';

/* ── Placeholder data ── */
const stats = [
  {
    label: 'Total Offers',
    value: '1,284',
    change: '+12.5%',
    up: true,
    icon: FileCheck2,
    color: 'navy',
  },
  {
    label: 'Verified',
    value: '1,043',
    change: '+8.2%',
    up: true,
    icon: ShieldCheck,
    color: 'success',
  },
  {
    label: 'Flagged',
    value: '38',
    change: '-3.1%',
    up: false,
    icon: AlertTriangle,
    color: 'warning',
  },
  {
    label: 'Trust Score',
    value: '94.6%',
    change: '+1.4%',
    up: true,
    icon: TrendingUp,
    color: 'accent',
  },
];

const chartData = [
  { name: 'Jan', verified: 65, flagged: 4 },
  { name: 'Feb', verified: 78, flagged: 3 },
  { name: 'Mar', verified: 90, flagged: 7 },
  { name: 'Apr', verified: 81, flagged: 2 },
  { name: 'May', verified: 95, flagged: 5 },
  { name: 'Jun', verified: 110, flagged: 3 },
  { name: 'Jul', verified: 102, flagged: 6 },
];

const recentOffers = [
  { id: 'OT-1024', candidate: 'Priya Sharma', role: 'Senior Engineer', status: 'Verified', date: '2026-11-28' },
  { id: 'OT-1023', candidate: 'Rahul Mehta', role: 'Product Manager', status: 'Pending', date: '2026-11-27' },
  { id: 'OT-1022', candidate: 'Anita Desai', role: 'Data Analyst', status: 'Flagged', date: '2026-11-26' },
  { id: 'OT-1021', candidate: 'Vikram Patel', role: 'DevOps Lead', status: 'Verified', date: '2026-11-25' },
  { id: 'OT-1020', candidate: 'Sneha Gupta', role: 'UX Designer', status: 'Verified', date: '2026-11-24' },
];

const statusBadge = {
  Verified: 'success',
  Pending: 'warning',
  Flagged: 'danger',
};

const iconStyles = {
  navy: { bg: 'bg-navy-50', text: 'text-navy-600' },
  success: { bg: 'bg-success-50', text: 'text-success-500' },
  warning: { bg: 'bg-warning-50', text: 'text-warning-500' },
  accent: { bg: 'bg-accent-50', text: 'text-accent-500' },
};

export default function Dashboard() {
  const { user } = useAuth();
  const roleLabel = getRoleLabel(user?.role);

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-navy-900">{roleLabel} Dashboard</h1>
            <Badge color="accent" size="sm">{roleLabel}</Badge>
          </div>
          <p className="mt-1 text-sm text-gray-500">
            Welcome back{user?.name ? `, ${user.name}` : ''} — here&apos;s an overview of your offer verification pipeline.
          </p>
        </div>
      </div>

      {/* Stats grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map(({ label, value, change, up, icon: Icon, color }) => {
          const style = iconStyles[color] || iconStyles.navy;
          return (
            <Card key={label} hover>
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-500">{label}</p>
                  <p className="mt-1 text-2xl font-bold text-navy-900">{value}</p>
                </div>
                <div className={`rounded-xl p-2.5 ${style.bg}`}>
                  <Icon className={`h-5 w-5 ${style.text}`} />
                </div>
              </div>
              <div className="mt-3 flex items-center gap-1 text-sm">
                {up ? (
                  <ArrowUpRight className="h-4 w-4 text-success-500" />
                ) : (
                  <ArrowDownRight className="h-4 w-4 text-danger-500" />
                )}
                <span className={up ? 'text-success-600' : 'text-danger-600'}>{change}</span>
                <span className="text-gray-400">vs last month</span>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Chart + recent offers */}
      <div className="grid gap-6 lg:grid-cols-5">
        {/* Chart */}
        <Card className="lg:col-span-3">
          <Card.Header>
            <Card.Title>Verification Trend</Card.Title>
            <Badge color="accent" size="sm">Last 7 months</Badge>
          </Card.Header>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="gradVerified" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#1e3a5f" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="#1e3a5f" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} stroke="#9ca3af" />
                <YAxis tick={{ fontSize: 12 }} stroke="#9ca3af" />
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
                  stroke="#1e3a5f"
                  strokeWidth={2}
                  fill="url(#gradVerified)"
                />
                <Area
                  type="monotone"
                  dataKey="flagged"
                  stroke="#fa5252"
                  strokeWidth={2}
                  fill="transparent"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Recent offers table */}
        <Card className="lg:col-span-2" padding="p-0">
          <div className="flex items-center justify-between p-6 pb-4">
            <Card.Title>Recent Offers</Card.Title>
            <Button variant="ghost" size="sm">
              View all
            </Button>
          </div>
          <div className="divide-y divide-gray-100">
            {recentOffers.map((offer) => (
              <div
                key={offer.id}
                className="flex items-center justify-between px-6 py-3 transition-colors hover:bg-gray-50"
              >
                <div>
                  <p className="text-sm font-medium text-navy-900">
                    {offer.candidate}
                  </p>
                  <p className="text-xs text-gray-400">
                    {offer.role} · {offer.id}
                  </p>
                </div>
                <Badge color={statusBadge[offer.status]} dot size="sm">
                  {offer.status}
                </Badge>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
