/**
 * @module services/candidate
 * @description Candidate service backed by the Flask API under `/api/v1`.
 * The backend returns snake_case DTOs with its own status vocabulary; the
 * mapper functions below translate them into the camelCase shape the candidate
 * UI components consume. No verification result is ever fabricated client-side.
 */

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

// Fallbacks for values the backend did not supply or the UI does not recognise.
const DEFAULT_FRAUD_REPORT_TYPE = 'Suspicious Activity';
const MISSING_VALUE_LABEL = '—';

// Backend category -> UI fraud report type.
const FRAUD_CATEGORY_TO_TYPE = {
  forged_document: 'Fake Offer Letter',
  impersonated_company: 'Company Impersonation',
  duplicate_abuse: 'Duplicate / Cloned Document',
  other: DEFAULT_FRAUD_REPORT_TYPE,
};

const BYTES_PER_KB = 1024;
const BYTES_PER_MB = BYTES_PER_KB * 1024;

/**
 * Format a byte count as a human-readable size.
 * @param {number|null|undefined} bytes - Size in bytes.
 * @returns {string} Size such as `'512 B'`, `'1.5 KB'` or `'2.40 MB'`; empty when unknown.
 */
function formatBytes(bytes) {
  if (bytes === null || bytes === undefined) return '';
  if (bytes < BYTES_PER_KB) return `${bytes} B`;
  if (bytes < BYTES_PER_MB) return `${(bytes / BYTES_PER_KB).toFixed(1)} KB`;
  return `${(bytes / BYTES_PER_MB).toFixed(2)} MB`;
}

/**
 * Translate a backend fraud report's status/outcome pair into the UI status label.
 * @param {{status: string, outcome: (string|undefined)}} raw - Backend fraud report.
 * @returns {string} One of the investigation status labels.
 */
function toInvestigationStatus(raw) {
  if (raw.status === 'under_review') return 'Under Investigation';
  if (raw.status === 'closed') {
    return raw.outcome === 'substantiated' ? 'Confirmed Fraud' : 'Dismissed';
  }
  return 'Submitted';
}

/**
 * Seed notifications (cosmetic; the backend has no candidate feed yet).
 * @type {Array<{id: string, title: string, message: string, time: string, read: boolean, link: string}>}
 */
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

/**
 * Map a backend offer DTO to the shape rendered by the candidate UI.
 * @param {Object|null|undefined} raw - Backend offer.
 * @returns {Object|null} UI offer, or `null` when no offer was returned.
 */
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

/**
 * Map a backend consent DTO to the shape rendered by the consent screen.
 * @param {Object|null|undefined} raw - Backend consent request.
 * @returns {Object|null} UI consent request, or `null` when none was returned.
 */
export function mapConsent(raw) {
  if (!raw) return null;
  const scope = (raw.field_scope || []).map(
    (field) => FIELD_SCOPE_LABELS[field] || field,
  );
  return {
    id: raw.id,
    hrName: raw.grantee_user_name || 'HR Team',
    hrEmail: raw.grantee_user_email || MISSING_VALUE_LABEL,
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

/**
 * Map a backend fraud report DTO to the shape rendered by the fraud screens.
 * @param {Object|null|undefined} raw - Backend fraud report.
 * @returns {Object|null} UI fraud report, or `null` when none was returned.
 */
export function mapFraudReport(raw) {
  if (!raw) return null;
  return {
    id: raw.id,
    reportType: FRAUD_CATEGORY_TO_TYPE[raw.category] || DEFAULT_FRAUD_REPORT_TYPE,
    companyName: raw.target_label || MISSING_VALUE_LABEL,
    companyClaimed: raw.target_label || MISSING_VALUE_LABEL,
    recruiterContact: '',
    offerId: raw.target_type === 'offer' ? raw.target_id : 'N/A',
    submittedAt: raw.created_at,
    status: toInvestigationStatus(raw),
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

/**
 * List the signed-in candidate's uploaded offers.
 * @returns {Promise<Object[]>} UI offers (empty when the candidate has none).
 */
export async function fetchCandidateOffers() {
  const res = await api.get('/offers');
  const rows = res?.data?.offers || [];
  return rows.map(mapOffer);
}

/**
 * Upload an offer letter for verification.
 * Only the trusted multipart fields are sent; company_id, salary, status and
 * hashes are never supplied by the client because the backend derives them.
 * @param {Object} payload - Upload form values.
 * @param {File} payload.file - Offer letter document.
 * @param {string} payload.role_title - Job title stated on the offer.
 * @param {string} [payload.issued_on] - Issue date (`YYYY-MM-DD`).
 * @param {string} [payload.declared_company_name] - Company named on the offer.
 * @param {string} [payload.declared_candidate_name] - Candidate named on the offer.
 * @returns {Promise<Object|null>} The created UI offer.
 */
export async function uploadCandidateOffer(payload) {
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

/**
 * Fetch the duplicate-detection result for an uploaded offer.
 * @param {string} offerId - Offer identifier.
 * @returns {Promise<{documentHash: string, matchStatus: string, matchingDocumentRef: (string|null), suspiciousIndicators: string[]}|null>}
 *   Duplicate summary, or `null` when the backend returned no data.
 */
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

/**
 * List compensation-access requests addressed to the signed-in candidate.
 * @returns {Promise<Object[]>} UI consent requests.
 */
export async function fetchCandidateConsents() {
  const res = await api.get('/consents');
  const rows = Array.isArray(res?.data) ? res.data : [];
  return rows.map(mapConsent);
}

/**
 * Grant or deny a compensation-access request. Anything other than
 * `'Approved'` is sent as a denial so access is never granted by accident.
 * @param {string} requestId - Consent request identifier.
 * @param {'Approved'|'Rejected'} decision - Candidate's decision.
 * @returns {Promise<Object|null>} The updated UI consent request.
 */
export async function respondToConsentRequest(requestId, decision) {
  const res = await api.post(`/consents/${requestId}/decision`, {
    decision: CONSENT_DECISION_TO_API[decision] || 'deny',
  });
  return mapConsent(res?.data);
}

/**
 * Revoke a previously granted compensation-access consent.
 * @param {string} requestId - Consent request identifier.
 * @returns {Promise<{id: string, status: string}>} Revocation receipt.
 */
export async function revokeConsentGrant(requestId) {
  await api.post(`/consents/${requestId}/revoke`);
  return { id: requestId, status: 'Revoked' };
}

/* ── Fraud reporting ── */

/**
 * List fraud reports filed by the signed-in candidate.
 * @returns {Promise<Object[]>} UI fraud reports.
 */
export async function fetchCandidateFraudReports() {
  const res = await api.get('/fraud-reports/mine');
  const rows = res?.data?.reports || [];
  return rows.map(mapFraudReport);
}

/**
 * File a fraud report against one of the candidate's uploaded offers, then
 * attach each supporting evidence file to the created report.
 * @param {Object} payload - Fraud report form values.
 * @param {string} payload.offerId - UUID of the offer being reported.
 * @param {string} payload.reportType - One of `FRAUD_REPORT_TYPES`.
 * @param {string} payload.description - Narrative of what happened.
 * @param {Array<{id: string, name: string, size: string, file: (File|undefined)}>} [payload.evidenceFiles] - Evidence attachments.
 * @param {string} [payload.companyName] - Company name used when the backend has no label.
 * @param {string} [payload.companyClaimed] - Claimed company used when the backend has no label.
 * @returns {Promise<Object>} The created UI fraud report.
 * @throws {Error} When `payload.offerId` is not a valid offer UUID, or a request fails.
 */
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
