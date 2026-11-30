/**
 * @fileoverview Compensation-consent rules shared by HR views. Salary data is
 * only ever shown when the candidate's consent status is Approved.
 */

/** Candidate consent statuses used by HR views. */
export const CONSENT_STATUS = Object.freeze({
  APPROVED: 'Approved',
  PENDING: 'Pending',
  REJECTED: 'Rejected',
  REVOKED: 'Revoked',
  NOT_REQUESTED: 'Not Requested',
});

/** Consent statuses from which HR may send a (new) permission request. */
const REQUESTABLE_STATUSES = new Set([
  CONSENT_STATUS.NOT_REQUESTED,
  CONSENT_STATUS.REJECTED,
  CONSENT_STATUS.REVOKED,
]);

/**
 * Whether HR may send a compensation permission request to the candidate.
 *
 * @param {{consentStatus: string}} candidate - Candidate record.
 * @returns {boolean} True when no request is pending or approved.
 */
export function canRequestConsent(candidate) {
  return REQUESTABLE_STATUSES.has(candidate.consentStatus);
}

/**
 * Whether the candidate's compensation details may be displayed to HR.
 *
 * @param {{consentStatus: string, compensation?: object|null}} candidate - Candidate record.
 * @returns {boolean} True only when consent is approved and compensation data is present.
 */
export function hasCompensationAccess(candidate) {
  return candidate.consentStatus === CONSENT_STATUS.APPROVED && Boolean(candidate.compensation);
}
