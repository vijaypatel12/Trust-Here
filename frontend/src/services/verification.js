// Offer Verification & Fraud Reporting service — frontend mock contracts ready for Python Flask APIs.
// IMPORTANT:
// - Never simulate real AI verification on the client.
// - Never display fake, tampered, or unverified documents as genuinely Verified.
// - Respect candidate compensation privacy at all times.

// import api from './api';

const delay = (ms = 300) => new Promise((resolve) => setTimeout(resolve, ms));

export const VERIFICATION_STATUSES = ['Verified', 'Pending', 'Rejected', 'Expired'];

export const FRAUD_REPORT_TYPES = [
  'Fake Offer Letter',
  'Duplicate / Cloned Document',
  'Upfront Fee / Deposit Scam',
  'Company Impersonation',
  'Tampered Salary / CTC',
  'Unauthorized Recruiter',
];

export const INVESTIGATION_STATUSES = [
  'Submitted',
  'Under Investigation',
  'Confirmed Fraud',
  'Dismissed',
];

/**
 * Compute real client-side SHA-256 digest using Web Crypto API.
 * Used as the document fingerprint sent to the Python Flask duplicate-detection endpoint.
 */
export async function computeFileSha256(file) {
  if (!file) return '';
  try {
    if (window.crypto?.subtle && typeof file.arrayBuffer === 'function') {
      const buffer = await file.arrayBuffer();
      const hashBuffer = await window.crypto.subtle.digest('SHA-256', buffer);
      const bytes = Array.from(new Uint8Array(hashBuffer));
      return bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {
    // Fallback below if browser context lacks Web Crypto subtle API
  }
  return `client-meta-${file.name.length}-${file.size}-pending-server-hash`;
}

/**
 * Curated verification & duplicate detection inspection records (from Flask backend contract).
 * Note: Only authentic issuer-confirmed records carry status 'Verified'.
 * Rejected/fake documents stay strictly 'Rejected'.
 */
export const VERIFICATION_SAMPLE_RECORDS = [
  {
    id: 'OT-2026-1041',
    candidateName: 'Priya Sharma',
    companyName: 'TechCorp India Pvt Ltd',
    jobRole: 'Software Development Engineer II',
    ctc: '₹24,50,000',
    offerId: 'OT-2026-1041',
    issueDate: '2026-11-24',
    expiryDate: '2026-12-24',
    status: 'Verified',
    statusReason:
      'Issuer signature and Offer ID confirmed against TechCorp official registry via backend.',
    duplicateDetection: {
      documentHash:
        '8f4e2a9cd71b30e4a198c44e0f23b6187c9e4512d602f8b9c317e20581ab44f1',
      matchStatus: 'No Match Found',
      matchingDocumentRef: null,
      suspiciousIndicators: [],
    },
  },
  {
    id: 'OT-2026-1032',
    candidateName: 'Priya Sharma',
    companyName: 'CloudScale Systems',
    jobRole: 'Product Analyst',
    ctc: '₹15,50,000',
    offerId: 'OT-2026-1032',
    issueDate: '2026-11-18',
    expiryDate: '2026-12-18',
    status: 'Pending',
    statusReason:
      'Queued for Flask backend verification and authorized signatory confirmation.',
    duplicateDetection: {
      documentHash:
        '5a7d81e01b2209fa44c81e9012f3b8d109c72ea4619bc8d3e41205af99c2810b',
      matchStatus: 'Pending Backend Scan',
      matchingDocumentRef: null,
      suspiciousIndicators: [
        'Issuer signatory confirmation still pending in backend queue',
      ],
    },
  },
  {
    id: 'OT-2026-1025',
    candidateName: 'Vikram Joshi',
    companyName: 'Apex Global Hiring Co.',
    jobRole: 'Remote Cloud Associate',
    ctc: '₹32,00,000',
    offerId: 'OT-2026-1025',
    issueDate: '2026-11-12',
    expiryDate: '2026-11-30',
    status: 'Rejected',
    statusReason:
      'Document failed backend authenticity verification and matched previously reported counterfeit letters.',
    duplicateDetection: {
      documentHash:
        'e91f03b477c812a109fd2b4e5a8819c3e2017d5489fa10b63e47c21899a4d50c',
      matchStatus: 'Exact Hash Duplicate',
      matchingDocumentRef: 'OT-FAKE-8812 (Confirmed Fraud Cluster · 14 matches)',
      suspiciousIndicators: [
        'Exact SHA-256 hash matches 14 previously flagged counterfeit offer PDFs',
        'Claimed company domain is absent from verified organization registry',
        'Signatory watermark mismatch reported by backend audit',
      ],
    },
  },
  {
    id: 'OT-2026-0984',
    candidateName: 'Priya Sharma',
    companyName: 'FinEdge Solutions',
    jobRole: 'Associate Software Engineer',
    ctc: '₹17,50,000',
    offerId: 'OT-2026-0984',
    issueDate: '2026-09-10',
    expiryDate: '2026-10-10',
    status: 'Expired',
    statusReason:
      'Offer validity window elapsed on Oct 10, 2026 before completion. Request re-issuance from HR if still active.',
    duplicateDetection: {
      documentHash:
        '4b92c7d10e883a615f22b9104e8d3c1902fa74b8c9d112e5a83c7b4011fe892d',
      matchStatus: 'No Match Found',
      matchingDocumentRef: null,
      suspiciousIndicators: [
        'Offer acceptance expiry date (2026-10-10) has already passed',
      ],
    },
  },
];

/* ── API-ready functions for Python Flask Backend ── */

/**
 * Submit uploaded PDF metadata + SHA-256 hash to Flask verification endpoint.
 * Note: Frontend never marks newly uploaded unverified documents as Verified.
 */
export async function submitOfferVerificationApi(payload) {
  await delay(300);
  // ── Real Flask call ──
  // const formData = new FormData();
  // formData.append('file', payload.file);
  // formData.append('metadata', JSON.stringify(payload.metadata));
  // return api.post('/offers/verify', formData);

  const hash = payload.documentHash || 'pending-sha256-hash';
  return {
    id: payload.offerId,
    candidateName: payload.candidateName,
    companyName: payload.companyName,
    jobRole: payload.jobRole,
    ctc: payload.ctc,
    offerId: payload.offerId,
    issueDate: payload.issueDate,
    expiryDate: payload.expiryDate || null,
    status: 'Pending',
    statusReason:
      'Document queued for Python Flask signature validation and company registry matching.',
    duplicateDetection: {
      documentHash: hash,
      matchStatus: 'Pending Backend Scan',
      matchingDocumentRef: null,
      suspiciousIndicators: [],
    },
  };
}

/**
 * Query duplicate detection result by Offer ID or SHA-256 hash.
 */
export async function fetchDuplicateCheckApi(offerId) {
  await delay(200);
  // return api.get(`/offers/${offerId}/duplicate-check`);
  const found = VERIFICATION_SAMPLE_RECORDS.find((r) => r.offerId === offerId);
  return (
    found?.duplicateDetection || {
      documentHash: 'Pending Flask API hash lookup',
      matchStatus: 'Pending Backend Scan',
      matchingDocumentRef: null,
      suspiciousIndicators: [],
    }
  );
}

/**
 * Submit fraud report with supporting evidence metadata / FormData to Flask.
 */
export async function submitFraudReportApi(payload) {
  await delay(300);
  // ── Real Flask call ──
  // const formData = new FormData();
  // formData.append('reportType', payload.reportType);
  // formData.append('companyName', payload.companyName);
  // formData.append('description', payload.description);
  // payload.evidenceFiles?.forEach((f) => formData.append('evidence', f.file));
  // return api.post('/fraud-reports', formData);

  return {
    ...payload,
    id: `FR-${Math.floor(420 + Math.random() * 550)}`,
    submittedAt: new Date().toISOString().slice(0, 10),
    status: 'Submitted',
  };
}
