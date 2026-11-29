import { useState, useMemo } from 'react';
import {
  Search,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  FileText,
  Building2,
  FileCheck2,
} from 'lucide-react';
import Card from '../../components/Card';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import { useAdmin } from '../../context/AdminContext';
import { formatDate } from '../../utils/helpers';

const STATUS_FILTERS = ['All', 'Pending', 'Approved', 'Rejected'];
const TYPE_FILTERS = ['All Types', 'Company Registration', 'Offer Verification'];

const statusBadge = {
  Pending: 'warning',
  Approved: 'success',
  Rejected: 'danger',
};

export default function VerificationRequests() {
  const { verificationRequests, resolveVerificationRequest } = useAdmin();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState('All Types');
  const [notesById, setNotesById] = useState({});
  const [toast, setToast] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return verificationRequests.filter((r) => {
      const matchesStatus = statusFilter === 'All' || r.status === statusFilter;
      const matchesType = typeFilter === 'All Types' || r.type === typeFilter;
      const matchesQuery =
        !q ||
        r.id.toLowerCase().includes(q) ||
        r.entityName.toLowerCase().includes(q) ||
        r.submittedBy.toLowerCase().includes(q) ||
        r.detail.toLowerCase().includes(q);
      return matchesStatus && matchesType && matchesQuery;
    });
  }, [verificationRequests, query, statusFilter, typeFilter]);

  const handleDecision = async (req, decision) => {
    const note = notesById[req.id] || '';
    await resolveVerificationRequest(req.id, decision, note);
    setToast(
      `Verification request ${req.id} (${req.entityName}) marked ${decision}.`,
    );
    setTimeout(() => setToast(''), 3500);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Verification Requests</h1>
        <p className="mt-1 text-sm text-gray-500">
          Process pending company onboarding packets and AI-escalated offer letter reviews.
        </p>
      </div>

      {toast && (
        <div className="flex items-center gap-2 rounded-xl border border-success-200 bg-success-50 px-4 py-3 text-sm font-medium text-success-600">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {toast}
        </div>
      )}

      {/* Search & Filter Controls */}
      <Card padding="p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search request ID, company, or offer…"
              className="w-full rounded-xl border border-gray-200 bg-gray-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-navy-300 focus:bg-white focus:ring-2 focus:ring-navy-100"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-navy-800 outline-none focus:border-navy-300"
            >
              {TYPE_FILTERS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>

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
        </div>
      </Card>

      {/* Requests Queue */}
      <div className="space-y-4">
        {filtered.length === 0 ? (
          <Card className="py-12 text-center">
            <ShieldCheck className="mx-auto h-8 w-8 text-gray-300" />
            <p className="mt-2 text-sm font-medium text-gray-600">
              No verification requests match your filters
            </p>
          </Card>
        ) : (
          filtered.map((req) => (
            <Card key={req.id} hover>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex-1 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-navy-700">
                      {req.id}
                    </span>
                    <Badge
                      color={req.type === 'Company Registration' ? 'navy' : 'accent'}
                      size="sm"
                    >
                      {req.type === 'Company Registration' ? (
                        <Building2 className="h-3 w-3" />
                      ) : (
                        <FileCheck2 className="h-3 w-3" />
                      )}
                      {req.type}
                    </Badge>
                    <Badge color={statusBadge[req.status] || 'gray'} dot size="sm">
                      {req.status}
                    </Badge>
                  </div>

                  <div>
                    <h3 className="text-base font-bold text-navy-900">{req.entityName}</h3>
                    <p className="text-xs text-gray-600">{req.detail}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-gray-500">
                    <span>
                      Submitted by: <strong className="text-gray-700">{req.submittedBy}</strong>
                    </span>
                    <span>
                      AI Trust Score:{' '}
                      <strong
                        className={
                          req.aiScore >= 85
                            ? 'text-success-600'
                            : req.aiScore >= 65
                              ? 'text-warning-600'
                              : 'text-danger-600'
                        }
                      >
                        {req.aiScore}%
                      </strong>
                    </span>
                    <span>Date: {formatDate(req.submittedAt)}</span>
                  </div>

                  {/* Submitted Artifacts */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {req.artifacts.map((art) => (
                      <span
                        key={art}
                        className="inline-flex items-center gap-1 rounded-lg bg-gray-100 px-2.5 py-1 text-[11px] font-medium text-gray-700"
                      >
                        <FileText className="h-3 w-3 text-navy-600" />
                        {art}
                      </span>
                    ))}
                  </div>

                  {req.adminNote && (
                    <p className="rounded-xl bg-gray-50 px-3 py-2 text-xs text-gray-600">
                      <span className="font-semibold text-navy-800">Admin Note:</span>{' '}
                      {req.adminNote}
                    </p>
                  )}
                </div>

                {/* Review Controls */}
                <div className="flex flex-col gap-2.5 lg:w-72 shrink-0">
                  <input
                    type="text"
                    placeholder="Admin review note (optional)…"
                    value={notesById[req.id] ?? req.adminNote ?? ''}
                    onChange={(e) =>
                      setNotesById((prev) => ({ ...prev, [req.id]: e.target.value }))
                    }
                    className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs outline-none focus:border-navy-400 focus:bg-white"
                  />
                  <div className="flex gap-2">
                    <Button
                      variant="primary"
                      size="sm"
                      icon={CheckCircle2}
                      className="flex-1"
                      disabled={req.status === 'Approved'}
                      onClick={() => handleDecision(req, 'Approved')}
                    >
                      Approve
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      icon={XCircle}
                      className="flex-1"
                      disabled={req.status === 'Rejected'}
                      onClick={() => handleDecision(req, 'Rejected')}
                    >
                      Reject
                    </Button>
                  </div>
                </div>
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
