// Company service — mock data & API-ready functions for Flask backend integration.
// NOTE: Company verification status must only show 'Verified' after actual Admin approval.

// import api from './api';

const delay = (ms = 300) => new Promise((resolve) => setTimeout(resolve, ms));

export const INITIAL_COMPANY_PROFILE = {
  id: 'COMP-204',
  companyName: 'TechCorp Inc.',
  officialEmail: 'company@demo.com',
  website: 'https://techcorp.com',
  // Kept unverified by default until OfferTrust Admin explicitly approves
  verificationStatus: 'Pending Approval',
  approvedByAdmin: false,
  registrationNumber: 'U72900KA2021PTC148920',
  domain: 'techcorp.com',
  industry: 'Enterprise Software & Cloud',
  headquarters: 'Bengaluru, India',
  submittedAt: '2026-11-22',
  checklist: [
    { label: 'Corporate Email Domain Check (techcorp.com)', completed: true },
    { label: 'Company Incorporation / CIN Upload', completed: true },
    { label: 'OfferTrust Admin Manual Approval', completed: false },
  ],
};

export const INITIAL_COMPANY_OFFERS = [
  {
    id: 'OT-TC-2026-1041',
    candidateName: 'Priya Sharma',
    candidateEmail: 'priya.sharma@iitd.ac.in',
    jobRole: 'Software Development Engineer II',
    ctc: '₹24,50,000',
    joiningDate: '2027-01-15',
    expiryDate: '2026-12-10',
    issuedAt: '2026-11-24',
    status: 'Verified',
    signatureHash: 'sig_tc_8f4e2a9cd71b',
  },
  {
    id: 'OT-TC-2026-1039',
    candidateName: 'Arjun Nair',
    candidateEmail: 'arjun.nair@nitk.edu.in',
    jobRole: 'Backend Engineer',
    ctc: '₹19,50,000',
    joiningDate: '2027-01-20',
    expiryDate: '2026-12-12',
    issuedAt: '2026-11-25',
    status: 'Pending',
    signatureHash: 'sig_tc_3c1b90f29a44',
  },
  {
    id: 'OT-TC-2026-1029',
    candidateName: 'Rohan Deshmukh',
    candidateEmail: 'rohan.d@vit.ac.in',
    jobRole: 'Associate Cloud Engineer',
    ctc: '₹12,00,000',
    joiningDate: '2027-02-01',
    expiryDate: '2026-12-15',
    issuedAt: '2026-11-26',
    status: 'Pending',
    signatureHash: 'sig_tc_5a7d81e01b22',
  },
  {
    id: 'OT-TC-2026-1018',
    candidateName: 'Meera Iyer',
    candidateEmail: 'meera.iyer@iitm.ac.in',
    jobRole: 'Data Scientist',
    ctc: '₹28,00,000',
    joiningDate: '2027-01-05',
    expiryDate: '2026-12-01',
    issuedAt: '2026-11-14',
    status: 'Verified',
    signatureHash: 'sig_tc_7b2d45a84e19',
  },
  {
    id: 'OT-TC-2026-1012',
    candidateName: 'Kunal Verma',
    candidateEmail: 'kunal.v@dtu.ac.in',
    jobRole: 'QA Automation Engineer',
    ctc: '₹14,00,000',
    joiningDate: '2026-12-20',
    expiryDate: '2026-11-25',
    issuedAt: '2026-11-08',
    status: 'Rejected',
    signatureHash: 'sig_tc_9d11a0c32f01',
  },
];

