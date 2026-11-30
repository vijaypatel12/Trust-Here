import { useCallback, useEffect, useMemo, useState } from 'react';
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
import useNotifications from '../hooks/useNotifications';
import { countWhere, updateWhere } from '../utils/helpers';
import { CandidateContext } from './CandidateContext';

/**
 * Fetch the candidate's offers, consents and fraud reports. The three requests
 * are independent: one that fails yields an empty list (so the rest of the
 * portal still renders) and is reported through `error`. Never rejects.
 * @returns {Promise<{offers: Object[], consents: Object[], fraudReports: Object[], error: (Error|null)}>}
 *   Loaded collections plus the first failure, if any.
 */
async function fetchPortalData() {
  const results = await Promise.allSettled([
    fetchCandidateOffers(),
    fetchCandidateConsents(),
    fetchCandidateFraudReports(),
  ]);
  const [offers, consents, fraudReports] = results.map((result) =>
    result.status === 'fulfilled' ? result.value : [],
  );
  const failure = results.find((result) => result.status === 'rejected');
  return { offers, consents, fraudReports, error: failure ? failure.reason : null };
}

/**
 * Provides the candidate portal's offers, consent requests, fraud reports and
 * notifications, loaded from the backend on mount.
 * @param {{children: import('react').ReactNode}} props - Component props.
 * @returns {import('react').JSX.Element} Context provider wrapping `children`.
 */
export function CandidateProvider({ children }) {
  const [offers, setOffers] = useState([]);
  const [consents, setConsents] = useState([]);
  const [fraudReports, setFraudReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const {
    notifications,
    unreadCount,
    pushNotification,
    markNotificationRead,
    markAllNotificationsRead,
  } = useNotifications(INITIAL_NOTIFICATIONS);

  /** Commit a finished load to state and clear the pending flag. */
  const applyPortalData = useCallback((data) => {
    setOffers(data.offers);
    setConsents(data.consents);
    setFraudReports(data.fraudReports);
    setError(data.error);
    setLoading(false);
  }, []);

  /** Reload everything, exposing the pending state to consumers. */
  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    applyPortalData(await fetchPortalData());
  }, [applyPortalData]);

  // Initial load; a result that arrives after unmount is discarded.
  useEffect(() => {
    let cancelled = false;
    fetchPortalData().then((data) => {
      if (!cancelled) applyPortalData(data);
    });
    return () => {
      cancelled = true;
    };
  }, [applyPortalData]);

  /* Live overview statistics derived from offers */
  const stats = useMemo(
    () => ({
      total: offers.length,
      verified: countWhere(offers, (o) => o.status === 'Verified'),
      pending: countWhere(offers, (o) => o.status === 'Pending'),
      rejected: countWhere(offers, (o) => o.status === 'Rejected'),
    }),
    [offers],
  );

  /* Upload an offer and queue it for verification */
  const addOffer = useCallback(
    async (uploadPayload) => {
      const saved = await uploadCandidateOffer(uploadPayload);
      setOffers((prev) => [saved, ...prev]);
      pushNotification({
        idPrefix: 'N',
        title: 'Offer Uploaded for Verification',
        message: `${saved.companyName} (${saved.jobRole}) has been queued for AI analysis.`,
        link: '/candidate/offers',
      });
      return saved;
    },
    [pushNotification],
  );

  /* Accept or reject an HR compensation permission request */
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
    const respondedAt = new Date().toISOString();
    setConsents((prev) =>
      updateWhere(prev, (item) => item.id === requestId, {
        status: 'Revoked',
        respondedAt,
      }),
    );
  }, []);

  /* Submit a fraud report */
  const addFraudReport = useCallback(async (report) => {
    const created = await submitCandidateFraudReport(report);
    setFraudReports((prev) => [created, ...prev]);
    return created;
  }, []);

  const value = useMemo(
    () => ({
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
    }),
    [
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
    ],
  );

  return (
    <CandidateContext.Provider value={value}>
      {children}
    </CandidateContext.Provider>
  );
}
