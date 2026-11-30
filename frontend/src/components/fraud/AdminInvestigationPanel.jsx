import { useState } from 'react';
import {
  Plus,
  ShieldCheck,
  Ban,
  FileText,
  Image as ImageIcon,
  Clock,
  CheckCircle2,
  Eye,
} from 'lucide-react';
import Badge from '../Badge';
import Button from '../Button';
import ErrorBanner from '../common/ErrorBanner';
import Modal from '../common/Modal';
import StatusBadge from '../common/StatusBadge';
import { INVESTIGATION_STATUSES } from '../../services/verification';
import { formatDate } from '../../utils/helpers';

const CONFIRMED_FRAUD_STATUS = 'Confirmed Fraud';
const DEFAULT_INVESTIGATION_STATUS = 'Under Investigation';
const ADMIN_EVIDENCE_TYPE = 'Admin Investigation Finding';
const PDF_MIME_TYPE = 'application/pdf';

/** Recorded admin outcome for each investigation status. */
const DECISION_BY_STATUS = {
  Submitted: 'Pending Review',
  'Under Investigation': 'Investigation Ongoing',
  'Confirmed Fraud': 'Confirmed Fraud',
  Dismissed: 'Insufficient Evidence',
};

const SECTION_HEADING_CLASS = 'text-xs font-semibold uppercase tracking-wider text-gray-500';
const TEXTAREA_CLASS =
  'w-full rounded-xl border border-gray-300 px-3 py-2 text-xs outline-none focus:border-navy-400';

/**
 * Selectable list of a report's evidence items with per-item verification
 * toggles and a form to attach a new investigator finding.
 *
 * @param {object} props
 * @param {Array<object>} props.evidence - Evidence items on the report.
 * @param {string|undefined} props.selectedId - Id of the evidence item being previewed.
 * @param {number} props.verifiedCount - Number of verified evidence items.
 * @param {(evidenceId: string) => void} props.onSelect - Selects an item for preview.
 * @param {(evidenceId: string) => void} props.onToggleVerified - Toggles an item's verified flag.
 * @param {(label: string) => Promise<void>} props.onAdd - Attaches a new evidence item.
 */
function EvidenceList({ evidence, selectedId, verifiedCount, onSelect, onToggleVerified, onAdd }) {
  const [newLabel, setNewLabel] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!newLabel.trim()) return;
    await onAdd(newLabel);
    setNewLabel('');
  };

  return (
    <div className="space-y-2.5 lg:col-span-6">
      <h4 className={SECTION_HEADING_CLASS}>
        2. Supporting Evidence ({verifiedCount}/{evidence.length} Verified)
      </h4>

      <div className="space-y-2">
        {evidence.map((ev) => {
          const isSelected = selectedId === ev.id;
          return (
            <div
              key={ev.id}
              className={`flex items-center justify-between gap-2 rounded-xl border pr-3 transition-colors ${
                isSelected
                  ? 'border-navy-400 bg-navy-50/60'
                  : 'border-gray-200 bg-white hover:bg-gray-50'
              }`}
            >
              <button
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelect(ev.id)}
                className="min-w-0 flex-1 cursor-pointer rounded-xl py-3 pl-3 text-left"
              >
                <span className="block text-xs font-semibold text-navy-900">{ev.label}</span>
                <span className="block text-[11px] text-gray-500">
                  {ev.id} · {ev.type}
                </span>
              </button>
              <Button
                type="button"
                variant={ev.verified ? 'secondary' : 'outline'}
                size="sm"
                onClick={() => onToggleVerified(ev.id)}
              >
                {ev.verified ? 'Verified' : 'Verify'}
              </Button>
            </div>
          );
        })}
      </div>

      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="text"
          value={newLabel}
          onChange={(e) => setNewLabel(e.target.value)}
          placeholder="Attach investigator finding or document reference…"
          aria-label="New evidence finding or document reference"
          className="flex-1 rounded-xl border border-gray-300 px-3 py-2 text-xs outline-none focus:border-navy-400"
        />
        <Button type="submit" variant="outline" size="sm" icon={Plus}>
          Add
        </Button>
      </form>
    </div>
  );
}

/**
 * Preview pane for the selected evidence item: an embedded PDF/image when a
 * preview URL exists, otherwise a metadata summary.
 *
 * @param {object} props
 * @param {object|null} props.evidence - Selected evidence item, or null when the report has none.
 */
