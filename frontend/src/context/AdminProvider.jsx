import { useCallback, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';
import { AdminContext } from './AdminContext';
import {
  INITIAL_ADMIN_CANDIDATES,
  INITIAL_ADMIN_HR,
  INITIAL_ADMIN_COMPANIES,
  INITIAL_VERIFICATION_REQUESTS,
  INITIAL_FRAUD_REPORTS,
  INITIAL_BLACKLIST,
  INITIAL_AUDIT_LOGS,
  INITIAL_ADMIN_NOTIFICATIONS,
  updateCompanyVerificationApi,
  resolveVerificationRequestApi,
  updateFraudReportApi,
  commitBlacklistCaseApi,
  updateBlacklistAppealApi,
  updateAccountStatusApi,
  saveAdminSettingsApi,
} from '../services/admin';
import useNotifications from '../hooks/useNotifications';
import {
  countWhere,
  createDisplayId,
  toIsoDate,
  updateWhere,
} from '../utils/helpers';

const DEFAULT_ADMIN_NAME = 'Admin User';
const MIN_BLACKLIST_REASON_LENGTH = 12;

const STATUS_CONFIRMED_FRAUD = 'Confirmed Fraud';
const STATUS_DISMISSED = 'Dismissed';
const STATUS_BLACKLISTED = 'Blacklisted';
const STATUS_SUSPENDED = 'Suspended';
const APPEAL_REINSTATED = 'Reinstated / Removed';
const REQUEST_TYPE_COMPANY = 'Company Registration';
const REQUEST_TYPE_OFFER = 'Offer Verification';

const DEFAULT_ADMIN_SETTINGS = {
  requireEvidenceBeforeBlacklist: true,
  requireAdminCompanyApproval: true,
  aiFraudThreshold: 70,
  autoFlagLookalikeDomains: true,
  auditRetentionDays: 365,
  notifyHighRiskFraud: true,
  notifyCompanyRegistrations: true,
  notifyBlacklistAppeals: true,
};

// Safeguards that always remain enabled by platform policy, whatever is submitted.
const ENFORCED_SETTINGS = Object.freeze({
  requireEvidenceBeforeBlacklist: true,
  requireAdminCompanyApproval: true,
});

/**
 * Wording that differs between the two kinds of managed user accounts.
 * @type {Readonly<Record<'candidate'|'hr', {screen: string, action: string, subject: string}>>}
 */
const ACCOUNT_KINDS = Object.freeze({
  candidate: {
    screen: 'Manage Candidates',
    action: 'Set Candidate Status',
    subject: 'Account status',
  },
  hr: {
    screen: 'Manage HR',
    action: 'Set HR Account Status',
    subject: 'HR account status',
  },
});

/**
 * Timestamp used in audit and decision trails, e.g. `2026-11-30 14:05:09 IST`.
 * @returns {string} Formatted timestamp.
 */
function formatAuditTimestamp() {
  const now = new Date();
  const timePart = now.toTimeString().slice(0, 8);
  return `${toIsoDate(now)} ${timePart} IST`;
}

/**
 * Audit severity for a recorded fraud investigation decision.
 * @param {string} status - Investigation status after the decision.
 * @returns {'danger'|'info'|'warning'} Severity level.
 */
function fraudDecisionSeverity(status) {
  if (status === STATUS_CONFIRMED_FRAUD) return 'danger';
  if (status === STATUS_DISMISSED) return 'info';
  return 'warning';
}

/**
 * Enforce the due-process rules for blacklisting from a fraud report.
 * @param {Object|undefined} report - Fraud report the blacklist entry is based on.
 * @param {string} reportId - Requested report identifier (for error messages).
 * @param {string} reason - Confirmed blacklist reason supplied by the admin.
 * @returns {Object[]} The report's verified evidence items.
 * @throws {Error} When any precondition for blacklisting is not met.
 */
function assertBlacklistable(report, reportId, reason) {
  if (!report) {
    throw new Error('Select an existing investigated fraud report before blacklisting.');
  }
  if (report.blacklisted) {
    throw new Error(`Case ${reportId} has already been committed to the blacklist.`);
  }
  if (
    report.status !== STATUS_CONFIRMED_FRAUD ||
    report.adminDecision !== STATUS_CONFIRMED_FRAUD
  ) {
    throw new Error(
      'Allegation-only blacklisting is prohibited. Complete investigation and mark the case as Confirmed Fraud first.',
    );
  }

  const verifiedEvidence = report.evidence.filter((ev) => ev.verified);
  if (!report.evidenceReviewed || verifiedEvidence.length === 0) {
    throw new Error(
      'Verified supporting evidence is required before any entity can be blacklisted.',
    );
  }
  if (!reason || reason.trim().length < MIN_BLACKLIST_REASON_LENGTH) {
    throw new Error(
      `Provide a detailed confirmed reason (at least ${MIN_BLACKLIST_REASON_LENGTH} characters).`,
    );
  }
  return verifiedEvidence;
}

/**
 * Provides the admin console's users, companies, verification queue, fraud
 * investigations, blacklist, audit trail, settings and notifications.
 * Every mutating action also records an audit log entry.
 * @param {{children: import('react').ReactNode}} props - Component props.
 * @returns {import('react').JSX.Element} Context provider wrapping `children`.
 */
export function AdminProvider({ children }) {
  const { user } = useAuth();
  const adminName = user?.name || DEFAULT_ADMIN_NAME;

  const [candidates, setCandidates] = useState(INITIAL_ADMIN_CANDIDATES);
  const [hrUsers, setHrUsers] = useState(INITIAL_ADMIN_HR);
  const [companies, setCompanies] = useState(INITIAL_ADMIN_COMPANIES);
  const [verificationRequests, setVerificationRequests] = useState(INITIAL_VERIFICATION_REQUESTS);
  const [fraudReports, setFraudReports] = useState(INITIAL_FRAUD_REPORTS);
  const [blacklist, setBlacklist] = useState(INITIAL_BLACKLIST);
  const [auditLogs, setAuditLogs] = useState(INITIAL_AUDIT_LOGS);
  const [settings, setSettings] = useState(DEFAULT_ADMIN_SETTINGS);
  const { notifications, unreadCount, markNotificationRead, markAllNotificationsRead } =
    useNotifications(INITIAL_ADMIN_NOTIFICATIONS);

  /* ── Shared internals ── */

  /** Prepend an entry to the audit trail, attributed to the signed-in admin. */
  const recordAuditLog = useCallback(
    ({ category, action, target, details, severity = 'info' }) => {
      const entry = {
        id: createDisplayId('AUD', 1100, 8800),
        timestamp: formatAuditTimestamp(),
        actor: adminName,
        role: 'Admin',
        category,
        action,
        target,
        details,
        severity,
      };
      setAuditLogs((prev) => [entry, ...prev]);
      return entry;
    },
    [adminName],
  );

  /** Set the account status of any HR user or candidate whose email matches. */
  const syncAccountStatusByEmail = useCallback((identifier, accountStatus) => {
    const email = identifier.toLowerCase();
    const matchesEmail = (account) => account.email.toLowerCase() === email;
    setHrUsers((prev) => updateWhere(prev, matchesEmail, { accountStatus }));
    setCandidates((prev) => updateWhere(prev, matchesEmail, { accountStatus }));
  }, []);

  /** Append a dated, admin-attributed step to a blacklist entry's history. */
  const appendBlacklistHistory = useCallback(
    (blacklistId, { action, note }, extraFields = {}) => {
      const step = { date: toIsoDate(), actor: adminName, action, note };
      setBlacklist((prev) =>
        updateWhere(
          prev,
          (b) => b.id === blacklistId,
          (b) => ({
            ...extraFields,
            investigationHistory: [...b.investigationHistory, step],
          }),
        ),
      );
    },
    [adminName],
  );

  /** Persist a fraud report's evidence list and mirror it in local state. */
  const saveFraudEvidence = useCallback(async (reportId, evidence, evidenceReviewed) => {
    const changes = { evidence, evidenceReviewed };
    await updateFraudReportApi(reportId, changes);
    setFraudReports((prev) => updateWhere(prev, (f) => f.id === reportId, changes));
  }, []);

  /* ── Overview Metrics ── */
  const stats = useMemo(() => {
    const totalCandidates = candidates.length;
    const totalHR = hrUsers.length;
    const totalCompanies = companies.length;
    const isOfferRequest = (r) => r.type === REQUEST_TYPE_OFFER;

    return {
      totalUsers: totalCandidates + totalHR + totalCompanies,
      totalCandidates,
      totalHR,
      totalCompanies,
      verifiedCompanies: countWhere(companies, (c) => c.verificationStatus === 'Verified'),
      pendingCompanies: countWhere(
        companies,
        (c) => c.verificationStatus === 'Pending Approval',
      ),
      totalOffers:
        companies.reduce((sum, c) => sum + c.offersIssued, 0) +
        countWhere(verificationRequests, isOfferRequest),
      verifiedOffers:
        companies.reduce((sum, c) => sum + c.verifiedOffers, 0) +
        countWhere(
          verificationRequests,
          (r) => isOfferRequest(r) && r.status === 'Approved',
        ),
      pendingVerifications: countWhere(verificationRequests, (r) => r.status === 'Pending'),
      totalFraudReports: fraudReports.length,
      openFraudReports: countWhere(
        fraudReports,
        (f) => f.status === 'Submitted' || f.status === 'Under Investigation',
      ),
      confirmedFraudReports: countWhere(
        fraudReports,
        (f) => f.status === STATUS_CONFIRMED_FRAUD,
      ),
      activeBlacklist: countWhere(blacklist, (b) => b.appealStatus !== APPEAL_REINSTATED),
    };
  }, [candidates, hrUsers, companies, verificationRequests, fraudReports, blacklist]);

  /* ── Company Verification Management ── */
  const reviewCompanyVerification = useCallback(
    async (companyId, decision, reviewNote = '') => {
      const target = companies.find((c) => c.id === companyId);
      if (!target) return null;

      const res = await updateCompanyVerificationApi(companyId, decision, reviewNote);
      const isApproved = decision === 'Verified';
      const defaultNote = isApproved
        ? `Approved by ${adminName} after corporate registry and domain checks.`
        : `Rejected by ${adminName}: corporate credentials did not satisfy verification requirements.`;
      const finalNote = reviewNote.trim() || defaultNote;

      setCompanies((prev) =>
        updateWhere(prev, (c) => c.id === companyId, {
          verificationStatus: decision,
          approvedByAdmin: isApproved,
          reviewedBy: adminName,
          reviewNote: finalNote,
        }),
      );

      setVerificationRequests((prev) =>
        updateWhere(
          prev,
          (r) => r.type === REQUEST_TYPE_COMPANY && r.companyId === companyId,
          { status: isApproved ? 'Approved' : 'Rejected', adminNote: finalNote },
        ),
      );

      recordAuditLog({
        category: 'Company Verification',
        action: isApproved ? 'Approved Company Verification' : 'Rejected Company Registration',
        target: `${companyId} (${target.companyName})`,
        details: finalNote,
        severity: isApproved ? 'success' : 'warning',
      });

      return res;
    },
    [companies, adminName, recordAuditLog],
  );

  /* ── Verification Requests Queue ── */
  const resolveVerificationRequest = useCallback(
    async (requestId, decision, adminNote = '') => {
      const target = verificationRequests.find((r) => r.id === requestId);
      if (!target) return null;

      const res = await resolveVerificationRequestApi(requestId, decision, adminNote);
      const isApproved = decision === 'Approved';
      const finalNote =
        adminNote.trim() ||
        `${decision} by ${adminName} after verification artifact inspection.`;

      setVerificationRequests((prev) =>
        updateWhere(prev, (r) => r.id === requestId, {
          status: decision,
          adminNote: finalNote,
        }),
      );

      if (target.type === REQUEST_TYPE_COMPANY && target.companyId) {
        setCompanies((prev) =>
          updateWhere(prev, (c) => c.id === target.companyId, {
            verificationStatus: isApproved ? 'Verified' : 'Rejected',
            approvedByAdmin: isApproved,
            reviewedBy: adminName,
            reviewNote: finalNote,
          }),
        );
      }

      recordAuditLog({
        category: 'Verification Request',
        action: `${decision} ${target.type}`,
        target: `${target.id} (${target.entityName})`,
        details: finalNote,
        severity: isApproved ? 'success' : 'warning',
      });

      return res;
    },
    [verificationRequests, adminName, recordAuditLog],
  );

  /* ── Fraud Investigation & Evidence Review ── */
  const toggleEvidenceVerified = useCallback(
    async (reportId, evidenceId) => {
      const report = fraudReports.find((f) => f.id === reportId);
      if (!report) return;

      const updatedEvidence = updateWhere(
        report.evidence,
        (ev) => ev.id === evidenceId,
        (ev) => ({ verified: !ev.verified }),
      );
      const anyVerified = updatedEvidence.some((ev) => ev.verified);
      const toggled = updatedEvidence.find((ev) => ev.id === evidenceId);

      await saveFraudEvidence(reportId, updatedEvidence, anyVerified);

      recordAuditLog({
        category: 'Fraud Investigation',
        action: toggled?.verified ? 'Verified Evidence Item' : 'Unmarked Evidence Item',
        target: `${reportId} · ${evidenceId}`,
        details: `${toggled?.label || 'Evidence artifact'} marked ${
          toggled?.verified ? 'verified' : 'unverified'
        }.`,
        severity: 'info',
      });
    },
    [fraudReports, saveFraudEvidence, recordAuditLog],
  );

  const addFraudEvidence = useCallback(
    async (reportId, label, type = 'Admin Investigation Finding') => {
      const report = fraudReports.find((f) => f.id === reportId);
      const trimmedLabel = report ? label.trim() : '';
      if (!trimmedLabel) return null;

      const newEvidence = {
        id: createDisplayId('EV', 600, 390),
        label: trimmedLabel,
        type,
        verified: true,
      };

      await saveFraudEvidence(reportId, [...report.evidence, newEvidence], true);

      recordAuditLog({
        category: 'Fraud Investigation',
        action: 'Added Verified Evidence',
        target: `${reportId} (${report.reportedEntity})`,
        details: `Attached investigator artifact: ${trimmedLabel}`,
        severity: 'info',
      });

      return newEvidence;
    },
    [fraudReports, saveFraudEvidence, recordAuditLog],
  );

  const updateFraudInvestigation = useCallback(
    async (reportId, { status, adminDecision, investigationNotes, adminDecisionNote }) => {
      const report = fraudReports.find((f) => f.id === reportId);
      if (!report) throw new Error('Fraud report not found');

      const hasVerifiedEvidence = report.evidence.some((ev) => ev.verified);
      if (status === STATUS_CONFIRMED_FRAUD && !hasVerifiedEvidence) {
        throw new Error(
          'Due-process check failed: Verify at least one piece of supporting evidence before confirming fraud.',
        );
      }

      const payload = {
        status: status || report.status,
        adminDecision: adminDecision || report.adminDecision,
        investigationNotes:
          investigationNotes !== undefined ? investigationNotes : report.investigationNotes,
        adminDecisionNote:
          adminDecisionNote !== undefined ? adminDecisionNote : report.adminDecisionNote,
      };
      const remarks = payload.adminDecisionNote || payload.investigationNotes;

      const nextPayload = {
        ...payload,
        decisionHistory: [
          ...(report.decisionHistory || []),
          {
            timestamp: formatAuditTimestamp(),
            decision: payload.adminDecision,
            remarks: remarks || `Investigation status updated to ${payload.status}.`,
            actor: adminName,
          },
        ],
      };

      await updateFraudReportApi(reportId, nextPayload);

      setFraudReports((prev) => updateWhere(prev, (f) => f.id === reportId, nextPayload));

      recordAuditLog({
        category: 'Fraud Investigation',
        action: `Recorded Decision: ${payload.adminDecision}`,
        target: `${reportId} (${report.reportedEntity})`,
        details: remarks || `Case status updated to ${payload.status}.`,
        severity: fraudDecisionSeverity(payload.status),
      });

      return payload;
    },
    [fraudReports, adminName, recordAuditLog],
  );

  /* ── Blacklist Management (Strictly Requires Confirmed Fraud + Evidence) ── */
  const blacklistFromFraudReport = useCallback(
    async (reportId, { reason, entityName, entityType, identifier }) => {
      const report = fraudReports.find((f) => f.id === reportId);
      const verifiedEvidence = assertBlacklistable(report, reportId, reason);

      const today = toIsoDate();
      const confirmedReason = reason.trim();
      const saved = await commitBlacklistCaseApi({
        entityName: (entityName || report.reportedEntity).trim(),
        entityType: entityType || report.entityType,
        identifier: (identifier || report.reportedEntity).trim(),
        fraudReportId: report.id,
        reason: confirmedReason,
        confirmedBy: adminName,
        appealStatus: 'No Appeal',
        appealNote: 'Awaiting eligibility window; entity may submit formal appeal with counter-evidence.',
        evidence: verifiedEvidence.map((ev) => `${ev.label} (${ev.type})`),
        investigationHistory: [
          {
            date: report.submittedAt,
            actor: report.reporter,
            action: 'Fraud Report Submitted',
            note: report.summary,
          },
          {
            date: today,
            actor: adminName,
            action: 'Evidence Reviewed & Fraud Confirmed',
            note:
              report.adminDecisionNote ||
              report.investigationNotes ||
              `Verified ${verifiedEvidence.length} evidence item(s).`,
          },
          {
            date: today,
            actor: adminName,
            action: 'Blacklisted (Confirmed)',
            note: confirmedReason,
          },
        ],
      });

      setBlacklist((prev) => [saved, ...prev]);
      setFraudReports((prev) =>
        updateWhere(prev, (f) => f.id === report.id, {
          blacklisted: true,
          blacklistId: saved.id,
        }),
      );

      // Sync account status if the identifier matches an HR or candidate email.
      syncAccountStatusByEmail(saved.identifier, STATUS_BLACKLISTED);

      recordAuditLog({
        category: 'Blacklist Action',
        action: 'Committed Confirmed Blacklist Entry',
        target: `${saved.id} (${saved.entityName})`,
        details: `Linked to confirmed case ${report.id} with ${verifiedEvidence.length} verified evidence item(s). Reason: ${saved.reason}`,
        severity: 'danger',
      });

      return saved;
    },
    [fraudReports, adminName, syncAccountStatusByEmail, recordAuditLog],
  );

  const updateBlacklistAppeal = useCallback(
    async (blacklistId, { appealStatus, appealNote }) => {
      const target = blacklist.find((b) => b.id === blacklistId);
      if (!target) return null;

      await updateBlacklistAppealApi(blacklistId, appealStatus, appealNote);
      const finalNote = appealNote?.trim() || `Appeal status updated to ${appealStatus}.`;
      const isReinstated = appealStatus === APPEAL_REINSTATED;

      appendBlacklistHistory(
        blacklistId,
        { action: `Appeal: ${appealStatus}`, note: finalNote },
        { appealStatus, appealNote: finalNote },
      );

      if (isReinstated) {
        syncAccountStatusByEmail(target.identifier, 'Active');
      }

      recordAuditLog({
        category: 'Blacklist Action',
        action: `Updated Appeal Status: ${appealStatus}`,
        target: `${blacklistId} (${target.entityName})`,
        details: finalNote,
        severity: isReinstated ? 'success' : 'warning',
      });

      return { blacklistId, appealStatus, appealNote: finalNote };
    },
    [blacklist, appendBlacklistHistory, syncAccountStatusByEmail, recordAuditLog],
  );

  const appendBlacklistInvestigationNote = useCallback(
    async (blacklistId, note) => {
      const target = blacklist.find((b) => b.id === blacklistId);
      const trimmedNote = target ? note.trim() : '';
      if (!trimmedNote) return;

      appendBlacklistHistory(blacklistId, {
        action: 'Investigation Log Added',
        note: trimmedNote,
      });

      recordAuditLog({
        category: 'Blacklist Action',
        action: 'Appended Blacklist History',
        target: `${blacklistId} (${target.entityName})`,
        details: trimmedNote,
        severity: 'info',
      });
    },
    [blacklist, appendBlacklistHistory, recordAuditLog],
  );

  /* ── User Account Management (Candidates & HR) ── */

  /** Shared implementation behind `updateCandidateStatus` and `updateHRStatus`. */
  const updateAccountStatus = useCallback(
    async (kind, accounts, setAccounts, accountId, accountStatus, reason) => {
      const { screen, action, subject } = ACCOUNT_KINDS[kind];
      if (accountStatus === STATUS_BLACKLISTED) {
        throw new Error(
          `Direct blacklisting from ${screen} is disabled. Use Fraud Reports & Blacklist Management with verified evidence.`,
        );
      }
      const target = accounts.find((account) => account.id === accountId);
      if (!target) return;

      await updateAccountStatusApi(kind, accountId, accountStatus, reason);
      setAccounts((prev) =>
        updateWhere(prev, (account) => account.id === accountId, { accountStatus }),
      );

      recordAuditLog({
        category: 'User Management',
        action: `${action}: ${accountStatus}`,
        target: `${accountId} (${target.name})`,
        details:
          reason.trim() ||
          `${subject} changed from ${target.accountStatus} to ${accountStatus}.`,
        severity: accountStatus === STATUS_SUSPENDED ? 'warning' : 'info',
      });
    },
    [recordAuditLog],
  );

  const updateCandidateStatus = useCallback(
    (candidateId, accountStatus, reason = '') =>
      updateAccountStatus(
        'candidate',
        candidates,
        setCandidates,
        candidateId,
        accountStatus,
        reason,
      ),
    [candidates, updateAccountStatus],
  );

  const updateHRStatus = useCallback(
    (hrId, accountStatus, reason = '') =>
      updateAccountStatus('hr', hrUsers, setHrUsers, hrId, accountStatus, reason),
    [hrUsers, updateAccountStatus],
  );

  /* ── Admin Settings ── */
  const updateSettings = useCallback(
    async (nextSettings) => {
      const enforced = { ...nextSettings, ...ENFORCED_SETTINGS };
      await saveAdminSettingsApi(enforced);
      setSettings(enforced);
      recordAuditLog({
        category: 'Settings',
        action: 'Updated Governance Settings',
        target: 'Platform Security Policy',
        details: `AI fraud threshold set to ${enforced.aiFraudThreshold}%; lookalike domain auto-flagging ${
          enforced.autoFlagLookalikeDomains ? 'enabled' : 'disabled'
        }.`,
        severity: 'info',
      });
      return enforced;
    },
    [recordAuditLog],
  );

  const value = useMemo(
    () => ({
      candidates,
      hrUsers,
      companies,
      verificationRequests,
      fraudReports,
      blacklist,
      auditLogs,
      notifications,
      unreadCount,
      settings,
      stats,
      reviewCompanyVerification,
      resolveVerificationRequest,
      toggleEvidenceVerified,
      addFraudEvidence,
      updateFraudInvestigation,
      blacklistFromFraudReport,
      updateBlacklistAppeal,
      appendBlacklistInvestigationNote,
      updateCandidateStatus,
      updateHRStatus,
      updateSettings,
      markNotificationRead,
      markAllNotificationsRead,
    }),
    [
      candidates,
      hrUsers,
      companies,
      verificationRequests,
      fraudReports,
      blacklist,
      auditLogs,
      notifications,
      unreadCount,
      settings,
      stats,
      reviewCompanyVerification,
      resolveVerificationRequest,
      toggleEvidenceVerified,
      addFraudEvidence,
      updateFraudInvestigation,
      blacklistFromFraudReport,
      updateBlacklistAppeal,
      appendBlacklistInvestigationNote,
      updateCandidateStatus,
      updateHRStatus,
      updateSettings,
      markNotificationRead,
      markAllNotificationsRead,
    ],
  );

  return <AdminContext.Provider value={value}>{children}</AdminContext.Provider>;
}
