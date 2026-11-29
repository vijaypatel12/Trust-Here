import { useState, useMemo } from 'react';
import {
  Search,
  Building2,
  CheckCircle2,
  XCircle,
  Globe,
  Mail,
  FileText,
  Eye,
  X,
  Clock,
} from 'lucide-react';
import Card from '../../components/Card';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import { useAdmin } from '../../context/AdminContext';
import { formatDate } from '../../utils/helpers';

const STATUS_FILTERS = ['All', 'Pending Approval', 'Verified', 'Rejected'];

const statusBadge = {
  Verified: 'success',
  'Pending Approval': 'warning',
  Rejected: 'danger',
};

export default function ManageCompanies() {
  const { companies, reviewCompanyVerification } = useAdmin();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [selectedId, setSelectedId] = useState(null);
  const [reviewNote, setReviewNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState('');

  const selectedCompany = companies.find((c) => c.id === selectedId) || null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return companies.filter((c) => {
      const matchesStatus =
        statusFilter === 'All' || c.verificationStatus === statusFilter;
      const matchesQuery =
        !q ||
        c.id.toLowerCase().includes(q) ||
        c.companyName.toLowerCase().includes(q) ||
        c.officialEmail.toLowerCase().includes(q) ||
        c.domain.toLowerCase().includes(q) ||
        c.registrationNumber.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [companies, query, statusFilter]);

  const handleDecision = async (decision) => {
    if (!selectedCompany) return;
    setSubmitting(true);
    try {
      await reviewCompanyVerification(selectedCompany.id, decision, reviewNote);
      setToast(
        `${selectedCompany.companyName} verification status set to "${decision}" and recorded in Audit Logs.`,
      );
      setSelectedId(null);
      setReviewNote('');
      setTimeout(() => setToast(''), 4000);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Manage Companies</h1>
          <p className="mt-1 text-sm text-gray-500">
            Review company registration packets, validate CIN/domain checks, and approve or reject verification status.
          </p>
        </div>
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
              placeholder="Search company name, domain, email, or CIN…"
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

      {/* Companies Table */}
      <Card padding="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-200 bg-gray-50 text-xs font-semibold uppercase tracking-wider text-gray-500">
              <tr>
                <th className="px-6 py-3.5">Organization</th>
                <th className="px-6 py-3.5">Domain &amp; Contact</th>
                <th className="px-6 py-3.5">Registration / CIN</th>
                <th className="px-6 py-3.5">AI Score</th>
                <th className="px-6 py-3.5">Offers Issued</th>
                <th className="px-6 py-3.5">Verification</th>
                <th className="px-6 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center">
                    <Building2 className="mx-auto h-8 w-8 text-gray-300" />
                    <p className="mt-2 text-sm font-medium text-gray-600">
                      No companies match your search criteria
                    </p>
                  </td>
                </tr>
              ) : (
                filtered.map((company) => (
                  <tr key={company.id} className="transition-colors hover:bg-gray-50/80">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-navy-600">
                          {company.id}
                        </span>
                      </div>
                      <p className="font-semibold text-navy-900">{company.companyName}</p>
                      <p className="text-xs text-gray-400">
                        {company.industry} · {company.headquarters}
                      </p>
                    </td>
                    <td className="px-6 py-4 text-xs">
                      <p className="font-medium text-navy-800">{company.domain}</p>
                      <p className="text-gray-500">{company.officialEmail}</p>
                    </td>
                    <td className="px-6 py-4">
                      <p className="font-mono text-xs font-medium text-gray-700">
                        {company.registrationNumber}
                      </p>
                      <p className="text-[11px] text-gray-400">
                        Submitted {formatDate(company.submittedAt)}
                      </p>
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`text-sm font-bold ${
                          company.aiDomainScore >= 85
                            ? 'text-success-600'
                            : company.aiDomainScore >= 65
                              ? 'text-warning-600'
                              : 'text-danger-600'
                        }`}
                      >
                        {company.aiDomainScore}%
                      </span>
                    </td>
                    <td className="px-6 py-4 text-xs text-gray-600">
                      <span className="font-semibold text-navy-900">
                        {company.offersIssued}
                      </span>{' '}
                      issued ({company.verifiedOffers} verified)
                    </td>
                    <td className="px-6 py-4">
                      <Badge
                        color={statusBadge[company.verificationStatus] || 'gray'}
                        dot
                        size="sm"
                      >
                        {company.verificationStatus}
                      </Badge>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <Button
                        variant={
                          company.verificationStatus === 'Pending Approval'
                            ? 'primary'
                            : 'outline'
                        }
                        size="sm"
                        icon={Eye}
                        onClick={() => {
                          setSelectedId(company.id);
                          setReviewNote(company.reviewNote || '');
                        }}
                      >
                        {company.verificationStatus === 'Pending Approval'
                          ? 'Review'
                          : 'Inspect'}
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Company Review & Approval Modal */}
      {selectedCompany && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/50 p-4 backdrop-blur-sm"
          onClick={() => setSelectedId(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-gray-200 bg-white p-6 shadow-elevated"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-gray-100 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-navy-600">
                    {selectedCompany.id}
                  </span>
                  <Badge
                    color={statusBadge[selectedCompany.verificationStatus] || 'gray'}
                    dot
                    size="sm"
                  >
                    {selectedCompany.verificationStatus}
                  </Badge>
                </div>
                <h3 className="mt-1 text-lg font-bold text-navy-900">
                  {selectedCompany.companyName}
                </h3>
                <p className="text-xs text-gray-500">
                  {selectedCompany.industry} · {selectedCompany.headquarters}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Registration Packet Details */}
            <div className="mt-4 grid gap-3 rounded-xl border border-gray-100 bg-gray-50 p-4 text-xs sm:grid-cols-2">
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-navy-600 shrink-0" />
                <div>
                  <p className="text-gray-400">Official Email</p>
                  <p className="font-medium text-navy-900">{selectedCompany.officialEmail}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-navy-600 shrink-0" />
                <div>
                  <p className="text-gray-400">Website &amp; Domain</p>
                  <p className="font-medium text-navy-900">{selectedCompany.website}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-navy-600 shrink-0" />
                <div>
                  <p className="text-gray-400">Registration / CIN</p>
                  <p className="font-mono font-semibold text-navy-900">
                    {selectedCompany.registrationNumber}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-navy-600 shrink-0" />
                <div>
                  <p className="text-gray-400">Submitted / AI Score</p>
                  <p className="font-semibold text-navy-900">
                    {formatDate(selectedCompany.submittedAt)} · {selectedCompany.aiDomainScore}%
                  </p>
                </div>
              </div>
            </div>

            {/* Verification Checklist */}
            <div className="mt-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-500">
                Verification Packet Checks
              </p>
              <div className="space-y-2">
                {selectedCompany.checklist.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between rounded-xl border border-gray-100 px-3.5 py-2.5 text-xs"
                  >
                    <span className="font-medium text-navy-900">{item.label}</span>
                    {item.completed ? (
                      <Badge color="success" size="sm">Passed</Badge>
                    ) : (
                      <Badge color="warning" size="sm">Incomplete</Badge>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Admin Decision Note */}
            <div className="mt-4">
              <label className="mb-1 block text-xs font-medium text-gray-700">
                Admin Verification Review Note
              </label>
              <textarea
                rows={3}
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                placeholder="Document CIN match, domain ownership validation, or rejection reason…"
                className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm outline-none focus:border-navy-400 focus:ring-2 focus:ring-navy-100"
              />
            </div>

            {/* Approval / Rejection Controls */}
            <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
              {selectedCompany.verificationStatus !== 'Pending Approval' && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={submitting}
                  onClick={() => handleDecision('Pending Approval')}
                >
                  Re-open as Pending
                </Button>
              )}
              <Button
                variant="danger"
                size="sm"
                icon={XCircle}
                disabled={submitting || selectedCompany.verificationStatus === 'Rejected'}
                onClick={() => handleDecision('Rejected')}
              >
                Reject Verification
              </Button>
              <Button
                variant="primary"
                size="sm"
                icon={CheckCircle2}
                disabled={submitting || selectedCompany.verificationStatus === 'Verified'}
                onClick={() => handleDecision('Verified')}
              >
                Approve &amp; Verify Company
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
