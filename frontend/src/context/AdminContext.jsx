import { createContext, useContext, useState, useMemo, useCallback } from 'react';
import { useAuth } from './AuthContext';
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

const AdminContext = createContext(null);

function formatAuditTimestamp() {
  const now = new Date();
  const datePart = now.toISOString().slice(0, 10);
  const timePart = now.toTimeString().slice(0, 8);
  return `${datePart} ${timePart} IST`;
}

export function AdminProvider({ children }) {
  const { user } = useAuth();
  const adminName = user?.name || 'Admin User';

  const [candidates, setCandidates] = useState(INITIAL_ADMIN_CANDIDATES);
  const [hrUsers, setHrUsers] = useState(INITIAL_ADMIN_HR);
  const [companies, setCompanies] = useState(INITIAL_ADMIN_COMPANIES);
  const [verificationRequests, setVerificationRequests] = useState(INITIAL_VERIFICATION_REQUESTS);
  const [fraudReports, setFraudReports] = useState(INITIAL_FRAUD_REPORTS);
  const [blacklist, setBlacklist] = useState(INITIAL_BLACKLIST);
  const [auditLogs, setAuditLogs] = useState(INITIAL_AUDIT_LOGS);
  const [notifications, setNotifications] = useState(INITIAL_ADMIN_NOTIFICATIONS);
  const [settings, setSettings] = useState({
    requireEvidenceBeforeBlacklist: true,
    requireAdminCompanyApproval: true,
    aiFraudThreshold: 70,
    autoFlagLookalikeDomains: true,
    auditRetentionDays: 365,
    notifyHighRiskFraud: true,
    notifyCompanyRegistrations: true,
    notifyBlacklistAppeals: true,
  });

  const recordAuditLog = useCallback(
    ({ category, action, target, details, severity = 'info' }) => {
      const entry = {
        id: `AUD-${Math.floor(1100 + Math.random() * 8800)}`,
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

  /* ── Overview Metrics ── */
  const stats = useMemo(() => {
    const totalCandidates = candidates.length;
    const totalHR = hrUsers.length;
    const totalCompanies = companies.length;
    const totalUsers = totalCandidates + totalHR + totalCompanies;

    const totalOffers =
      companies.reduce((sum, c) => sum + c.offersIssued, 0) +
      verificationRequests.filter((r) => r.type === 'Offer Verification').length;

    const verifiedOffers =
      companies.reduce((sum, c) => sum + c.verifiedOffers, 0) +
      verificationRequests.filter((r) => r.type === 'Offer Verification' && r.status === 'Approved')
        .length;

    const pendingVerifications = verificationRequests.filter((r) => r.status === 'Pending').length;
    const totalFraudReports = fraudReports.length;
    const openFraudReports = fraudReports.filter(
      (f) => f.status === 'Submitted' || f.status === 'Under Investigation',
    ).length;
    const confirmedFraudReports = fraudReports.filter(
      (f) => f.status === 'Confirmed Fraud',
    ).length;
    const activeBlacklist = blacklist.filter(
      (b) => b.appealStatus !== 'Reinstated / Removed',
    ).length;

    return {
      totalUsers,
      totalCandidates,
      totalHR,
      totalCompanies,
      verifiedCompanies: companies.filter((c) => c.verificationStatus === 'Verified').length,
      pendingCompanies: companies.filter((c) => c.verificationStatus === 'Pending Approval').length,
      totalOffers,
      verifiedOffers,
      pendingVerifications,
      totalFraudReports,
      openFraudReports,
      confirmedFraudReports,
      activeBlacklist,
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
        prev.map((c) =>
          c.id === companyId
            ? {
                ...c,
                verificationStatus: decision,
                approvedByAdmin: isApproved,
                reviewedBy: adminName,
                reviewNote: finalNote,
              }
            : c,
        ),
      );

      setVerificationRequests((prev) =>
        prev.map((r) =>
          r.type === 'Company Registration' && r.companyId === companyId
            ? {
                ...r,
                status: isApproved ? 'Approved' : 'Rejected',
                adminNote: finalNote,
              }
            : r,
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
        prev.map((r) =>
          r.id === requestId ? { ...r, status: decision, adminNote: finalNote } : r,
        ),
      );

      if (target.type === 'Company Registration' && target.companyId) {
        setCompanies((prev) =>
          prev.map((c) =>
            c.id === target.companyId
              ? {
                  ...c,
                  verificationStatus: isApproved ? 'Verified' : 'Rejected',
                  approvedByAdmin: isApproved,
                  reviewedBy: adminName,
                  reviewNote: finalNote,
                }
              : c,
          ),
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

      const updatedEvidence = report.evidence.map((ev) =>
        ev.id === evidenceId ? { ...ev, verified: !ev.verified } : ev,
      );
      const anyVerified = updatedEvidence.some((ev) => ev.verified);
      const toggled = updatedEvidence.find((ev) => ev.id === evidenceId);

      await updateFraudReportApi(reportId, {
        evidence: updatedEvidence,
        evidenceReviewed: anyVerified,
      });

      setFraudReports((prev) =>
        prev.map((f) =>
          f.id === reportId
            ? {
                ...f,
                evidence: updatedEvidence,
                evidenceReviewed: anyVerified,
              }
            : f,
        ),
      );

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
    [fraudReports, recordAuditLog],
  );

  const addFraudEvidence = useCallback(
    async (reportId, label, type = 'Admin Investigation Finding') => {
      const report = fraudReports.find((f) => f.id === reportId);
      if (!report || !label.trim()) return null;

      const newEvidence = {
        id: `EV-${Math.floor(600 + Math.random() * 390)}`,
        label: label.trim(),
        type,
        verified: true,
      };

      const updatedEvidence = [...report.evidence, newEvidence];
      await updateFraudReportApi(reportId, {
        evidence: updatedEvidence,
        evidenceReviewed: true,
      });

      setFraudReports((prev) =>
        prev.map((f) =>
          f.id === reportId
            ? {
                ...f,
                evidence: updatedEvidence,
                evidenceReviewed: true,
              }
            : f,
        ),
      );

      recordAuditLog({
        category: 'Fraud Investigation',
        action: 'Added Verified Evidence',
        target: `${reportId} (${report.reportedEntity})`,
        details: `Attached investigator artifact: ${label.trim()}`,
        severity: 'info',
      });

      return newEvidence;
    },
    [fraudReports, recordAuditLog],
  );

  const updateFraudInvestigation = useCallback(
    async (reportId, { status, adminDecision, investigationNotes, adminDecisionNote }) => {
      const report = fraudReports.find((f) => f.id === reportId);
      if (!report) throw new Error('Fraud report not found');

      const hasVerifiedEvidence = report.evidence.some((ev) => ev.verified);
      if (status === 'Confirmed Fraud' && !hasVerifiedEvidence) {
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

      const newHistoryEntry = {
        timestamp: formatAuditTimestamp(),
        decision: payload.adminDecision,
        remarks:
          payload.adminDecisionNote ||
          payload.investigationNotes ||
          `Investigation status updated to ${payload.status}.`,
        actor: adminName,
      };

      const nextPayload = {
        ...payload,
        decisionHistory: [...(report.decisionHistory || []), newHistoryEntry],
      };

      await updateFraudReportApi(reportId, nextPayload);

      setFraudReports((prev) =>
        prev.map((f) => (f.id === reportId ? { ...f, ...nextPayload } : f)),
      );

      recordAuditLog({
        category: 'Fraud Investigation',
        action: `Recorded Decision: ${payload.adminDecision}`,
        target: `${reportId} (${report.reportedEntity})`,
        details:
          payload.adminDecisionNote ||
          payload.investigationNotes ||
          `Case status updated to ${payload.status}.`,
        severity:
          payload.status === 'Confirmed Fraud'
            ? 'danger'
            : payload.status === 'Dismissed'
              ? 'info'
              : 'warning',
      });

      return payload;
    },
    [fraudReports, adminName, recordAuditLog],
  );

  /* ── Blacklist Management (Strictly Requires Confirmed Fraud + Evidence) ── */
  const blacklistFromFraudReport = useCallback(
    async (reportId, { reason, entityName, entityType, identifier }) => {
      const report = fraudReports.find((f) => f.id === reportId);
      if (!report) {
        throw new Error('Select an existing investigated fraud report before blacklisting.');
      }
      if (report.blacklisted) {
        throw new Error(`Case ${reportId} has already been committed to the blacklist.`);
      }
      if (report.status !== 'Confirmed Fraud' || report.adminDecision !== 'Confirmed Fraud') {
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
      if (!reason || reason.trim().length < 12) {
        throw new Error('Provide a detailed confirmed reason (at least 12 characters).');
      }

      const today = new Date().toISOString().slice(0, 10);
      const newEntryPayload = {
        entityName: (entityName || report.reportedEntity).trim(),
        entityType: entityType || report.entityType,
        identifier: (identifier || report.reportedEntity).trim(),
        fraudReportId: report.id,
        reason: reason.trim(),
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
            note: reason.trim(),
          },
        ],
      };

      const saved = await commitBlacklistCaseApi(newEntryPayload);

      setBlacklist((prev) => [saved, ...prev]);
      setFraudReports((prev) =>
        prev.map((f) =>
          f.id === report.id
            ? { ...f, blacklisted: true, blacklistId: saved.id }
            : f,
        ),
      );

      // Sync account status if matching an HR or Candidate identifier
      const idLower = saved.identifier.toLowerCase();
      setHrUsers((prev) =>
        prev.map((h) =>
          h.email.toLowerCase() === idLower ? { ...h, accountStatus: 'Blacklisted' } : h,
        ),
      );
      setCandidates((prev) =>
        prev.map((c) =>
          c.email.toLowerCase() === idLower ? { ...c, accountStatus: 'Blacklisted' } : c,
        ),
      );

      recordAuditLog({
        category: 'Blacklist Action',
        action: 'Committed Confirmed Blacklist Entry',
        target: `${saved.id} (${saved.entityName})`,
        details: `Linked to confirmed case ${report.id} with ${verifiedEvidence.length} verified evidence item(s). Reason: ${saved.reason}`,
        severity: 'danger',
      });

      return saved;
    },
    [fraudReports, adminName, recordAuditLog],
  );

  const updateBlacklistAppeal = useCallback(
    async (blacklistId, { appealStatus, appealNote }) => {
      const target = blacklist.find((b) => b.id === blacklistId);
      if (!target) return null;

      await updateBlacklistAppealApi(blacklistId, appealStatus, appealNote);
      const today = new Date().toISOString().slice(0, 10);
      const finalNote = appealNote?.trim() || `Appeal status updated to ${appealStatus}.`;

      setBlacklist((prev) =>
        prev.map((b) =>
          b.id === blacklistId
            ? {
                ...b,
                appealStatus,
                appealNote: finalNote,
                investigationHistory: [
                  ...b.investigationHistory,
                  {
                    date: today,
                    actor: adminName,
                    action: `Appeal: ${appealStatus}`,
                    note: finalNote,
                  },
                ],
              }
            : b,
        ),
      );

      if (appealStatus === 'Reinstated / Removed') {
        const idLower = target.identifier.toLowerCase();
        setHrUsers((prev) =>
          prev.map((h) =>
            h.email.toLowerCase() === idLower ? { ...h, accountStatus: 'Active' } : h,
          ),
        );
        setCandidates((prev) =>
          prev.map((c) =>
            c.email.toLowerCase() === idLower ? { ...c, accountStatus: 'Active' } : c,
          ),
        );
      }

      recordAuditLog({
        category: 'Blacklist Action',
        action: `Updated Appeal Status: ${appealStatus}`,
        target: `${blacklistId} (${target.entityName})`,
        details: finalNote,
        severity: appealStatus === 'Reinstated / Removed' ? 'success' : 'warning',
      });

      return { blacklistId, appealStatus, appealNote: finalNote };
    },
    [blacklist, adminName, recordAuditLog],
  );

  const appendBlacklistInvestigationNote = useCallback(
    async (blacklistId, note) => {
      const target = blacklist.find((b) => b.id === blacklistId);
      if (!target || !note.trim()) return;

      const today = new Date().toISOString().slice(0, 10);
      setBlacklist((prev) =>
        prev.map((b) =>
          b.id === blacklistId
            ? {
                ...b,
                investigationHistory: [
                  ...b.investigationHistory,
                  {
                    date: today,
                    actor: adminName,
                    action: 'Investigation Log Added',
                    note: note.trim(),
                  },
                ],
              }
            : b,
        ),
      );

      recordAuditLog({
        category: 'Blacklist Action',
        action: 'Appended Blacklist History',
        target: `${blacklistId} (${target.entityName})`,
        details: note.trim(),
        severity: 'info',
      });
    },
    [blacklist, adminName, recordAuditLog],
  );

  /* ── User Account Management (Candidates & HR) ── */
  const updateCandidateStatus = useCallback(
    async (candidateId, accountStatus, reason = '') => {
      if (accountStatus === 'Blacklisted') {
        throw new Error(
          'Direct blacklisting from Manage Candidates is disabled. Use Fraud Reports & Blacklist Management with verified evidence.',
        );
      }
      const target = candidates.find((c) => c.id === candidateId);
      if (!target) return;

      await updateAccountStatusApi('candidate', candidateId, accountStatus, reason);
      setCandidates((prev) =>
        prev.map((c) => (c.id === candidateId ? { ...c, accountStatus } : c)),
      );

      recordAuditLog({
        category: 'User Management',
        action: `Set Candidate Status: ${accountStatus}`,
        target: `${candidateId} (${target.name})`,
        details: reason.trim() || `Account status changed from ${target.accountStatus} to ${accountStatus}.`,
        severity: accountStatus === 'Suspended' ? 'warning' : 'info',
      });
    },
    [candidates, recordAuditLog],
  );

  const updateHRStatus = useCallback(
    async (hrId, accountStatus, reason = '') => {
      if (accountStatus === 'Blacklisted') {
        throw new Error(
          'Direct blacklisting from Manage HR is disabled. Use Fraud Reports & Blacklist Management with verified evidence.',
        );
      }
      const target = hrUsers.find((h) => h.id === hrId);
      if (!target) return;

      await updateAccountStatusApi('hr', hrId, accountStatus, reason);
      setHrUsers((prev) =>
        prev.map((h) => (h.id === hrId ? { ...h, accountStatus } : h)),
      );

      recordAuditLog({
        category: 'User Management',
        action: `Set HR Account Status: ${accountStatus}`,
        target: `${hrId} (${target.name})`,
        details: reason.trim() || `HR account status changed from ${target.accountStatus} to ${accountStatus}.`,
        severity: accountStatus === 'Suspended' ? 'warning' : 'info',
      });
    },
    [hrUsers, recordAuditLog],
  );

  /* ── Admin Settings ── */
  const updateSettings = useCallback(
    async (nextSettings) => {
      const enforced = {
        ...nextSettings,
        // Safeguards always remain enabled by platform policy
        requireEvidenceBeforeBlacklist: true,
        requireAdminCompanyApproval: true,
      };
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

  /* ── Notifications ── */
  const markNotificationRead = useCallback((id) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n)),
    );
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications],
  );

  const value = {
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
  };

  return <AdminContext.Provider value={value}>{children}</AdminContext.Provider>;
}

export function useAdmin() {
  const ctx = useContext(AdminContext);
  if (!ctx) throw new Error('useAdmin must be used inside <AdminProvider>');
  return ctx;
}

export function useOptionalAdmin() {
  return useContext(AdminContext);
}
