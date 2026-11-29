import { useState } from 'react';
import {
  X,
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
import { INVESTIGATION_STATUSES } from '../../services/verification';
import { formatDate } from '../../utils/helpers';

const statusBadge = {
  Submitted: 'warning',
  'Under Investigation': 'accent',
  'Confirmed Fraud': 'danger',
  Dismissed: 'gray',
};

const decisionOptions = {
  Submitted: 'Pending Review',
  'Under Investigation': 'Investigation Ongoing',
  'Confirmed Fraud': 'Confirmed Fraud',
  Dismissed: 'Insufficient Evidence',
};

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
  const [newEvidenceLabel, setNewEvidenceLabel] = useState('');
  const [statusInput, setStatusInput] = useState(report?.status || 'Under Investigation');
  const [investigationNotes, setInvestigationNotes] = useState(
    report?.investigationNotes || '',
  );
  const [adminRemarks, setAdminRemarks] = useState(report?.adminDecisionNote || '');
  const [blacklistReason, setBlacklistReason] = useState('');
  const [modalError, setModalError] = useState('');

  if (!report) return null;

  const selectedEvidence =
    report.evidence.find((e) => e.id === selectedEvidenceId) || report.evidence[0] || null;

  const verifiedEvidenceCount = report.evidence.filter((e) => e.verified).length;
  const decisionHistory = report.decisionHistory || [];

  const handleAddEvidence = async (e) => {
    e.preventDefault();
    if (!newEvidenceLabel.trim()) return;
    const created = await onAddEvidence(
      report.id,
      newEvidenceLabel,
      'Admin Investigation Finding',
    );
    setNewEvidenceLabel('');
    if (created?.id) setSelectedEvidenceId(created.id);
    setModalError('');
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setModalError('');
    try {
      await onSaveDecision(report.id, {
        status: statusInput,
        adminDecision: decisionOptions[statusInput] || statusInput,
        investigationNotes,
        adminDecisionNote: adminRemarks,
      });
      onSuccessToast?.(`Investigation status & remarks recorded for ${report.id}.`);
    } catch (err) {
      setModalError(err.message);
    }
  };

  const handleBlacklist = async () => {
    setModalError('');
    try {
      const saved = await onCommitBlacklist(report.id, {
        reason: blacklistReason,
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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-gray-200 bg-white p-6 shadow-elevated"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-gray-100 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold text-navy-600">
                {report.id}
              </span>
              {report.reportType && (
                <Badge color="navy" size="sm">{report.reportType}</Badge>
              )}
              <Badge color={statusBadge[report.status] || 'gray'} dot size="sm">
                {report.status}
              </Badge>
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
          <button
            type="button"
            onClick={onClose}
            aria-label="Close investigation panel"
            className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {modalError && (
          <div className="mt-4 rounded-xl border border-danger-200 bg-danger-50 p-3 text-xs font-medium text-danger-600">
            {modalError}
          </div>
        )}

        {/* 1. Report Details */}
        <div className="mt-4 rounded-xl border border-gray-200 bg-gray-50 p-4">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-500">
            1. Report Details
          </h4>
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

        {/* 2. Evidence Preview */}
        <div className="mt-5 grid gap-4 lg:grid-cols-12">
          <div className="space-y-2.5 lg:col-span-6">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-500">
              2. Supporting Evidence ({verifiedEvidenceCount}/{report.evidence.length} Verified)
            </h4>

            <div className="space-y-2">
              {report.evidence.map((ev) => (
                <div
                  key={ev.id}
                  onClick={() => setSelectedEvidenceId(ev.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedEvidenceId(ev.id);
                    }
                  }}
                  className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border p-3 transition-colors ${
                    selectedEvidence?.id === ev.id
                      ? 'border-navy-400 bg-navy-50/60'
                      : 'border-gray-200 bg-white hover:bg-gray-50'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-navy-900">{ev.label}</p>
                    <p className="text-[11px] text-gray-500">
                      {ev.id} · {ev.type}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant={ev.verified ? 'secondary' : 'outline'}
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleEvidence(report.id, ev.id);
                    }}
                  >
                    {ev.verified ? 'Verified' : 'Verify'}
                  </Button>
                </div>
              ))}
            </div>

            <form onSubmit={handleAddEvidence} className="flex gap-2">
              <input
                type="text"
                value={newEvidenceLabel}
                onChange={(e) => setNewEvidenceLabel(e.target.value)}
                placeholder="Attach investigator finding or document reference…"
                className="flex-1 rounded-xl border border-gray-300 px-3 py-2 text-xs outline-none focus:border-navy-400"
              />
              <Button type="submit" variant="outline" size="sm" icon={Plus}>
                Add
              </Button>
            </form>
          </div>

          {/* Interactive Evidence Preview Pane */}
          <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 lg:col-span-6">
            <div className="flex items-center justify-between border-b border-gray-200 pb-2.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-gray-500">
                <Eye className="h-3.5 w-3.5 text-navy-600" />
                Evidence Preview
              </span>
              {selectedEvidence && (
                <Badge
                  color={selectedEvidence.verified ? 'success' : 'warning'}
                  size="sm"
                >
                  {selectedEvidence.verified ? 'Verified Artifact' : 'Pending Review'}
                </Badge>
              )}
            </div>

            {selectedEvidence ? (
              <div className="mt-3 space-y-3 text-xs">
                {selectedEvidence.previewUrl ? (
                  selectedEvidence.mimeType === 'application/pdf' ? (
                    <iframe
                      title={selectedEvidence.label}
                      src={selectedEvidence.previewUrl}
                      className="h-44 w-full rounded-lg border border-gray-200 bg-white"
                    />
                  ) : (
                    <img
                      src={selectedEvidence.previewUrl}
                      alt={selectedEvidence.label}
                      className="mx-auto max-h-44 rounded-lg border border-gray-200 object-contain bg-white"
                    />
                  )
                ) : (
                  <div className="rounded-xl border border-gray-200 bg-white p-4">
                    <div className="flex items-start gap-2.5">
                      {selectedEvidence.mimeType?.startsWith('image/') ? (
                        <ImageIcon className="h-5 w-5 shrink-0 text-accent-600" />
                      ) : (
                        <FileText className="h-5 w-5 shrink-0 text-navy-700" />
                      )}
                      <div className="space-y-1">
                        <p className="font-semibold text-navy-900">
                          {selectedEvidence.fileName || selectedEvidence.label}
                        </p>
                        <p className="text-[11px] text-gray-500">
                          Type: {selectedEvidence.type}
                          {selectedEvidence.artifactRef
                            ? ` · Ref ${selectedEvidence.artifactRef}`
                            : ''}
                        </p>
                      </div>
                    </div>
                    <p className="mt-3 rounded-lg bg-gray-50 p-2.5 text-[11px] leading-relaxed text-gray-600">
                      {selectedEvidence.previewSummary ||
                        'Encrypted attachment ready for Flask presigned URL download and forensic inspection.'}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <p className="mt-6 text-center text-xs text-gray-400">
                Select an evidence item on the left to preview.
              </p>
            )}
          </div>
        </div>

        {/* 3 & 4. Investigation Status & Admin Remarks */}
        <form
          onSubmit={handleSave}
          className="mt-5 space-y-3 border-t border-gray-100 pt-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-gray-500">
                3. Investigation Status
              </h4>
              <select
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
                Recorded Outcome:{' '}
                <strong>{decisionOptions[statusInput] || statusInput}</strong>
              </div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-gray-500">
                Investigation Notes
              </h4>
              <textarea
                rows={3}
                value={investigationNotes}
                onChange={(e) => setInvestigationNotes(e.target.value)}
                className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs outline-none focus:border-navy-400"
              />
            </div>
            <div>
              <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-gray-500">
                4. Admin Remarks
              </h4>
              <textarea
                rows={3}
                value={adminRemarks}
                onChange={(e) => setAdminRemarks(e.target.value)}
                placeholder="Enter official admin remarks and decision justification…"
                className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs outline-none focus:border-navy-400"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" variant="primary" size="sm" icon={ShieldCheck}>
              Save Status &amp; Admin Remarks
            </Button>
          </div>
        </form>

        {/* 5. Decision History & Blacklist Gate */}
        <div className="mt-5 grid gap-5 border-t border-gray-100 pt-4 lg:grid-cols-12">
          {/* Decision History Timeline */}
          <div className="lg:col-span-6 space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-500">
              5. Decision History ({decisionHistory.length})
            </h4>
            {decisionHistory.length === 0 ? (
              <p className="rounded-xl bg-gray-50 p-3 text-xs text-gray-500">
                No decision transitions logged yet.
              </p>
            ) : (
              <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
                {decisionHistory.map((item, idx) => (
                  <div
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

          {/* Blacklist Enforcement Gate */}
          <div className="lg:col-span-6 rounded-xl border border-gray-200 bg-gray-50 p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-navy-900">
                Blacklist Governance Gate
              </h4>
              {report.blacklisted ? (
                <Badge color="danger" size="sm">
                  Blacklisted ({report.blacklistId})
                </Badge>
              ) : report.status === 'Confirmed Fraud' && verifiedEvidenceCount > 0 ? (
                <Badge color="success" size="sm">
                  <CheckCircle2 className="h-3 w-3" /> Eligible
                </Badge>
              ) : (
                <Badge color="warning" size="sm">Blocked on Evidence</Badge>
              )}
            </div>

            {report.blacklisted ? (
              <p className="text-xs text-gray-600">
                Entity has been committed to confirmed Blacklist record{' '}
                <strong className="font-mono text-navy-900">{report.blacklistId}</strong>.
              </p>
            ) : (
              <>
                <p className="text-xs text-gray-600">
                  Gate checks: Verified Evidence ({verifiedEvidenceCount > 0 ? 'Met' : 'Not Met'}) · Confirmed Fraud Status ({report.status === 'Confirmed Fraud' ? 'Met' : 'Not Met'}).
                </p>
                <input
                  type="text"
                  value={blacklistReason}
                  onChange={(e) => setBlacklistReason(e.target.value)}
                  disabled={
                    report.status !== 'Confirmed Fraud' || verifiedEvidenceCount === 0
                  }
                  placeholder="Confirmed blacklist reason (min 12 chars)…"
                  className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-xs outline-none disabled:bg-gray-100"
                />
                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    icon={Ban}
                    disabled={
                      report.status !== 'Confirmed Fraud' || verifiedEvidenceCount === 0
                    }
                    onClick={handleBlacklist}
                  >
                    Commit to Blacklist
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
