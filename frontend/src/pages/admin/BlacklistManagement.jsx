import { useState, useMemo } from 'react';
import {
  Ban,
  ShieldAlert,
  CheckCircle2,
  Plus,
  Clock,
  FileCheck2,
  Scale,
} from 'lucide-react';
import Card from '../../components/Card';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import EmptyState from '../../components/common/EmptyState';
import ErrorBanner from '../../components/common/ErrorBanner';
import FilterPills from '../../components/common/FilterPills';
import Modal from '../../components/common/Modal';
import PageHeader from '../../components/common/PageHeader';
import SearchInput from '../../components/common/SearchInput';
import StatusBadge from '../../components/common/StatusBadge';
import SuccessBanner from '../../components/common/SuccessBanner';
import useTimedMessage from '../../components/common/useTimedMessage';
import { useAdmin } from '../../context/AdminContext';
import { formatDate } from '../../utils/helpers';

/** Appeal statuses with the label shown in the appeal decision dropdown. */
const APPEAL_OPTIONS = [
  { value: 'No Appeal', label: 'No Appeal' },
  { value: 'Under Appeal Review', label: 'Under Appeal Review' },
  { value: 'Appeal Denied', label: 'Appeal Denied' },
  { value: 'Reinstated / Removed', label: 'Reinstated / Removed from Blacklist' },
];

const APPEAL_FILTERS = ['All', ...APPEAL_OPTIONS.map((option) => option.value)];

const CONFIRMED_FRAUD_STATUS = 'Confirmed Fraud';
const DEFAULT_ENTITY_TYPE = 'Company / Agency';

/** How long the "committed to blacklist" confirmation stays visible, in milliseconds. */
const COMMIT_TOAST_DURATION_MS = 4000;

const FIELD_LABEL_CLASS = 'mb-1 block text-xs font-medium text-gray-700';
const SECTION_HEADING_CLASS = 'text-xs font-semibold uppercase tracking-wider text-gray-500';

/**
 * Whether a fraud report satisfies every safeguard required before its entity
 * may be blacklisted: confirmed fraud, reviewed evidence, at least one
 * verified evidence item, and not already blacklisted.
 *
 * @param {object} report - Fraud report record.
 * @returns {boolean} True when the report is eligible for blacklisting.
 */
function isEligibleForBlacklist(report) {
  return (
    !report.blacklisted &&
    report.status === CONFIRMED_FRAUD_STATUS &&
    report.evidenceReviewed &&
    report.evidence.some((e) => e.verified)
  );
}

/**
 * Card summarising one confirmed blacklist record.
 *
 * @param {object} props
 * @param {object} props.entry - Blacklist record.
 * @param {() => void} props.onManage - Called when the admin opens the appeal & history dialog.
 */
