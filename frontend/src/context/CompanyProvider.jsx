import { useCallback, useMemo, useState } from 'react';
import {
  INITIAL_COMPANY_PROFILE,
  INITIAL_COMPANY_OFFERS,
  INITIAL_UPLOADED_OFFER_CLAIMS,
  INITIAL_COMPANY_HISTORY,
  INITIAL_COMPANY_NOTIFICATIONS,
  issueCompanyOffer,
  updateCompanyOfferStatus,
  verifyUploadedOfferClaim,
  updateCompanyProfileApi,
} from '../services/company';
import useNotifications from '../hooks/useNotifications';
import {
  countWhere,
  createDisplayId,
  toIsoDate,
  updateWhere,
} from '../utils/helpers';
import { CompanyContext } from './CompanyContext';

// Fields only an OfferTrust Admin may change; stripped from self-service edits.
const ADMIN_CONTROLLED_PROFILE_FIELDS = ['verificationStatus', 'approvedByAdmin'];

/**
 * Create a signature hash placeholder for a newly issued offer.
 * @returns {string} Hash in the form `sig_tc_<12 hex chars>`.
 */
function createSignatureHash() {
  return `sig_tc_${Math.random().toString(16).slice(2, 14)}`;
}

/**
 * Provides the company portal's profile, issued offers, uploaded offer claims,
 * verification history and notifications.
 * @param {{children: import('react').ReactNode}} props - Component props.
 * @returns {import('react').JSX.Element} Context provider wrapping `children`.
 */
export function CompanyProvider({ children }) {
  const [profile, setProfile] = useState(INITIAL_COMPANY_PROFILE);
  const [offers, setOffers] = useState(INITIAL_COMPANY_OFFERS);
  const [claims, setClaims] = useState(INITIAL_UPLOADED_OFFER_CLAIMS);
  const [history, setHistory] = useState(INITIAL_COMPANY_HISTORY);
  const {
    notifications,
    unreadCount,
    pushNotification,
    markNotificationRead,
    markAllNotificationsRead,
  } = useNotifications(INITIAL_COMPANY_NOTIFICATIONS);

  /* Live overview metrics */
  const stats = useMemo(
    () => ({
      totalIssued: offers.length,
      verified: countWhere(offers, (o) => o.status === 'Verified'),
      pending: countWhere(offers, (o) => o.status === 'Pending'),
      rejected: countWhere(offers, (o) => o.status === 'Rejected'),
    }),
    [offers],
  );

  /* Issue a new offer */
  const createOffer = useCallback(
    async (offerData) => {
      const saved = await issueCompanyOffer({
        ...offerData,
        issuedAt: toIsoDate(),
        status: 'Pending',
        signatureHash: createSignatureHash(),
      });
      setOffers((prev) => [saved, ...prev]);
      pushNotification({
        idPrefix: 'CN',
        title: 'New Offer Issued',
        message: `Offer ${saved.id} issued to ${saved.candidateName} (${saved.jobRole}).`,
        link: '/company/offers',
      });
      return saved;
    },
    [pushNotification],
  );

  /* Update an issued offer's status (e.g. Pending -> Verified / Rejected) */
  const setOfferStatus = useCallback(async (offerId, status) => {
    await updateCompanyOfferStatus(offerId, status);
    setOffers((prev) => updateWhere(prev, (o) => o.id === offerId, { status }));
  }, []);

  /* Verify or reject an uploaded offer claim against the company registry */
  const resolveOfferClaim = useCallback(
    async (claimId, decision, note) => {
      const targetClaim = claims.find((c) => c.claimId === claimId);
      if (!targetClaim) return null;

      const res = await verifyUploadedOfferClaim(claimId, decision, note);

      setClaims((prev) =>
        updateWhere(
          prev,
          (c) => c.claimId === claimId,
          (c) => ({ status: decision, notes: note || c.notes }),
        ),
      );

      // If the claim matches an issued offer in our registry, sync its status too.
      setOffers((prev) =>
        updateWhere(prev, (o) => o.id === targetClaim.uploadedOfferId, {
          status: decision,
        }),
      );

      setHistory((prev) => [
        {
          id: createDisplayId('CH', 710, 280),
          offerId: targetClaim.uploadedOfferId,
          candidateName: targetClaim.candidateName,
          jobRole: targetClaim.jobRole,
          action:
            decision === 'Verified'
              ? 'Confirmed Authentic'
              : 'Rejected (Not Issued by Company)',
          status: decision,
          verifiedBy: `${profile.companyName} Representative`,
          date: res.date,
        },
        ...prev,
      ]);

      return res;
    },
    [claims, profile.companyName],
  );

  /* Update the company profile (never self-approves verification) */
  const updateProfile = useCallback(async (updates) => {
    const safeUpdates = { ...updates };
    ADMIN_CONTROLLED_PROFILE_FIELDS.forEach((field) => {
      delete safeUpdates[field];
    });
    const saved = await updateCompanyProfileApi(safeUpdates);
    setProfile((prev) => ({ ...prev, ...saved }));
    return saved;
  }, []);

  /* Look up an offer ID, candidate email or signature hash in the issued registry */
  const lookupIssuedOffer = useCallback(
    (query) => {
      const q = query.trim().toLowerCase();
      if (!q) return null;
      return (
        offers.find(
          (o) =>
            o.id.toLowerCase() === q ||
            o.candidateEmail.toLowerCase() === q ||
            o.signatureHash.toLowerCase() === q,
        ) || null
      );
    },
    [offers],
  );

  const value = useMemo(
    () => ({
      profile,
      offers,
      claims,
      history,
      notifications,
      unreadCount,
      stats,
      createOffer,
      setOfferStatus,
      resolveOfferClaim,
      updateProfile,
      lookupIssuedOffer,
      markNotificationRead,
      markAllNotificationsRead,
    }),
    [
      profile,
      offers,
      claims,
      history,
      notifications,
      unreadCount,
      stats,
      createOffer,
      setOfferStatus,
      resolveOfferClaim,
      updateProfile,
      lookupIssuedOffer,
      markNotificationRead,
      markAllNotificationsRead,
    ],
  );

  return (
    <CompanyContext.Provider value={value}>{children}</CompanyContext.Provider>
  );
}
