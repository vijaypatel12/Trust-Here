import { createContext, useContext, useState, useMemo, useCallback } from 'react';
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

const CompanyContext = createContext(null);

export function CompanyProvider({ children }) {
  const [profile, setProfile] = useState(INITIAL_COMPANY_PROFILE);
  const [offers, setOffers] = useState(INITIAL_COMPANY_OFFERS);
  const [claims, setClaims] = useState(INITIAL_UPLOADED_OFFER_CLAIMS);
  const [history, setHistory] = useState(INITIAL_COMPANY_HISTORY);
  const [notifications, setNotifications] = useState(INITIAL_COMPANY_NOTIFICATIONS);

  /* Live Overview Metrics */
  const stats = useMemo(() => {
    const totalIssued = offers.length;
    const verified = offers.filter((o) => o.status === 'Verified').length;
    const pending = offers.filter((o) => o.status === 'Pending').length;
    const rejected = offers.filter((o) => o.status === 'Rejected').length;
    return { totalIssued, verified, pending, rejected };
  }, [offers]);

  /* Issue new offer */
  const createOffer = useCallback(async (offerData) => {
    const newOffer = {
      ...offerData,
      issuedAt: new Date().toISOString().slice(0, 10),
      status: 'Pending',
      signatureHash: `sig_tc_${Math.random().toString(16).slice(2, 14)}`,
    };
    const saved = await issueCompanyOffer(newOffer);
    setOffers((prev) => [saved, ...prev]);
    setNotifications((prev) => [
      {
        id: `CN-${Date.now()}`,
        title: 'New Offer Issued',
        message: `Offer ${saved.id} issued to ${saved.candidateName} (${saved.jobRole}).`,
        time: 'Just now',
        read: false,
        link: '/company/offers',
      },
      ...prev,
    ]);
    return saved;
  }, []);

  /* Update an issued offer's status (e.g., Pending -> Verified / Rejected) */
  const setOfferStatus = useCallback(async (offerId, status) => {
    await updateCompanyOfferStatus(offerId, status);
    setOffers((prev) =>
      prev.map((o) => (o.id === offerId ? { ...o, status } : o)),
    );
  }, []);

  /* Verify or Reject an uploaded offer claim against the company registry */
  const resolveOfferClaim = useCallback(
    async (claimId, decision, note) => {
      const targetClaim = claims.find((c) => c.claimId === claimId);
      if (!targetClaim) return null;

      const res = await verifyUploadedOfferClaim(claimId, decision, note);

      setClaims((prev) =>
        prev.map((c) =>
          c.claimId === claimId
            ? {
                ...c,
                status: decision,
                notes: note || c.notes,
              }
            : c,
        ),
      );

      // If matching an issued offer in our registry, sync its status too
      setOffers((prev) =>
        prev.map((o) =>
          o.id === targetClaim.uploadedOfferId ? { ...o, status: decision } : o,
        ),
      );

      setHistory((prev) => [
        {
          id: `CH-${Math.floor(710 + Math.random() * 280)}`,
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

  /* Update Company Profile (never self-approves verificationStatus) */
  const updateProfile = useCallback(async (updates) => {
    const safeUpdates = { ...updates };
    delete safeUpdates.verificationStatus;
    delete safeUpdates.approvedByAdmin;
    const saved = await updateCompanyProfileApi(safeUpdates);
    setProfile((prev) => ({ ...prev, ...saved }));
    return saved;
  }, []);

  /* Lookup an offer ID or candidate email in the company's issued registry */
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
  };

  return (
    <CompanyContext.Provider value={value}>{children}</CompanyContext.Provider>
  );
}

export function useCompany() {
  const ctx = useContext(CompanyContext);
  if (!ctx) throw new Error('useCompany must be used inside <CompanyProvider>');
  return ctx;
}

export function useOptionalCompany() {
  return useContext(CompanyContext);
}
