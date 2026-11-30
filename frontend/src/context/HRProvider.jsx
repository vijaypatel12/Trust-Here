import { useCallback, useMemo, useState } from 'react';
import {
  INITIAL_HR_CANDIDATES,
  INITIAL_HR_HISTORY,
  INITIAL_HR_FRAUD_ALERTS,
  INITIAL_HR_NOTIFICATIONS,
  requestCandidateCompensationConsent,
  updateOfferVerificationStatus,
  submitHrFraudAlert,
} from '../services/hr';
import useNotifications from '../hooks/useNotifications';
import {
  countWhere,
  createDisplayId,
  toIsoDate,
  updateWhere,
} from '../utils/helpers';
import { HRContext } from './HRContext';

const DEFAULT_CONSENT_SCOPE = 'Verified CTC & Bonus Breakdown';
const DEFAULT_CONSENT_REASON = 'Pre-joining compensation verification';
const DEFAULT_REVIEWER = 'Rahul Mehta';

// Trust score bounds applied when HR confirms or flags an offer.
const VERIFIED_TRUST_FLOOR = 95;
const FLAGGED_TRUST_CEILING = 25;

/**
 * Derive a candidate's trust score after an HR verification decision.
 * @param {number} trustScore - Current trust score.
 * @param {string} newStatus - New verification status.
 * @returns {number} Score raised for verified offers, capped for flagged ones, otherwise unchanged.
 */
function adjustTrustScore(trustScore, newStatus) {
  if (newStatus === 'Verified') return Math.max(trustScore, VERIFIED_TRUST_FLOOR);
  if (newStatus === 'Flagged') return Math.min(trustScore, FLAGGED_TRUST_CEILING);
  return trustScore;
}

/**
 * Provides the HR portal's candidates, verification history, fraud alerts and
 * notifications.
 * @param {{children: import('react').ReactNode}} props - Component props.
 * @returns {import('react').JSX.Element} Context provider wrapping `children`.
 */
export function HRProvider({ children }) {
  const [candidates, setCandidates] = useState(INITIAL_HR_CANDIDATES);
  const [history, setHistory] = useState(INITIAL_HR_HISTORY);
  const [fraudAlerts, setFraudAlerts] = useState(INITIAL_HR_FRAUD_ALERTS);
  const {
    notifications,
    unreadCount,
    pushNotification,
    markNotificationRead,
    markAllNotificationsRead,
  } = useNotifications(INITIAL_HR_NOTIFICATIONS);

  /* Live overview metrics */
  const stats = useMemo(
    () => ({
      totalCandidates: candidates.length,
      verifiedOffers: countWhere(
        candidates,
        (c) => c.verificationStatus === 'Verified',
      ),
      pendingRequests: countWhere(
        candidates,
        (c) => c.consentStatus === 'Pending' || c.verificationStatus === 'Pending',
      ),
      fraudAlertsCount: fraudAlerts.length,
    }),
    [candidates, fraudAlerts],
  );

  /* Request compensation access permission from a candidate */
  const requestConsent = useCallback(
    async (
      candidateId,
      scope = DEFAULT_CONSENT_SCOPE,
      reason = DEFAULT_CONSENT_REASON,
    ) => {
      const res = await requestCandidateCompensationConsent(candidateId, scope, reason);
      setCandidates((prev) =>
        updateWhere(prev, (c) => c.id === candidateId, {
          consentStatus: res.consentStatus,
          consentScope: res.consentScope,
          consentRequestedAt: res.consentRequestedAt,
        }),
      );
      pushNotification({
        idPrefix: 'HN',
        title: 'Consent Request Sent',
        message: `Compensation access request sent for candidate ${candidateId}.`,
        link: '/hr/consent-requests',
      });
      return res;
    },
    [pushNotification],
  );

  /* Update verification status for offers this HR user is authorized to review */
  const updateVerification = useCallback(
    async (candidateId, newStatus, note, reviewer = DEFAULT_REVIEWER) => {
      const target = candidates.find((c) => c.id === candidateId);
      if (!target || !target.authorizedToReview) {
        throw new Error('You are not authorized to modify external company offers.');
      }

      const res = await updateOfferVerificationStatus(target.offerId, newStatus, note);

      setCandidates((prev) =>
        updateWhere(
          prev,
          (c) => c.id === candidateId,
          (c) => ({
            verificationStatus: newStatus,
            reviewNotes: note || c.reviewNotes,
            trustScore: adjustTrustScore(c.trustScore, newStatus),
          }),
        ),
      );

      setHistory((prev) => [
        {
          id: createDisplayId('VH', 810, 180),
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

  /* Submit a new HR fraud alert */
  const addFraudAlert = useCallback(async (alertPayload) => {
    const created = {
      ...alertPayload,
      id: createDisplayId('FA', 910, 89),
      detectedAt: toIsoDate(),
      status: 'Active Alert',
    };
    await submitHrFraudAlert(created);
    setFraudAlerts((prev) => [created, ...prev]);
    return created;
  }, []);

  const value = useMemo(
    () => ({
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
    }),
    [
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
    ],
  );

  return <HRContext.Provider value={value}>{children}</HRContext.Provider>;
}
