import { useState, useMemo } from 'react';
import {
  Search,
  UserCheck,
  Eye,
  X,
  ShieldAlert,
  CheckCircle2,
} from 'lucide-react';
import Card from '../../components/Card';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import { useAdmin } from '../../context/AdminContext';
import { formatDate } from '../../utils/helpers';

const STATUS_FILTERS = ['All', 'Active', 'Pending Review', 'Suspended', 'Blacklisted'];

const statusBadge = {
  Active: 'success',
  'Pending Review': 'warning',
  Suspended: 'danger',
  Blacklisted: 'danger',
};

export default function ManageHR() {
  const { hrUsers, updateHRStatus } = useAdmin();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [selectedId, setSelectedId] = useState(null);
  const [reason, setReason] = useState('');
  const [toast, setToast] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const selectedHR = hrUsers.find((h) => h.id === selectedId) || null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return hrUsers.filter((h) => {
      const matchesStatus = statusFilter === 'All' || h.accountStatus === statusFilter;
      const matchesQuery =
        !q ||
        h.id.toLowerCase().includes(q) ||
        h.name.toLowerCase().includes(q) ||
        h.email.toLowerCase().includes(q) ||
        h.company.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [hrUsers, query, statusFilter]);

  const handleStatusChange = async (newStatus) => {
    if (!selectedHR) return;
    setErrorMsg('');
    try {
      await updateHRStatus(selectedHR.id, newStatus, reason);
      setToast(`${selectedHR.name} HR account status updated to ${newStatus}.`);
      setReason('');
      setSelectedId(null);
      setTimeout(() => setToast(''), 3500);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Manage HR Professionals</h1>
        <p className="mt-1 text-sm text-gray-500">
          Oversee recruiter accounts, consent audit metrics, and compliance standing across organizations.
        </p>
      </div>

      {toast && (
        <div className="flex items-center gap-2 rounded-xl border border-success-200 bg-success-50 px-4 py-3 text-sm font-medium text-success-600">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {toast}
        </div>
      )}

      {/* Search & Filters */}
      <Card padding="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search HR name, email, or company…"
              className="w-full rounded-xl border border-gray-200 bg-gray-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-navy-300 focus:bg-white focus:ring-2 focus:ring-navy-100"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setStatusFilter(f)}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                  statusFilter === f
                    ? 'bg-navy-700 text-white'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {/* HR Table */}
      <Card padding="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-200 bg-gray-50 text-xs font-semibold uppercase tracking-wider text-gray-500">
              <tr>
                <th className="px-6 py-3.5">ID</th>
                <th className="px-6 py-3.5">HR Professional</th>
                <th className="px-6 py-3.5">Organization</th>
                <th className="px-6 py-3.5">Verification Activity</th>
                <th className="px-6 py-3.5">Status</th>
                <th className="px-6 py-3.5">Joined</th>
                <th className="px-6 py-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center">
                    <UserCheck className="mx-auto h-8 w-8 text-gray-300" />
                    <p className="mt-2 text-sm font-medium text-gray-600">
                      No HR accounts match your filters
                    </p>
                  </td>
                </tr>
              ) : (
                filtered.map((hr) => (
                  <tr key={hr.id} className="transition-colors hover:bg-gray-50/80">
                    <td className="px-6 py-4 font-mono text-xs font-semibold text-navy-700">
                      {hr.id}
                    </td>
                    <td className="px-6 py-4">
                      <p className="font-semibold text-navy-900">{hr.name}</p>
                      <p className="text-xs text-gray-500">{hr.email}</p>
                    </td>
                    <td className="px-6 py-4">
                      <p className="text-gray-800">{hr.company}</p>
                      <p className="text-xs text-gray-400">{hr.designation}</p>
                    </td>
                    <td className="px-6 py-4 text-xs text-gray-600">
                      <p>{hr.verificationsReviewed} offers reviewed</p>
                      <p className="text-gray-400">
                        {hr.consentRequestsSent} consents · {hr.fraudEscalations} alerts
                      </p>
                    </td>
                    <td className="px-6 py-4">
                      <Badge color={statusBadge[hr.accountStatus] || 'gray'} dot size="sm">
                        {hr.accountStatus}
                      </Badge>
                    </td>
                    <td className="px-6 py-4 text-xs text-gray-500">
                      {formatDate(hr.joinedAt)}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        icon={Eye}
                        onClick={() => {
                          setSelectedId(hr.id);
                          setReason('');
                          setErrorMsg('');
                        }}
                      >
                        Manage
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* HR Account Modal */}
      {selectedHR && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/50 p-4 backdrop-blur-sm"
          onClick={() => setSelectedId(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-6 shadow-elevated"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-gray-100 pb-4">
              <div>
                <p className="font-mono text-xs font-semibold text-navy-600">{selectedHR.id}</p>
                <h3 className="text-lg font-bold text-navy-900">{selectedHR.name}</h3>
                <p className="text-xs text-gray-500">{selectedHR.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-500">Organization</span>
                <span className="font-medium text-navy-900">{selectedHR.company}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Designation</span>
                <span className="text-gray-700">{selectedHR.designation}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Verifications Reviewed</span>
                <span className="font-semibold text-navy-900">
                  {selectedHR.verificationsReviewed}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Consent Requests Sent</span>
                <span className="text-gray-700">{selectedHR.consentRequestsSent}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Account Status</span>
                <Badge color={statusBadge[selectedHR.accountStatus] || 'gray'} dot size="sm">
                  {selectedHR.accountStatus}
                </Badge>
              </div>
            </div>

            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-warning-200 bg-warning-50 p-3 text-xs text-warning-600">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                HR professionals cannot be blacklisted based on unverified allegations. Confirmed evidence via Fraud Reports is required.
              </span>
            </div>

            {errorMsg && (
              <div className="mt-3 rounded-xl border border-danger-200 bg-danger-50 p-3 text-xs font-medium text-danger-600">
                {errorMsg}
              </div>
            )}

            <div className="mt-4">
              <label className="mb-1 block text-xs font-medium text-gray-700">
                Audit Reason / Governance Note
              </label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Document reason for HR status change…"
                className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-sm outline-none focus:border-navy-400 focus:ring-2 focus:ring-navy-100"
              />
            </div>

            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <Button
                variant="primary"
                size="sm"
                disabled={selectedHR.accountStatus === 'Active'}
                onClick={() => handleStatusChange('Active')}
              >
                Approve / Activate
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={selectedHR.accountStatus === 'Pending Review'}
                onClick={() => handleStatusChange('Pending Review')}
              >
                Flag for Review
              </Button>
              <Button
                variant="danger"
                size="sm"
                disabled={selectedHR.accountStatus === 'Suspended'}
                onClick={() => handleStatusChange('Suspended')}
              >
                Suspend Account
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