function EvidencePreview({ evidence }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 lg:col-span-6">
      <div className="flex items-center justify-between border-b border-gray-200 pb-2.5">
        <span className={`inline-flex items-center gap-1.5 ${SECTION_HEADING_CLASS}`}>
          <Eye className="h-3.5 w-3.5 text-navy-600" />
          Evidence Preview
        </span>
        {evidence && (
          <Badge color={evidence.verified ? 'success' : 'warning'} size="sm">
            {evidence.verified ? 'Verified Artifact' : 'Pending Review'}
          </Badge>
        )}
      </div>

      {evidence ? (
        <div className="mt-3 space-y-3 text-xs">
          <EvidenceArtifact evidence={evidence} />
        </div>
      ) : (
        <p className="mt-6 text-center text-xs text-gray-400">
          Select an evidence item on the left to preview.
        </p>
      )}
    </div>
  );
}

/**
 * Renders the evidence artifact itself (PDF frame, image, or summary card).
 *
 * @param {object} props
 * @param {object} props.evidence - Evidence item to render.
 */
function EvidenceArtifact({ evidence }) {
  if (evidence.previewUrl && evidence.mimeType === PDF_MIME_TYPE) {
    return (
      <iframe
        title={evidence.label}
        src={evidence.previewUrl}
        className="h-44 w-full rounded-lg border border-gray-200 bg-white"
      />
    );
  }

  if (evidence.previewUrl) {
    return (
      <img
        src={evidence.previewUrl}
        alt={evidence.label}
        className="mx-auto max-h-44 rounded-lg border border-gray-200 object-contain bg-white"
      />
    );
  }

  const isImage = evidence.mimeType?.startsWith('image/');

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4">
      <div className="flex items-start gap-2.5">
        {isImage ? (
          <ImageIcon className="h-5 w-5 shrink-0 text-accent-600" />
        ) : (
          <FileText className="h-5 w-5 shrink-0 text-navy-700" />
        )}
        <div className="space-y-1">
          <p className="font-semibold text-navy-900">{evidence.fileName || evidence.label}</p>
          <p className="text-[11px] text-gray-500">
            Type: {evidence.type}
            {evidence.artifactRef ? ` · Ref ${evidence.artifactRef}` : ''}
          </p>
        </div>
      </div>
      <p className="mt-3 rounded-lg bg-gray-50 p-2.5 text-[11px] leading-relaxed text-gray-600">
        {evidence.previewSummary ||
          'Encrypted attachment ready for Flask presigned URL download and forensic inspection.'}
      </p>
    </div>
  );
}

/**
 * Timeline of recorded decision transitions for a fraud case.
 *
 * @param {object} props
 * @param {Array<{decision: string, timestamp: string, remarks: string, actor: string}>} props.history
 *   - Decision entries, oldest first.
 */
