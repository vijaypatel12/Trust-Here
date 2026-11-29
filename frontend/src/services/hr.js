// HR service — mock data & API-ready functions for Flask backend integration.
// IMPORTANT: Candidate compensation is never exposed unless consentStatus === 'Approved'.

// import api from './api';

const delay = (ms = 300) => new Promise((resolve) => setTimeout(resolve, ms));

export const INITIAL_HR_CANDIDATES = [
  {
    id: 'CAND-101',
    name: 'Priya Sharma',
    email: 'priya.sharma@iitd.ac.in',
    college: 'IIT Delhi',
    graduationYear: '2024',
    offerId: 'OT-2026-1041',
    companyName: 'TechCorp India Pvt Ltd',
    jobRole: 'Software Development Engineer II',
    verificationStatus: 'Verified',
    trustScore: 98,
    uploadDate: '2026-11-24',
    authorizedToReview: true,
    consentStatus: 'Pending',
    consentRequestedAt: '2026-11-28',
    consentScope: 'Verified CTC & Bonus Breakdown',
    // Compensation is withheld by backend unless consentStatus === 'Approved'
    compensation: null,
    duplicateDetection: {
      documentHash: '8f4e2a9cd71b30e4a198c44e0f23b6187c9e4512d602f8b9c317e20581ab44f1',
      matchStatus: 'No Match Found',
      matchingDocumentRef: null,
      suspiciousIndicators: [],
    },
    aiChecks: [
      { label: 'Official Domain & DKIM Signature', passed: true },
      { label: 'Document Metadata Integrity', passed: true },
      { label: 'Duplicate / Template Fingerprint', passed: true },
      { label: 'Company Signatory Match', passed: true },
    ],
    reviewNotes: 'Offer issued by verified techcorp.com HR domain.',
  },
  {
    id: 'CAND-102',
    name: 'Arjun Nair',
    email: 'arjun.nair@nitk.edu.in',
    college: 'NIT Surathkal',
    graduationYear: '2023',
    offerId: 'OT-2026-1039',
    companyName: 'TechCorp India Pvt Ltd',
    jobRole: 'Backend Engineer',
    verificationStatus: 'Pending',
    trustScore: 84,
    uploadDate: '2026-11-27',
    authorizedToReview: true,
    consentStatus: 'Approved',
    consentRequestedAt: '2026-11-25',
    consentRespondedAt: '2026-11-26',
    consentScope: 'Base Salary & Total CTC',
    compensation: {
      totalCtc: '₹19,50,000',
      fixedPay: '₹17,00,000',
      variableBonus: '₹2,50,000',
    },
    aiChecks: [
      { label: 'Official Domain & DKIM Signature', passed: true },
      { label: 'Document Metadata Integrity', passed: true },
      { label: 'Duplicate / Template Fingerprint', passed: true },
      { label: 'Company Signatory Match', passed: false },
    ],
    reviewNotes: 'Pending HR signatory confirmation for updated offer revision.',
  },
  {
    id: 'CAND-103',
    name: 'Sneha Kulkarni',
    email: 'sneha.k@bits-pilani.ac.in',
    college: 'BITS Pilani',
    graduationYear: '2024',
    offerId: 'OT-2026-1035',
    companyName: 'FinEdge Solutions',
    jobRole: 'Frontend Engineer',
    verificationStatus: 'Verified',
    trustScore: 96,
    uploadDate: '2026-11-21',
    authorizedToReview: false,
    consentStatus: 'Not Requested',
    consentRequestedAt: null,
    consentScope: null,
    compensation: null,
    aiChecks: [
      { label: 'Official Domain & DKIM Signature', passed: true },
      { label: 'Document Metadata Integrity', passed: true },
      { label: 'Duplicate / Template Fingerprint', passed: true },
      { label: 'Company Signatory Match', passed: true },
    ],
    reviewNotes: 'External verified offer. Read-only for non-issuing HR teams.',
  },
  {
    id: 'CAND-104',
    name: 'Rohan Deshmukh',
    email: 'rohan.d@vit.ac.in',
    college: 'VIT Vellore',
    graduationYear: '2025',
    offerId: 'OT-2026-1029',
    companyName: 'TechCorp India Pvt Ltd',
    jobRole: 'Associate Cloud Engineer',
    verificationStatus: 'Pending',
    trustScore: 79,
    uploadDate: '2026-11-26',
    authorizedToReview: true,
    consentStatus: 'Rejected',
    consentRequestedAt: '2026-11-26',
    consentRespondedAt: '2026-11-27',
    consentScope: 'Full Compensation Letter',
    compensation: null,
    aiChecks: [
      { label: 'Official Domain & DKIM Signature', passed: true },
      { label: 'Document Metadata Integrity', passed: true },
      { label: 'Duplicate / Template Fingerprint', passed: true },
      { label: 'Company Signatory Match', passed: false },
    ],
    reviewNotes: 'Candidate declined salary sharing; offer authenticity review open.',
  },
  {
    id: 'CAND-105',
    name: 'Vikram Joshi',
    email: 'vikram.joshi@iiith.ac.in',
    college: 'IIIT Hyderabad',
    graduationYear: '2023',
    offerId: 'OT-2026-1025',
    companyName: 'Apex Global Hiring Co.',
    jobRole: 'Remote Cloud Associate',
    verificationStatus: 'Flagged',
    trustScore: 18,
    uploadDate: '2026-11-18',
    authorizedToReview: true,
    consentStatus: 'Not Requested',
    consentRequestedAt: null,
    consentScope: null,
    compensation: null,
    duplicateDetection: {
      documentHash: 'e91f03b477c812a109fd2b4e5a8819c3e2017d5489fa10b63e47c21899a4d50c',
      matchStatus: 'Exact Hash Duplicate',
      matchingDocumentRef: 'OT-FAKE-8812 (Confirmed Fraud Cluster · 14 matches)',
      suspiciousIndicators: [
        'Exact SHA-256 hash matches 14 flagged scam templates',
        'Claimed TechCorp subsidiary absent from verified corporate registry',
      ],
    },
    aiChecks: [
      { label: 'Official Domain & DKIM Signature', passed: false },
      { label: 'Document Metadata Integrity', passed: false },
      { label: 'Duplicate / Template Fingerprint', passed: false },
      { label: 'Company Signatory Match', passed: false },
    ],
    reviewNotes: 'Forged TechCorp subsidiary reference detected. Linked to scam template.',
  },
  {
    id: 'CAND-106',
    name: 'Meera Iyer',
    email: 'meera.iyer@iitm.ac.in',
    college: 'IIT Madras',
    graduationYear: '2024',
    offerId: 'OT-2026-1018',
    companyName: 'TechCorp India Pvt Ltd',
    jobRole: 'Data Scientist',
    verificationStatus: 'Verified',
    trustScore: 99,
    uploadDate: '2026-11-14',
    authorizedToReview: true,
    consentStatus: 'Approved',
    consentRequestedAt: '2026-11-14',
    consentRespondedAt: '2026-11-15',
    consentScope: 'Verified CTC & Joining Bonus',
    compensation: {
      totalCtc: '₹28,00,000',
      fixedPay: '₹24,00,000',
      variableBonus: '₹4,00,000',
    },
    aiChecks: [
      { label: 'Official Domain & DKIM Signature', passed: true },
      { label: 'Document Metadata Integrity', passed: true },
      { label: 'Duplicate / Template Fingerprint', passed: true },
      { label: 'Company Signatory Match', passed: true },
    ],
    reviewNotes: 'Approved by HR Director and digitally signed.',
  },
];

