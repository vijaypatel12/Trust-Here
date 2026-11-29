import { createContext, useContext, useState, useMemo, useCallback, useEffect } from 'react';
import {
  INITIAL_NOTIFICATIONS,
  fetchCandidateOffers,
  uploadCandidateOffer,
  fetchCandidateConsents,
  respondToConsentRequest,
  revokeConsentGrant,
  fetchCandidateFraudReports,
  submitCandidateFraudReport,
} from '../services/candidate';

const CandidateContext = createContext(null);

export function CandidateProvider({ children }) {
  const [offers, setOffers] = useState([]);
  const [consents, setConsents] = useState([]);
  const [notifications, setNotifications] = useState(INITIAL_NOTIFICATIONS);
  const [fraudReports, setFraudReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  /* Load the candidate's own offers, consents and fraud reports from the API. */
  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [loadedOffers, loadedConsents, loadedReports] = await Promise.all([
        fetchCandidateOffers().catch(() => []),
        fetchCandidateConsents().catch(() => []),
        fetchCandidateFraudReports().catch(() => []),
      ]);
      setOffers(loadedOffers);
      setConsents(loadedConsents);
      setFraudReports(loadedReports);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  /* Live overview statistics derived from offers */
  const stats = useMemo(() => {
    const total = offers.length;
    const verified = offers.filter((o) => o.status === 'Verified').length;
    const pending = offers.filter((o) => o.status === 'Pending').length;
    const rejected = offers.filter((o) => o.status === 'Rejected').length;
    return { total, verified, pending, rejected };
  }, [offers]);

  /* Add uploaded offer */
  const addOffer = useCallback(async (uploadPayload) => {
    const saved = await uploadCandidateOffer(uploadPayload);
    setOffers((prev) => [saved, ...prev]);
    setNotifications((prev) => [
      {
        id: `N-${Date.now()}`,
        title: 'Offer Uploaded for Verification',
        message: `${saved.companyName} (${saved.jobRole}) has been queued for AI analysis.`,
        time: 'Just now',
        read: false,
        link: '/candidate/offers',
      },
      ...prev,
    ]);
    return saved;
  }, []);

  /* Accept or Reject HR compensation permission request */
  const respondConsent = useCallback(async (requestId, decision) => {
    const updated = await respondToConsentRequest(requestId, decision);
    setConsents((prev) =>
      prev.map((item) => (item.id === requestId ? updated : item)),
    );
    return updated;
  }, []);

  /* Revoke previously granted access */
  const revokeConsent = useCallback(async (requestId) => {
    await revokeConsentGrant(requestId);
    const today = new Date().toISOString();
    setConsents((prev) =>
      prev.map((item) =>
        item.id === requestId
          ? { ...item, status: 'Revoked', respondedAt: today }
          : item,
      ),
    );
  }, []);

  /* Submit a fraud report */
  const addFraudReport = useCallback(async (report) => {
    const created = await submitCandidateFraudReport(report);
    setFraudReports((prev) => [created, ...prev]);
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
    offers,
    consents,
    notifications,
    unreadCount,
    fraudReports,
    stats,
    loading,
    error,
    refresh,
    addOffer,
    respondConsent,
    revokeConsent,
    addFraudReport,
    markNotificationRead,
    markAllNotificationsRead,
  };

  return (
    <CandidateContext.Provider value={value}>
      {children}
    </CandidateContext.Provider>
  );
}

export function useCandidate() {
  const ctx = useContext(CandidateContext);
  if (!ctx) throw new Error('useCandidate must be used inside <CandidateProvider>');
  return ctx;
}

export function useOptionalCandidate() {
  return useContext(CandidateContext);
}