function DecisionHistory({ history }) {
  return (
    <div className="lg:col-span-6 space-y-2.5">
      <h4 className={SECTION_HEADING_CLASS}>5. Decision History ({history.length})</h4>
      {history.length === 0 ? (
        <p className="rounded-xl bg-gray-50 p-3 text-xs text-gray-500">
          No decision transitions logged yet.
        </p>
      ) : (
        <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
          {history.map((item, idx) => (
            <div
              // History is append-only and entries carry no id, so timestamp + position is a stable key.
              key={`${item.timestamp}-${idx}`}
              className="rounded-xl border border-gray-100 bg-gray-50 p-3 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-navy-900">{item.decision}</span>
                <span className="inline-flex items-center gap-1 text-[11px] font-mono text-gray-400">
                  <Clock className="h-3 w-3" />
                  {item.timestamp}
                </span>
              </div>
              <p className="mt-1 text-gray-600">{item.remarks}</p>
              <p className="mt-0.5 text-[11px] text-gray-400">By {item.actor}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Blacklist enforcement gate. Committing is only enabled once the case is
 * Confirmed Fraud and has at least one verified evidence item.
 *
 * @param {object} props
 * @param {object} props.report - Fraud report under investigation.
 * @param {number} props.verifiedCount - Number of verified evidence items.
 * @param {(reason: string) => void} props.onCommit - Commits the entity to the blacklist with the given reason.
 */
function BlacklistGate({ report, verifiedCount, onCommit }) {
  const [reason, setReason] = useState('');

  const isConfirmedFraud = report.status === CONFIRMED_FRAUD_STATUS;
  const hasVerifiedEvidence = verifiedCount > 0;
  const isEligible = isConfirmedFraud && hasVerifiedEvidence;

  return (
    <div className="lg:col-span-6 rounded-xl border border-gray-200 bg-gray-50 p-4 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-navy-900">
          Blacklist Governance Gate
        </h4>
        <BlacklistGateBadge report={report} isEligible={isEligible} />
      </div>

      {report.blacklisted ? (
        <p className="text-xs text-gray-600">
          Entity has been committed to confirmed Blacklist record{' '}
          <strong className="font-mono text-navy-900">{report.blacklistId}</strong>.
        </p>
      ) : (
        <>
          <p className="text-xs text-gray-600">
            Gate checks: Verified Evidence ({hasVerifiedEvidence ? 'Met' : 'Not Met'}) · Confirmed Fraud Status ({isConfirmedFraud ? 'Met' : 'Not Met'}).
          </p>
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={!isEligible}
            placeholder="Confirmed blacklist reason (min 12 chars)…"
            aria-label="Confirmed blacklist reason"
            className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-xs outline-none disabled:bg-gray-100"
          />
          <div className="flex justify-end">
            <Button
              type="button"
              variant="danger"
              size="sm"
              icon={Ban}
              disabled={!isEligible}
              onClick={() => onCommit(reason)}
            >
              Commit to Blacklist
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Badge summarising where a case stands relative to the blacklist gate.
 *
 * @param {object} props
 * @param {object} props.report - Fraud report under investigation.
 * @param {boolean} props.isEligible - Whether every gate check is met.
 */
function BlacklistGateBadge({ report, isEligible }) {
  if (report.blacklisted) {
    return (
      <Badge color="danger" size="sm">
        Blacklisted ({report.blacklistId})
      </Badge>
    );
  }
  if (isEligible) {
    return (
      <Badge color="success" size="sm">
        <CheckCircle2 className="h-3 w-3" /> Eligible
      </Badge>
    );
  }
  return <Badge color="warning" size="sm">Blocked on Evidence</Badge>;
}

/**
 * Admin dialog for investigating a fraud report: report details, evidence
 * review and preview, investigation status and remarks, decision history,
 * and the evidence-gated blacklist action. Renders nothing without a report.
 *
 * @param {object} props
 * @param {object|null} props.report - Fraud report to investigate.
 * @param {() => void} props.onClose - Called when the dialog is dismissed.
 * @param {(reportId: string, evidenceId: string) => void} props.onToggleEvidence - Toggles an evidence item's verified flag.
 * @param {(reportId: string, label: string, type: string) => Promise<{id?: string}|undefined>} props.onAddEvidence
 *   - Attaches a new evidence item and resolves with it.
 * @param {(reportId: string, decision: object) => Promise<unknown>} props.onSaveDecision - Saves status, outcome and remarks.
 * @param {(reportId: string, details: object) => Promise<{id: string, entityName: string}>} props.onCommitBlacklist
 *   - Commits the reported entity to the blacklist.
 * @param {(message: string) => void} [props.onSuccessToast] - Shows a success message on the parent page.
 */
export default function AdminInvestigationPanel({
  report,
  onClose,
  onToggleEvidence,
  onAddEvidence,
  onSaveDecision,
  onCommitBlacklist,
  onSuccessToast,
}) {
  const [selectedEvidenceId, setSelectedEvidenceId] = useState(
    report?.evidence?.[0]?.id || null,
  );
  const [statusInput, setStatusInput] = useState(report?.status || DEFAULT_INVESTIGATION_STATUS);
  const [investigationNotes, setInvestigationNotes] = useState(
    report?.investigationNotes || '',
  );
  const [adminRemarks, setAdminRemarks] = useState(report?.adminDecisionNote || '');
  const [modalError, setModalError] = useState('');

  if (!report) return null;

  const selectedEvidence =
    report.evidence.find((e) => e.id === selectedEvidenceId) || report.evidence[0] || null;
  const verifiedEvidenceCount = report.evidence.filter((e) => e.verified).length;
  const recordedOutcome = DECISION_BY_STATUS[statusInput] || statusInput;

  const handleAddEvidence = async (label) => {
    const created = await onAddEvidence(report.id, label, ADMIN_EVIDENCE_TYPE);
    if (created?.id) setSelectedEvidenceId(created.id);
    setModalError('');
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setModalError('');
    try {
      await onSaveDecision(report.id, {
        status: statusInput,
        adminDecision: recordedOutcome,
        investigationNotes,
        adminDecisionNote: adminRemarks,
      });
      onSuccessToast?.(`Investigation status & remarks recorded for ${report.id}.`);
    } catch (err) {
      setModalError(err.message);
    }
  };

  const handleBlacklist = async (reason) => {
    setModalError('');
    try {
      const saved = await onCommitBlacklist(report.id, {
        reason,
        entityName: report.reportedEntity,
        entityType: report.entityType,
        identifier: report.reportedEntity,
      });
      onSuccessToast?.(`${saved.entityName} added to confirmed Blacklist (${saved.id}).`);
      onClose();
    } catch (err) {
      setModalError(err.message);
    }
  };

  return (
    <Modal
      onClose={onClose}
      label={`Fraud investigation: ${report.title}`}
      className="max-h-[92vh] max-w-4xl overflow-y-auto p-6"
    >
      <div className="flex items-start justify-between border-b border-gray-100 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-semibold text-navy-600">{report.id}</span>
            {report.reportType && (
              <Badge color="navy" size="sm">{report.reportType}</Badge>
            )}
            <StatusBadge status={report.status} />
            {report.blacklisted && (
              <Badge color="danger" size="sm">
                Blacklisted ({report.blacklistId})
              </Badge>
            )}
          </div>
          <h3 className="mt-1.5 text-lg font-bold text-navy-900">{report.title}</h3>
          <p className="text-xs text-gray-500">
            Company / Entity:{' '}
            <span className="font-semibold text-navy-800">
              {report.companyName || report.reportedEntity}
            </span>{' '}
            · Reported by {report.reporter} on {formatDate(report.submittedAt)}
          </p>
        </div>
        <Modal.CloseButton onClick={onClose} label="Close investigation panel" />
      </div>

      <ErrorBanner className="mt-4">{modalError}</ErrorBanner>

      {/* 1. Report details */}
      <div className="mt-4 rounded-xl border border-gray-200 bg-gray-50 p-4">
        <h4 className={SECTION_HEADING_CLASS}>1. Report Details</h4>
        <div className="mt-2.5 grid gap-3 text-xs sm:grid-cols-3">
          <div>
            <span className="text-gray-400">Report Type:</span>{' '}
            <span className="font-semibold text-navy-900">
              {report.reportType || 'Fraud Allegation'}
            </span>
          </div>
          <div>
            <span className="text-gray-400">Target Entity:</span>{' '}
            <span className="font-semibold text-navy-900">{report.reportedEntity}</span>
          </div>
          <div>
            <span className="text-gray-400">Current Outcome:</span>{' '}
            <span className="font-semibold text-navy-900">{report.adminDecision}</span>
          </div>
        </div>
        <p className="mt-2.5 text-xs leading-relaxed text-gray-700">
          <span className="font-semibold text-navy-900">Description: </span>
          {report.description || report.summary}
        </p>
      </div>

      {/* 2. Evidence list + preview */}
      <div className="mt-5 grid gap-4 lg:grid-cols-12">
        <EvidenceList
          evidence={report.evidence}
          selectedId={selectedEvidence?.id}
          verifiedCount={verifiedEvidenceCount}
          onSelect={setSelectedEvidenceId}
          onToggleVerified={(evidenceId) => onToggleEvidence(report.id, evidenceId)}
          onAdd={handleAddEvidence}
        />
        <EvidencePreview evidence={selectedEvidence} />
      </div>

      {/* 3 & 4. Investigation status & admin remarks */}
      <form onSubmit={handleSave} className="mt-5 space-y-3 border-t border-gray-100 pt-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <h4 id="investigation-status-heading" className={`mb-1.5 ${SECTION_HEADING_CLASS}`}>
              3. Investigation Status
            </h4>
            <select
              aria-labelledby="investigation-status-heading"
              value={statusInput}
              onChange={(e) => setStatusInput(e.target.value)}
              className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2 text-xs font-semibold outline-none focus:border-navy-400"
            >
              {INVESTIGATION_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end">
            <div className="w-full rounded-xl bg-navy-50 px-3.5 py-2 text-xs text-navy-800">
              Recorded Outcome: <strong>{recordedOutcome}</strong>
            </div>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <h4 id="investigation-notes-heading" className={`mb-1.5 ${SECTION_HEADING_CLASS}`}>
              Investigation Notes
            </h4>
            <textarea
              aria-labelledby="investigation-notes-heading"
              rows={3}
              value={investigationNotes}
              onChange={(e) => setInvestigationNotes(e.target.value)}
              className={TEXTAREA_CLASS}
            />
          </div>
          <div>
            <h4 id="admin-remarks-heading" className={`mb-1.5 ${SECTION_HEADING_CLASS}`}>
              4. Admin Remarks
            </h4>
            <textarea
              aria-labelledby="admin-remarks-heading"
              rows={3}
              value={adminRemarks}
              onChange={(e) => setAdminRemarks(e.target.value)}
              placeholder="Enter official admin remarks and decision justification…"
              className={TEXTAREA_CLASS}
            />
          </div>
        </div>

        <div className="flex justify-end">
          <Button type="submit" variant="primary" size="sm" icon={ShieldCheck}>
            Save Status &amp; Admin Remarks
          </Button>
        </div>
      </form>

      {/* 5. Decision history & blacklist gate */}
      <div className="mt-5 grid gap-5 border-t border-gray-100 pt-4 lg:grid-cols-12">
        <DecisionHistory history={report.decisionHistory || []} />
        <BlacklistGate
          report={report}
          verifiedCount={verifiedEvidenceCount}
          onCommit={handleBlacklist}
        />
      </div>
    </Modal>
  );
}