export const INITIAL_HR_HISTORY = [
  {
    id: 'VH-801',
    offerId: 'OT-2026-1018',
    candidateName: 'Meera Iyer',
    companyName: 'TechCorp India Pvt Ltd',
    jobRole: 'Data Scientist',
    reviewer: 'Rahul Mehta',
    previousStatus: 'Pending',
    newStatus: 'Verified',
    date: '2026-11-15',
    note: 'Signatory & offer ID matched internal ATS record.',
  },
  {
    id: 'VH-802',
    offerId: 'OT-2026-1025',
    candidateName: 'Vikram Joshi',
    companyName: 'Apex Global Hiring Co.',
    jobRole: 'Remote Cloud Associate',
    reviewer: 'AI + Trust Review',
    previousStatus: 'Pending',
    newStatus: 'Flagged',
    date: '2026-11-18',
    note: 'Matched known fraudulent template and unverified sender domain.',
  },
  {
    id: 'VH-803',
    offerId: 'OT-2026-1041',
    candidateName: 'Priya Sharma',
    companyName: 'TechCorp India Pvt Ltd',
    jobRole: 'Software Development Engineer II',
    reviewer: 'Rahul Mehta',
    previousStatus: 'Pending',
    newStatus: 'Verified',
    date: '2026-11-24',
    note: 'Verified cryptographic signature and employee band.',
  },
];

export const INITIAL_HR_FRAUD_ALERTS = [
  {
    id: 'FA-901',
    title: 'Spoofed Subsidiary Offer Template Detected',
    companyClaimed: 'Apex Global Hiring Co. (claiming TechCorp partner)',
    candidateAffected: 'Vikram Joshi',
    severity: 'High',
    detectedAt: '2026-11-18',
    status: 'Active Alert',
    details: 'AI fingerprinting matched 14 forged letters requesting upfront device deposits.',
  },
  {
    id: 'FA-902',
    title: 'Lookalike Domain Registration Alert',
    companyClaimed: 'techcorp-careers[.]co',
    candidateAffected: 'Multiple Applicants',
    severity: 'Medium',
    detectedAt: '2026-11-23',
    status: 'Investigating',
    details: 'External domain imitating official corporate HR email addresses.',
  },
];

export const INITIAL_HR_NOTIFICATIONS = [
  {
    id: 'HN-1',
    title: 'Consent Approved',
    message: 'Arjun Nair approved your request to view verified CTC details.',
    time: '30m ago',
    read: false,
    link: '/hr/consent-requests',
  },
  {
    id: 'HN-2',
    title: 'Offer Awaiting HR Review',
    message: 'Rohan Deshmukh uploaded TechCorp offer OT-2026-1029 for verification.',
    time: '3h ago',
    read: false,
    link: '/hr/verification',
  },
  {
    id: 'HN-3',
    title: 'Fraud Alert Triggered',
    message: 'Spoofed offer template detected under Apex Global Hiring Co.',
    time: '2d ago',
    read: true,
    link: '/hr/fraud-reports',
  },
];

/* ── API-ready functions (swap mock bodies with Flask endpoints when live) ── */

export async function requestCandidateCompensationConsent(candidateId, scope, reason) {
  await delay(300);
  // return api.post(`/hr/candidates/${candidateId}/consent-request`, { scope, reason });
  return {
    candidateId,
    consentStatus: 'Pending',
    consentScope: scope,
    reason,
    consentRequestedAt: new Date().toISOString().slice(0, 10),
  };
}

export async function updateOfferVerificationStatus(offerId, newStatus, note) {
  await delay(300);
  // return api.patch(`/hr/offers/${offerId}/verification`, { status: newStatus, note });
  return {
    offerId,
    status: newStatus,
    note,
    updatedAt: new Date().toISOString().slice(0, 10),
  };
}

export async function submitHrFraudAlert(payload) {
  await delay(300);
  // return api.post('/hr/fraud-alerts', payload);
  return payload;
}
