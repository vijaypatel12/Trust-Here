import { createContext, useContext, useState, useMemo, useCallback } from 'react';
import {
  INITIAL_HR_CANDIDATES,
  INITIAL_HR_HISTORY,
  INITIAL_HR_FRAUD_ALERTS,
  INITIAL_HR_NOTIFICATIONS,
  requestCandidateCompensationConsent,
  updateOfferVerificationStatus,
  submitHrFraudAlert,
} from '../services/hr';

const HRContext = createContext(null);

export function HRProvider({ children }) {
  const [candidates, setCandidates] = useState(INITIAL_HR_CANDIDATES);
  const [history, setHistory] = useState(INITIAL_HR_HISTORY);
  const [fraudAlerts, setFraudAlerts] = useState(INITIAL_HR_FRAUD_ALERTS);
  const [notifications, setNotifications] = useState(INITIAL_HR_NOTIFICATIONS);

  /* Live Overview Metrics */
  const stats = useMemo(() => {
    const totalCandidates = candidates.length;
    const verifiedOffers = candidates.filter(
      (c) => c.verificationStatus === 'Verified',
    ).length;
    const pendingRequests = candidates.filter(
      (c) => c.consentStatus === 'Pending' || c.verificationStatus === 'Pending',
    ).length;
    const fraudAlertsCount = fraudAlerts.length;
    return {
      totalCandidates,
      verifiedOffers,
      pendingRequests,
      fraudAlertsCount,
    };
  }, [candidates, fraudAlerts]);

  /* Request compensation access permission from a candidate */
  const requestConsent = useCallback(
    async (candidateId, scope = 'Verified CTC & Bonus Breakdown', reason = 'Pre-joining compensation verification') => {
      const res = await requestCandidateCompensationConsent(candidateId, scope, reason);
      setCandidates((prev) =>
        prev.map((c) =>
          c.id === candidateId
            ? {
                ...c,
                consentStatus: res.consentStatus,
                consentScope: res.consentScope,
                consentRequestedAt: res.consentRequestedAt,
              }
            : c,
        ),
      );
      setNotifications((prev) => [
        {
          id: `HN-${Date.now()}`,
          title: 'Consent Request Sent',
          message: `Compensation access request sent for candidate ${candidateId}.`,
          time: 'Just now',
          read: false,
          link: '/hr/consent-requests',
        },
        ...prev,
      ]);
      return res;
    },
    [],
  );

  /* Update verification status for authorized offers */
  const updateVerification = useCallback(
    async (candidateId, newStatus, note, reviewer = 'Rahul Mehta') => {
      const target = candidates.find((c) => c.id === candidateId);
      if (!target || !target.authorizedToReview) {
        throw new Error('You are not authorized to modify external company offers.');
      }

      const res = await updateOfferVerificationStatus(target.offerId, newStatus, note);

      setCandidates((prev) =>
        prev.map((c) =>
          c.id === candidateId
            ? {
                ...c,
                verificationStatus: newStatus,
                reviewNotes: note || c.reviewNotes,
                trustScore:
                  newStatus === 'Verified'
                    ? Math.max(c.trustScore, 95)
                    : newStatus === 'Flagged'
                      ? Math.min(c.trustScore, 25)
                      : c.trustScore,
              }
            : c,
        ),
      );

      setHistory((prev) => [
        {
          id: `VH-${Math.floor(810 + Math.random() * 180)}`,
          offerId: target.offerId,
          candidateName: target.name,
          companyName: target.companyName,
          jobRole: target.jobRole,
          reviewer,
          previousStatus: target.verificationStatus,
          newStatus,
          date: res.updatedAt,
          note: note || `Status updated to ${newStatus} by HR.`,
        },
        ...prev,
      ]);

      return res;
    },
    [candidates],
  );

  /* Submit new HR fraud report */
  const addFraudAlert = useCallback(async (alertPayload) => {
    const created = {
      ...alertPayload,
      id: `FA-${Math.floor(910 + Math.random() * 89)}`,
      detectedAt: new Date().toISOString().slice(0, 10),
      status: 'Active Alert',
    };
    await submitHrFraudAlert(created);
    setFraudAlerts((prev) => [created, ...prev]);
    return created;
  }, []);

  /* Notifications */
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
    history,
    fraudAlerts,
    notifications,
    unreadCount,
    stats,
    requestConsent,
    updateVerification,
    addFraudAlert,
    markNotificationRead,
    markAllNotificationsRead,
  };

  return <HRContext.Provider value={value}>{children}</HRContext.Provider>;
}

export function useHR() {
  const ctx = useContext(HRContext);
  if (!ctx) throw new Error('useHR must be used inside <HRProvider>');
  return ctx;
}

export function useOptionalHR() {
  return useContext(HRContext);
}
