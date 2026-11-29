// Candidate service - talks to the Flask backend under /api/v1.
// The backend returns snake_case DTOs with its own status vocabulary; the
// mapper functions below translate them into the camelCase shape the candidate
// UI components consume. No verification result is ever fabricated client-side.

import api from './api';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Backend verification_status / offer-verification vocabulary -> UI labels.
const VERIFICATION_TO_UI = {
  Verified: 'Verified',
  'Pending Verification': 'Pending',
  Pending: 'Pending',
  Rejected: 'Rejected',
  Expired: 'Expired',
};

// Backend consent status -> the labels the consent screen renders.
const CONSENT_STATUS_TO_UI = {
  requested: 'Pending',
  granted: 'Approved',
  denied: 'Rejected',
  revoked: 'Revoked',
  expired: 'Expired',
};

// UI decision label -> backend `decision` value.
const CONSENT_DECISION_TO_API = {
  Approved: 'grant',
  Rejected: 'deny',
};

const FIELD_SCOPE_LABELS = {
  currency: 'Currency',
  base_amount: 'Base Salary',
  bonus_amount: 'Bonus / Variable Pay',
  equity_note: 'Equity / ESOP Note',
  pay_period: 'Pay Period',
};

const PURPOSE_LABELS = {
  compensation_benchmark: 'Compensation benchmarking & parity review.',
  offer_confirmation: 'Offer confirmation and background validation.',
};

// UI fraud report type -> backend category.
const FRAUD_TYPE_TO_CATEGORY = {
  'Fake Offer Letter': 'forged_document',
  'Duplicate / Cloned Document': 'duplicate_abuse',
  'Upfront Fee / Deposit Scam': 'other',
  'Company Impersonation': 'impersonated_company',
  'Tampered Salary / CTC': 'forged_document',
  'Unauthorized Recruiter': 'impersonated_company',
};

// Backend category -> UI fraud report type.
const FRAUD_CATEGORY_TO_TYPE = {
  forged_document: 'Fake Offer Letter',
  impersonated_company: 'Company Impersonation',
  duplicate_abuse: 'Duplicate / Cloned Document',
  other: 'Suspicious Activity',
};