export const INITIAL_UPLOADED_OFFER_CLAIMS = [
  {
    claimId: 'CLM-301',
    uploadedOfferId: 'OT-TC-2026-1039',
    candidateName: 'Arjun Nair',
    candidateEmail: 'arjun.nair@nitk.edu.in',
    jobRole: 'Backend Engineer',
    claimedCtc: '₹19,50,000',
    uploadedAt: '2026-11-27',
    registryMatch: true,
    aiTrustScore: 84,
    status: 'Pending',
    notes: 'Matches issued offer OT-TC-2026-1039 in TechCorp registry; awaiting signatory confirmation.',
  },
  {
    claimId: 'CLM-302',
    uploadedOfferId: 'OT-TC-2026-1029',
    candidateName: 'Rohan Deshmukh',
    candidateEmail: 'rohan.d@vit.ac.in',
    jobRole: 'Associate Cloud Engineer',
    claimedCtc: '₹12,00,000',
    uploadedAt: '2026-11-26',
    registryMatch: true,
    aiTrustScore: 79,
    status: 'Pending',
    notes: 'Offer ID found in TechCorp registry. Confirm issuance to complete verification.',
  },
  {
    claimId: 'CLM-303',
    uploadedOfferId: 'OT-FAKE-9981',
    candidateName: 'Vikram Joshi',
    candidateEmail: 'vikram.joshi@iiith.ac.in',
    jobRole: 'Remote Cloud Associate',
    claimedCtc: '₹32,00,000',
    uploadedAt: '2026-11-18',
    registryMatch: false,
    aiTrustScore: 18,
    status: 'Rejected',
    notes: 'No matching Offer ID or signature found in TechCorp records. Suspected third-party forgery.',
  },
  {
    claimId: 'CLM-304',
    uploadedOfferId: 'OT-TC-2026-1041',
    candidateName: 'Priya Sharma',
    candidateEmail: 'priya.sharma@iitd.ac.in',
    jobRole: 'Software Development Engineer II',
    claimedCtc: '₹24,50,000',
    uploadedAt: '2026-11-24',
    registryMatch: true,
    aiTrustScore: 98,
    status: 'Verified',
    notes: 'Confirmed issued by TechCorp Inc. authorized signatory.',
  },
];

export const INITIAL_COMPANY_HISTORY = [
  {
    id: 'CH-701',
    offerId: 'OT-TC-2026-1041',
    candidateName: 'Priya Sharma',
    jobRole: 'Software Development Engineer II',
    action: 'Confirmed Authentic',
    status: 'Verified',
    verifiedBy: 'TechCorp HR Compliance',
    date: '2026-11-24',
  },
  {
    id: 'CH-702',
    offerId: 'OT-FAKE-9981',
    candidateName: 'Vikram Joshi',
    jobRole: 'Remote Cloud Associate',
    action: 'Rejected (Not Issued by Company)',
    status: 'Rejected',
    verifiedBy: 'TechCorp Security Desk',
    date: '2026-11-18',
  },
  {
    id: 'CH-703',
    offerId: 'OT-TC-2026-1018',
    candidateName: 'Meera Iyer',
    jobRole: 'Data Scientist',
    action: 'Confirmed Authentic',
    status: 'Verified',
    verifiedBy: 'TechCorp HR Compliance',
    date: '2026-11-14',
  },
];

export const INITIAL_COMPANY_NOTIFICATIONS = [
  {
    id: 'CN-1',
    title: 'Company Verification Pending',
    message: 'Your organization profile is awaiting OfferTrust Admin approval.',
    time: '1h ago',
    read: false,
    link: '/company/profile',
  },
  {
    id: 'CN-2',
    title: 'Uploaded Offer Requires Confirmation',
    message: 'Arjun Nair uploaded offer OT-TC-2026-1039 for authenticity check.',
    time: '3h ago',
    read: false,
    link: '/company/verify',
  },
  {
    id: 'CN-3',
    title: 'Unrecognized Offer ID Flagged',
    message: 'OT-FAKE-9981 claimed your organization name and was rejected.',
    time: '2d ago',
    read: true,
    link: '/company/history',
  },
];

/* ── API-ready wrappers ── */

export async function issueCompanyOffer(payload) {
  await delay(300);
  // return api.post('/company/offers', payload);
  return payload;
}

export async function updateCompanyOfferStatus(offerId, status) {
  await delay(250);
  // return api.patch(`/company/offers/${offerId}`, { status });
  return { offerId, status };
}

export async function verifyUploadedOfferClaim(claimId, decision, note) {
  await delay(300);
  // return api.post(`/company/verify/${claimId}`, { decision, note });
  return {
    claimId,
    status: decision,
    note,
    date: new Date().toISOString().slice(0, 10),
  };
}

export async function updateCompanyProfileApi(profilePayload) {
  await delay(300);
  // return api.put('/company/profile', profilePayload);
  return profilePayload;
}
