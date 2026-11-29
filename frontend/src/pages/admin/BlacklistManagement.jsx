import { useState, useMemo } from 'react';
import {
  Search,
  Ban,
  ShieldAlert,
  CheckCircle2,
  Plus,
  Clock,
  FileCheck2,
  X,
  Scale,
} from 'lucide-react';
import Card from '../../components/Card';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import { useAdmin } from '../../context/AdminContext';
import { formatDate } from '../../utils/helpers';

const APPEAL_FILTERS = [
  'All',
  'No Appeal',
  'Under Appeal Review',
  'Appeal Denied',
  'Reinstated / Removed',
];

const appealBadge = {
  'No Appeal': 'gray',
  'Under Appeal Review': 'warning',
  'Appeal Denied': 'danger',
  'Reinstated / Removed': 'success',
};

export default function BlacklistManagement() {
  const {
    blacklist,
    fraudReports,
    blacklistFromFraudReport,
    updateBlacklistAppeal,
    appendBlacklistInvestigationNote,
  } = useAdmin();

  const [query, setQuery] = useState('');
  const [appealFilter, setAppealFilter] = useState('All');
  const [selectedId, setSelectedId] = useState(null);
  const [addOpen, setAddOpen] = useState(false);

  // Add confirmed blacklist modal state
  const [selectedReportId, setSelectedReportId] = useState('');
  const [entityName, setEntityName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [confirmedReason, setConfirmedReason] = useState('');
  const [formError, setFormError] = useState('');

  // Appeal & history modal state
  const [appealStatusInput, setAppealStatusInput] = useState('Under Appeal Review');
  const [appealNoteInput, setAppealNoteInput] = useState('');
  const [historyNoteInput, setHistoryNoteInput] = useState('');
  const [toast, setToast] = useState('');

  const selectedEntry = blacklist.find((b) => b.id === selectedId) || null;

  // Strictly only Confirmed Fraud cases with verified evidence that are not yet blacklisted
  const eligibleFraudCases = useMemo(
    () =>
      fraudReports.filter(
        (r) =>
          !r.blacklisted &&
          r.status === 'Confirmed Fraud' &&
          r.evidenceReviewed &&
          r.evidence.some((e) => e.verified),
      ),
    [fraudReports],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return blacklist.filter((item) => {
      const matchesAppeal =
        appealFilter === 'All' || item.appealStatus === appealFilter;
      const matchesQuery =
        !q ||
        item.id.toLowerCase().includes(q) ||
        item.entityName.toLowerCase().includes(q) ||
        item.identifier.toLowerCase().includes(q) ||
        item.fraudReportId.toLowerCase().includes(q) ||
        item.reason.toLowerCase().includes(q);
      return matchesAppeal && matchesQuery;
    });
  }, [blacklist, query, appealFilter]);

  const openManageModal = (entry) => {
    setSelectedId(entry.id);
    setAppealStatusInput(entry.appealStatus);
    setAppealNoteInput(entry.appealNote || '');
    setHistoryNoteInput('');
  };

  const openAddModal = () => {
    setFormError('');
    const first = eligibleFraudCases[0];
    setSelectedReportId(first?.id || '');
    setEntityName(first?.reportedEntity || '');
    setIdentifier(first?.reportedEntity || '');
    setConfirmedReason('');
    setAddOpen(true);
  };

  const handleSelectEligibleCase = (reportId) => {
    setSelectedReportId(reportId);
    const chosen = eligibleFraudCases.find((r) => r.id === reportId);
    if (chosen) {
      setEntityName(chosen.reportedEntity);
      setIdentifier(chosen.reportedEntity);
    }
  };

  const handleCommitNewBlacklist = async (e) => {
    e.preventDefault();
    setFormError('');
    try {
      const chosen = fraudReports.find((r) => r.id === selectedReportId);
      const saved = await blacklistFromFraudReport(selectedReportId, {
        reason: confirmedReason,
        entityName,
        entityType: chosen?.entityType || 'Company / Agency',
        identifier,
      });
      setToast(`${saved.entityName} committed to Blacklist (${saved.id}) with verified evidence.`);
      setAddOpen(false);
      setTimeout(() => setToast(''), 4000);
    } catch (err) {
      setFormError(err.message);
    }
  };

  const handleSaveAppeal = async (e) => {
    e.preventDefault();
    if (!selectedEntry) return;
    await updateBlacklistAppeal(selectedEntry.id, {
      appealStatus: appealStatusInput,
      appealNote: appealNoteInput,
    });
    setToast(`Appeal status for ${selectedEntry.id} updated to "${appealStatusInput}".`);
    setTimeout(() => setToast(''), 3500);
  };

  const handleAppendHistory = async (e) => {
    e.preventDefault();
    if (!selectedEntry || !historyNoteInput.trim()) return;
    await appendBlacklistInvestigationNote(selectedEntry.id, historyNoteInput);
    setHistoryNoteInput('');
    setToast(`Investigation history updated for ${selectedEntry.id}.`);
    setTimeout(() => setToast(''), 3500);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Blacklist Management</h1>
          <p className="mt-1 text-sm text-gray-500">
            Registry of reviewed and confirmed fraud entities, supporting evidence, appeals, and full investigation timelines.
          </p>
        </div>

        <Button variant="danger" icon={Plus} onClick={openAddModal}>
          Add Confirmed Case ({eligibleFraudCases.length} Ready)
        </Button>
      </div>

      {/* Safeguard Policy Banner */}
      <div className="flex items-start gap-3 rounded-2xl border border-danger-200 bg-danger-50 px-5 py-4 text-sm text-navy-900">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-danger-600" />
        <div>
          <p className="font-semibold text-danger-600">
            Strict Anti-Allegation Safeguard Active
          </p>
          <p className="mt-0.5 text-xs text-gray-700">
            No candidate, HR professional, or company can ever be blacklisted from an unverified allegation. Only fraud investigations that have verified supporting evidence and formal Admin confirmation appear here or are eligible for addition.
          </p>
        </div>
      </div>

      {toast && (
        <div className="flex items-center gap-2 rounded-xl border border-success-200 bg-success-50 px-4 py-3 text-sm font-medium text-success-600">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {toast}
        </div>
      )}

      {/* Search & Appeal Filters */}
      <Card padding="p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search blacklist ID, entity, domain, or case ID…"
              className="w-full rounded-xl border border-gray-200 bg-gray-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-navy-300 focus:bg-white focus:ring-2 focus:ring-navy-100"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {APPEAL_FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setAppealFilter(f)}
                className={`rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                  appealFilter === f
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

      {/* Confirmed Blacklist Records */}
      <div className="space-y-4">
        {filtered.length === 0 ? (
          <Card className="py-12 text-center">
            <Ban className="mx-auto h-8 w-8 text-gray-300" />
            <p className="mt-2 text-sm font-medium text-gray-600">
              No blacklist records match your filter
            </p>
          </Card>
        ) : (
          filtered.map((entry) => (
            <Card key={entry.id} hover>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="flex-1 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-danger-600">
                      {entry.id}
                    </span>
                    <Badge color="navy" size="sm">{entry.entityType}</Badge>
                    <Badge color="gray" size="sm">Case {entry.fraudReportId}</Badge>
                    <Badge
                      color={appealBadge[entry.appealStatus] || 'gray'}
                      dot
                      size="sm"
                    >
                      Appeal: {entry.appealStatus}
                    </Badge>
                  </div>

                  <div>
                    <h3 className="text-lg font-bold text-navy-900">{entry.entityName}</h3>
                    <p className="text-xs font-mono text-gray-500">{entry.identifier}</p>
                  </div>

                  <div className="rounded-xl border border-danger-100 bg-danger-50/50 p-3 text-xs">
                    <span className="font-semibold text-danger-600">Confirmed Reason: </span>
                    <span className="text-gray-700">{entry.reason}</span>
                  </div>

                  <div>
                    <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-gray-500">
                      Verified Evidence ({entry.evidence.length})
                    </p>
                    <ul className="space-y-1">
                      {entry.evidence.map((ev) => (
                        <li
                          key={ev}
                          className="flex items-start gap-2 text-xs text-gray-700"
                        >
                          <FileCheck2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success-600" />
                          <span>{ev}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-gray-500">
                    <span>Confirmed by: <strong className="text-navy-900">{entry.confirmedBy}</strong></span>
                    <span>Date: {formatDate(entry.confirmedAt)}</span>
                    <span>
                      Investigation Steps:{' '}
                      <strong className="text-navy-900">
                        {entry.investigationHistory.length}
                      </strong>
                    </span>
                  </div>
                </div>

                <div className="shrink-0">
                  <Button
                    variant="outline"
                    size="sm"
                    icon={Scale}
                    onClick={() => openManageModal(entry)}
                  >
                    Appeal &amp; History
                  </Button>
                </div>
              </div>
            </Card>
          ))
        )}
      </div>

      {/* Add Confirmed Case Modal */}
      {addOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/50 p-4 backdrop-blur-sm"
          onClick={() => setAddOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-6 shadow-elevated"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-gray-100 pb-4">
              <div>
                <h3 className="text-lg font-bold text-navy-900">
                  Commit Confirmed Case to Blacklist
                </h3>
                <p className="text-xs text-gray-500">
                  Only Fraud Reports with verified evidence and Admin confirmation can be selected.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {eligibleFraudCases.length === 0 ? (
              <div className="mt-5 space-y-3 rounded-xl border border-warning-200 bg-warning-50 p-4 text-xs text-gray-700">
                <p className="font-semibold text-navy-900">
                  No Confirmed Fraud Cases Waiting for Blacklist
                </p>
                <p>
                  To blacklist an entity, first inspect an open case in Fraud Reports, verify its supporting evidence, and record the Admin decision as Confirmed Fraud.
                </p>
              </div>
            ) : (
              <form onSubmit={handleCommitNewBlacklist} className="mt-4 space-y-4">
                {formError && (
                  <div className="rounded-xl border border-danger-200 bg-danger-50 p-3 text-xs font-medium text-danger-600">
                    {formError}
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700">
                    Confirmed Fraud Investigation
                  </label>
                  <select
                    value={selectedReportId}
                    onChange={(e) => handleSelectEligibleCase(e.target.value)}
                    className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-xs font-medium outline-none focus:border-navy-400"
                  >
                    {eligibleFraudCases.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.id} — {r.reportedEntity} ({r.evidence.filter((ev) => ev.verified).length} verified proofs)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-700">
                      Entity Name
                    </label>
                    <input
                      type="text"
                      value={entityName}
                      onChange={(e) => setEntityName(e.target.value)}
                      className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs outline-none focus:border-navy-400"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-700">
                      Identifier (Domain / Email)
                    </label>
                    <input
                      type="text"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs outline-none focus:border-navy-400"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700">
                    Confirmed Blacklist Reason
                  </label>
                  <textarea
                    rows={3}
                    value={confirmedReason}
                    onChange={(e) => setConfirmedReason(e.target.value)}
                    placeholder="Summarize the confirmed fraud findings and verified evidence…"
                    className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-xs outline-none focus:border-navy-400"
                  />
                </div>

                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setAddOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="danger" size="sm" icon={Ban}>
                    Confirm &amp; Blacklist
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Appeal & Investigation History Modal */}
      {selectedEntry && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/50 p-4 backdrop-blur-sm"
          onClick={() => setSelectedId(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-gray-200 bg-white p-6 shadow-elevated"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-gray-100 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-danger-600">
                    {selectedEntry.id}
                  </span>
                  <Badge
                    color={appealBadge[selectedEntry.appealStatus] || 'gray'}
                    dot
                    size="sm"
                  >
                    {selectedEntry.appealStatus}
                  </Badge>
                </div>
                <h3 className="mt-1 text-lg font-bold text-navy-900">
                  {selectedEntry.entityName}
                </h3>
                <p className="text-xs text-gray-500">
                  {selectedEntry.entityType} · Linked Case {selectedEntry.fraudReportId}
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

            {/* Investigation History Timeline */}
            <div className="mt-4">
              <h4 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-gray-500">
                Investigation &amp; Appeal Timeline
              </h4>
              <div className="space-y-2.5">
                {selectedEntry.investigationHistory.map((step, idx) => (
                  <div
                    key={`${step.date}-${idx}`}
                    className="rounded-xl border border-gray-100 bg-gray-50 p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-navy-900">{step.action}</span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-gray-400">
                        <Clock className="h-3 w-3" />
                        {formatDate(step.date)}
                      </span>
                    </div>
                    <p className="mt-1 text-gray-600">{step.note}</p>
                    <p className="mt-1 text-[11px] text-gray-400">Actor: {step.actor}</p>
                  </div>
                ))}
              </div>

              <form onSubmit={handleAppendHistory} className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={historyNoteInput}
                  onChange={(e) => setHistoryNoteInput(e.target.value)}
                  placeholder="Append investigation follow-up note to history…"
                  className="flex-1 rounded-xl border border-gray-300 px-3 py-2 text-xs outline-none focus:border-navy-400"
                />
                <Button type="submit" variant="outline" size="sm" icon={Plus}>
                  Log Step
                </Button>
              </form>
            </div>

            {/* Appeal Review Controls */}
            <form
              onSubmit={handleSaveAppeal}
              className="mt-5 space-y-3 border-t border-gray-100 pt-4"
            >
              <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                Appeal Status Management
              </h4>

              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700">
                  Appeal Decision
                </label>
                <select
                  value={appealStatusInput}
                  onChange={(e) => setAppealStatusInput(e.target.value)}
                  className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2 text-xs font-medium outline-none focus:border-navy-400"
                >
                  <option value="No Appeal">No Appeal</option>
                  <option value="Under Appeal Review">Under Appeal Review</option>
                  <option value="Appeal Denied">Appeal Denied</option>
                  <option value="Reinstated / Removed">
                    Reinstated / Removed from Blacklist
                  </option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700">
                  Appeal Review Note
                </label>
                <textarea
                  rows={2}
                  value={appealNoteInput}
                  onChange={(e) => setAppealNoteInput(e.target.value)}
                  placeholder="Document counter-evidence review or reinstatement rationale…"
                  className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-xs outline-none focus:border-navy-400"
                />
              </div>

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedId(null)}
                >
                  Close
                </Button>
                <Button type="submit" variant="primary" size="sm" icon={CheckCircle2}>
                  Update Appeal Status
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