function formatBytes(bytes) {
  if (bytes === null || bytes === undefined) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/* ── Notifications (cosmetic; the backend has no candidate feed yet) ── */
export const INITIAL_NOTIFICATIONS = [
  {
    id: 'N-1',
    title: 'Welcome to OfferTrust',
    message: 'Upload an offer letter to start AI-assisted verification.',
    time: 'Just now',
    read: false,
    link: '/candidate/upload',
  },
];

/* ── Mappers ── */
export function mapOffer(raw) {
  if (!raw) return null;
  const history = raw.verification_history || [];
  const latestNote = history.length ? history[history.length - 1].note : null;
  return {
    id: raw.id,
    offerId: raw.id,
    candidateName: raw.declared_candidate_name,
    companyName: raw.declared_company_name || 'Unknown Company',
    jobRole: raw.role_title || 'Not specified',
    // Compensation is never collected from the uploader (it is rejected by the
    // backend as untrusted), so the owner has no CTC to show here.
    ctc: null,
    issueDate: raw.issued_on,
    expiryDate: null,
    uploadDate: raw.created_at,
    status: VERIFICATION_TO_UI[raw.verification_status] || 'Pending',
    trustScore: null,
    fileName: raw.original_filename,
    fileSize: formatBytes(raw.byte_size),
    sha256: raw.sha256,
    duplicateDetection: {
      documentHash: raw.sha256,
      matchStatus: 'Pending Backend Scan',
      matchingDocumentRef: null,
      suspiciousIndicators: [],
    },
    aiChecks: [],
    notes: latestNote,
    verificationHistory: history,
  };
}

export function mapConsent(raw) {
  if (!raw) return null;
  const scope = (raw.field_scope || []).map(
    (field) => FIELD_SCOPE_LABELS[field] || field,
  );
  return {
    id: raw.id,
    hrName: raw.grantee_user_name || 'HR Team',
    hrEmail: raw.grantee_user_email || '—',
    companyName: raw.grantee_company_name || 'Unknown Organization',
    offerId: raw.offer_id,
    jobRole: raw.offer_role_title || 'Offer',
    requestedScope: scope.length ? scope.join(', ') : 'Verified CTC Details',
    reason: PURPOSE_LABELS[raw.purpose] || 'Compensation verification request.',
    requestedAt: raw.created_at,
    respondedAt: raw.decided_at,
    status: CONSENT_STATUS_TO_UI[raw.status] || 'Pending',
  };
}

export function mapFraudReport(raw) {
  if (!raw) return null;
  let status = 'Submitted';
  if (raw.status === 'under_review') status = 'Under Investigation';
  else if (raw.status === 'closed') {
    status = raw.outcome === 'substantiated' ? 'Confirmed Fraud' : 'Dismissed';
  }
  return {
    id: raw.id,
    reportType: FRAUD_CATEGORY_TO_TYPE[raw.category] || 'Suspicious Activity',
    companyName: raw.target_label || '—',
    companyClaimed: raw.target_label || '—',
    recruiterContact: '',
    offerId: raw.target_type === 'offer' ? raw.target_id : 'N/A',
    submittedAt: raw.created_at,
    status,
    description: raw.narrative || '',
    summary: raw.narrative || '',
    evidenceFiles: (raw.evidence || []).map((ev) => ({
      id: ev.id,
      name: ev.original_filename,
      size: formatBytes(ev.byte_size),
    })),
  };
}

/* ── Offers ── */
export async function fetchCandidateOffers() {
  const res = await api.get('/offers');
  const rows = res?.data?.offers || [];
  return rows.map(mapOffer);
}

export async function uploadCandidateOffer(payload) {
  // `payload` supplies the trusted multipart fields only. company_id, salary,
  // status and hashes are never sent: the backend derives them.
  const form = new FormData();
  form.append('file', payload.file);
  form.append('role_title', payload.role_title);
  if (payload.issued_on) form.append('issued_on', payload.issued_on);
  if (payload.declared_company_name) {
    form.append('declared_company_name', payload.declared_company_name);
  }
  if (payload.declared_candidate_name) {
    form.append('declared_candidate_name', payload.declared_candidate_name);
  }
  const res = await api.post('/offers', form);
  return mapOffer(res?.data);
}

export async function fetchOfferDuplicates(offerId) {
  const res = await api.get(`/offers/${offerId}/duplicates`);
  const data = res?.data;
  if (!data) return null;
  const isDuplicate = !!data.is_exact_duplicate;
  return {
    documentHash: data.sha256,
    matchStatus: isDuplicate ? 'Exact Hash Duplicate' : 'No Match Found',
    matchingDocumentRef: isDuplicate
      ? `${data.duplicate_count} matching document(s) on file`
      : null,
    suspiciousIndicators: isDuplicate
      ? [
          `SHA-256 hash matches ${data.duplicate_count} previously uploaded document(s).`,
        ]
      : [],
  };
}

/* ── Compensation consent ── */
export async function fetchCandidateConsents() {
  const res = await api.get('/consents');
  const rows = Array.isArray(res?.data) ? res.data : [];
  return rows.map(mapConsent);
}

export async function respondToConsentRequest(requestId, decision) {
  const res = await api.post(`/consents/${requestId}/decision`, {
    decision: CONSENT_DECISION_TO_API[decision] || 'deny',
  });
  return mapConsent(res?.data);
}

export async function revokeConsentGrant(requestId) {
  await api.post(`/consents/${requestId}/revoke`);
  return { id: requestId, status: 'Revoked' };
}

/* ── Fraud reporting ── */
export async function fetchCandidateFraudReports() {
  const res = await api.get('/fraud-reports/mine');
  const rows = res?.data?.reports || [];
  return rows.map(mapFraudReport);
}

export async function submitCandidateFraudReport(payload) {
  const offerId = UUID_RE.test(payload.offerId || '') ? payload.offerId : null;
  if (!offerId) {
    // The backend requires a typed target (offer/company/user UUID or hash).
    // Free-text company names cannot be filed directly, so the candidate must
    // point at one of their uploaded offers.
    throw new Error(
      'Please select the related offer you are reporting so it can be investigated.',
    );
  }

  const res = await api.post('/fraud-reports', {
    target_type: 'offer',
    target_id: offerId,
    category: FRAUD_TYPE_TO_CATEGORY[payload.reportType] || 'other',
    narrative: payload.description,
  });
  const created = res?.data;

  // Attach supporting evidence to the newly created report.
  for (const evidence of payload.evidenceFiles || []) {
    if (!evidence.file) continue;
    const form = new FormData();
    form.append('file', evidence.file);
    if (payload.description) form.append('description', payload.description);
    await api.post(`/fraud-reports/${created.id}/evidence`, form);
  }

  const mapped = mapFraudReport(created);
  return {
    ...mapped,
    companyName: created.target_label || payload.companyName || mapped.companyName,
    companyClaimed: created.target_label || payload.companyClaimed || mapped.companyName,
    evidenceFiles:
      mapped.evidenceFiles.length > 0
        ? mapped.evidenceFiles
        : (payload.evidenceFiles || []).map((f) => ({
            id: f.id,
            name: f.name,
            size: f.size,
          })),
  };
}