function BlacklistEntryCard({ entry, onManage }) {
  return (
    <Card hover>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex-1 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-bold text-danger-600">{entry.id}</span>
            <Badge color="navy" size="sm">{entry.entityType}</Badge>
            <Badge color="gray" size="sm">Case {entry.fraudReportId}</Badge>
            <StatusBadge status={entry.appealStatus}>Appeal: {entry.appealStatus}</StatusBadge>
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
            <p className={`mb-1.5 ${SECTION_HEADING_CLASS}`}>
              Verified Evidence ({entry.evidence.length})
            </p>
            <ul className="space-y-1">
              {entry.evidence.map((ev) => (
                <li key={ev} className="flex items-start gap-2 text-xs text-gray-700">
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
              <strong className="text-navy-900">{entry.investigationHistory.length}</strong>
            </span>
          </div>
        </div>

        <div className="shrink-0">
          <Button variant="outline" size="sm" icon={Scale} onClick={onManage}>
            Appeal &amp; History
          </Button>
        </div>
      </div>
    </Card>
  );
}

/**
 * Dialog for committing a confirmed fraud case to the blacklist. Form state
 * is local, so the dialog starts fresh each time it is opened.
 *
 * @param {object} props
 * @param {Array<object>} props.eligibleCases - Fraud reports that pass every blacklist safeguard.
 * @param {(details: {reportId: string, reason: string, entityName: string, identifier: string}) => Promise<void>} props.onCommit
 *   - Commits the blacklist record; a rejection's message is shown in the form.
 * @param {() => void} props.onClose - Called when the dialog is dismissed.
 */
function AddConfirmedCaseModal({ eligibleCases, onCommit, onClose }) {
  const firstCase = eligibleCases[0];
  const [reportId, setReportId] = useState(firstCase?.id || '');
  const [entityName, setEntityName] = useState(firstCase?.reportedEntity || '');
  const [identifier, setIdentifier] = useState(firstCase?.reportedEntity || '');
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState('');

  const handleSelectCase = (nextReportId) => {
    setReportId(nextReportId);
    const chosen = eligibleCases.find((r) => r.id === nextReportId);
    if (chosen) {
      setEntityName(chosen.reportedEntity);
      setIdentifier(chosen.reportedEntity);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    try {
      await onCommit({ reportId, reason, entityName, identifier });
    } catch (err) {
      setFormError(err.message);
    }
  };

  return (
    <Modal onClose={onClose} label="Commit confirmed case to blacklist" className="max-w-lg p-6">
      <div className="flex items-start justify-between border-b border-gray-100 pb-4">
        <div>
          <h3 className="text-lg font-bold text-navy-900">Commit Confirmed Case to Blacklist</h3>
          <p className="text-xs text-gray-500">
            Only Fraud Reports with verified evidence and Admin confirmation can be selected.
          </p>
        </div>
        <Modal.CloseButton onClick={onClose} />
      </div>

      {eligibleCases.length === 0 ? (
        <div className="mt-5 space-y-3 rounded-xl border border-warning-200 bg-warning-50 p-4 text-xs text-gray-700">
          <p className="font-semibold text-navy-900">
            No Confirmed Fraud Cases Waiting for Blacklist
          </p>
          <p>
            To blacklist an entity, first inspect an open case in Fraud Reports, verify its supporting evidence, and record the Admin decision as Confirmed Fraud.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <ErrorBanner>{formError}</ErrorBanner>

          <div>
            <label htmlFor="blacklist-case" className={FIELD_LABEL_CLASS}>
              Confirmed Fraud Investigation
            </label>
            <select
              id="blacklist-case"
              value={reportId}
              onChange={(e) => handleSelectCase(e.target.value)}
              className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-xs font-medium outline-none focus:border-navy-400"
            >
              {eligibleCases.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.id} — {r.reportedEntity} ({r.evidence.filter((ev) => ev.verified).length} verified proofs)
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="blacklist-entity-name" className={FIELD_LABEL_CLASS}>
                Entity Name
              </label>
              <input
                id="blacklist-entity-name"
                type="text"
                value={entityName}
                onChange={(e) => setEntityName(e.target.value)}
                className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs outline-none focus:border-navy-400"
              />
            </div>
            <div>
              <label htmlFor="blacklist-identifier" className={FIELD_LABEL_CLASS}>
                Identifier (Domain / Email)
              </label>
              <input
                id="blacklist-identifier"
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs outline-none focus:border-navy-400"
              />
            </div>
          </div>

          <div>
            <label htmlFor="blacklist-reason" className={FIELD_LABEL_CLASS}>
              Confirmed Blacklist Reason
            </label>
            <textarea
              id="blacklist-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Summarize the confirmed fraud findings and verified evidence…"
              className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-xs outline-none focus:border-navy-400"
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" size="sm" icon={Ban}>
              Confirm &amp; Blacklist
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

/**
 * Dialog showing a blacklist record's investigation timeline, with forms to
 * append a follow-up note and to update the appeal status.
 *
 * @param {object} props
 * @param {object} props.entry - Blacklist record being managed.
 * @param {(appeal: {appealStatus: string, appealNote: string}) => Promise<void>} props.onSaveAppeal
 *   - Persists the appeal decision.
 * @param {(note: string) => Promise<void>} props.onAppendNote - Appends a note to the investigation history.
 * @param {() => void} props.onClose - Called when the dialog is dismissed.
 */
function AppealHistoryModal({ entry, onSaveAppeal, onAppendNote, onClose }) {
  const [appealStatus, setAppealStatus] = useState(entry.appealStatus);
  const [appealNote, setAppealNote] = useState(entry.appealNote || '');
  const [historyNote, setHistoryNote] = useState('');

  const handleAppendHistory = async (e) => {
    e.preventDefault();
    if (!historyNote.trim()) return;
    await onAppendNote(historyNote);
    setHistoryNote('');
  };

  const handleSaveAppeal = async (e) => {
    e.preventDefault();
    await onSaveAppeal({ appealStatus, appealNote });
  };

  return (
    <Modal
      onClose={onClose}
      label={`Appeal and investigation history: ${entry.entityName}`}
      className="max-h-[90vh] max-w-2xl overflow-y-auto p-6"
    >
      <div className="flex items-start justify-between border-b border-gray-100 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-bold text-danger-600">{entry.id}</span>
            <StatusBadge status={entry.appealStatus} />
          </div>
          <h3 className="mt-1 text-lg font-bold text-navy-900">{entry.entityName}</h3>
          <p className="text-xs text-gray-500">
            {entry.entityType} · Linked Case {entry.fraudReportId}
          </p>
        </div>
        <Modal.CloseButton onClick={onClose} />
      </div>

      {/* Investigation history timeline */}
      <div className="mt-4">
        <h4 className={`mb-2.5 ${SECTION_HEADING_CLASS}`}>
          Investigation &amp; Appeal Timeline
        </h4>
        <div className="space-y-2.5">
          {entry.investigationHistory.map((step, idx) => (
            <div
              // History is append-only and entries carry no id, so date + position is a stable key.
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
            value={historyNote}
            onChange={(e) => setHistoryNote(e.target.value)}
            placeholder="Append investigation follow-up note to history…"
            aria-label="Investigation follow-up note"
            className="flex-1 rounded-xl border border-gray-300 px-3 py-2 text-xs outline-none focus:border-navy-400"
          />
          <Button type="submit" variant="outline" size="sm" icon={Plus}>
            Log Step
          </Button>
        </form>
      </div>

      {/* Appeal review controls */}
      <form onSubmit={handleSaveAppeal} className="mt-5 space-y-3 border-t border-gray-100 pt-4">
        <h4 className={SECTION_HEADING_CLASS}>Appeal Status Management</h4>

        <div>
          <label htmlFor="appeal-decision" className={FIELD_LABEL_CLASS}>
            Appeal Decision
          </label>
          <select
            id="appeal-decision"
            value={appealStatus}
            onChange={(e) => setAppealStatus(e.target.value)}
            className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2 text-xs font-medium outline-none focus:border-navy-400"
          >
            {APPEAL_OPTIONS.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="appeal-note" className={FIELD_LABEL_CLASS}>
            Appeal Review Note
          </label>
          <textarea
            id="appeal-note"
            rows={2}
            value={appealNote}
            onChange={(e) => setAppealNote(e.target.value)}
            placeholder="Document counter-evidence review or reinstatement rationale…"
            className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-xs outline-none focus:border-navy-400"
          />
        </div>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
          <Button type="submit" variant="primary" size="sm" icon={CheckCircle2}>
            Update Appeal Status
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/**
 * Admin registry of confirmed blacklist records. Supports search and appeal
 * filtering, committing new confirmed fraud cases, and managing appeals and
 * investigation history for existing records.
 */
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
  const [toast, showToast] = useTimedMessage();

  const selectedEntry = blacklist.find((b) => b.id === selectedId) || null;

  const eligibleFraudCases = useMemo(
    () => fraudReports.filter(isEligibleForBlacklist),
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

  const handleCommitNewBlacklist = async ({ reportId, reason, entityName, identifier }) => {
    const chosen = fraudReports.find((r) => r.id === reportId);
    const saved = await blacklistFromFraudReport(reportId, {
      reason,
      entityName,
      entityType: chosen?.entityType || DEFAULT_ENTITY_TYPE,
      identifier,
    });
    showToast(
      `${saved.entityName} committed to Blacklist (${saved.id}) with verified evidence.`,
      COMMIT_TOAST_DURATION_MS,
    );
    setAddOpen(false);
  };

  const handleSaveAppeal = async (appeal) => {
    if (!selectedEntry) return;
    await updateBlacklistAppeal(selectedEntry.id, appeal);
    showToast(`Appeal status for ${selectedEntry.id} updated to "${appeal.appealStatus}".`);
  };

  const handleAppendHistory = async (note) => {
    if (!selectedEntry) return;
    await appendBlacklistInvestigationNote(selectedEntry.id, note);
    showToast(`Investigation history updated for ${selectedEntry.id}.`);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Blacklist Management"
        description="Registry of reviewed and confirmed fraud entities, supporting evidence, appeals, and full investigation timelines."
        actions={
          <Button variant="danger" icon={Plus} onClick={() => setAddOpen(true)}>
            Add Confirmed Case ({eligibleFraudCases.length} Ready)
          </Button>
        }
      />

      {/* Safeguard policy banner */}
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

      <SuccessBanner>{toast}</SuccessBanner>

      <Card padding="p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search blacklist ID, entity, domain, or case ID…"
          />
          <FilterPills
            label="Filter blacklist records by appeal status"
            options={APPEAL_FILTERS}
            value={appealFilter}
            onChange={setAppealFilter}
            size="md"
          />
        </div>
      </Card>

      <div className="space-y-4">
        {filtered.length === 0 ? (
          <Card className="py-12 text-center">
            <EmptyState icon={Ban} title="No blacklist records match your filter" />
          </Card>
        ) : (
          filtered.map((entry) => (
            <BlacklistEntryCard
              key={entry.id}
              entry={entry}
              onManage={() => setSelectedId(entry.id)}
            />
          ))
        )}
      </div>

      {addOpen && (
        <AddConfirmedCaseModal
          eligibleCases={eligibleFraudCases}
          onCommit={handleCommitNewBlacklist}
          onClose={() => setAddOpen(false)}
        />
      )}

      {selectedEntry && (
        <AppealHistoryModal
          key={selectedEntry.id}
          entry={selectedEntry}
          onSaveAppeal={handleSaveAppeal}
          onAppendNote={handleAppendHistory}
          onClose={() => setSelectedId(null)}
        />
      )}
    </div>
  );
}
