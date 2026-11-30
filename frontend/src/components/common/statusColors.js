/**
 * @fileoverview Single source of truth for mapping domain status labels
 * (offers, consent, accounts, company verification, fraud cases, appeals)
 * to Badge colour names.
 */

/** Badge colour used when a status has no explicit mapping. */
export const DEFAULT_STATUS_COLOR = 'gray';

/**
 * Badge colour keyed by status label.
 * @readonly
 * @type {Readonly<Record<string, string>>}
 */
export const STATUS_COLORS = Object.freeze({
  // Offer / verification lifecycle
  Verified: 'success',
  Pending: 'warning',
  Rejected: 'danger',
  Flagged: 'danger',
  Expired: 'gray',
  // Compensation consent & admin verification requests
  Approved: 'success',
  Revoked: 'gray',
  'Not Requested': 'gray',
  // Account standing
  Active: 'success',
  'Under Review': 'warning',
  'Pending Review': 'warning',
  Suspended: 'danger',
  Blacklisted: 'danger',
  // Company verification
  'Pending Approval': 'warning',
  // Fraud investigations
  Submitted: 'warning',
  'Under Investigation': 'accent',
  'Confirmed Fraud': 'danger',
  Dismissed: 'gray',
  // Blacklist appeals
  'No Appeal': 'gray',
  'Under Appeal Review': 'warning',
  'Appeal Denied': 'danger',
  'Reinstated / Removed': 'success',
});

/**
 * Badge colour keyed by audit-log severity.
 * @readonly
 * @type {Readonly<Record<string, string>>}
 */
export const SEVERITY_COLORS = Object.freeze({
  success: 'success',
  warning: 'warning',
  danger: 'danger',
  info: 'navy',
});

/** AI trust scores at or above this value are shown as healthy. */
const TRUST_SCORE_HIGH = 85;
/** AI trust scores at or above this value (but below high) are shown as cautionary. */
const TRUST_SCORE_MEDIUM = 65;

/**
 * Resolves the Badge colour for a status label.
 *
 * @param {string} status - Status label, e.g. `"Verified"`.
 * @returns {string} Badge colour name; falls back to gray for unknown statuses.
 */
export function getStatusColor(status) {
  return STATUS_COLORS[status] || DEFAULT_STATUS_COLOR;
}

/**
 * Resolves the Badge colour for an audit-log severity.
 *
 * @param {string} severity - One of `success`, `warning`, `danger`, `info`.
 * @returns {string} Badge colour name; falls back to gray for unknown severities.
 */
export function getSeverityColor(severity) {
  return SEVERITY_COLORS[severity] || DEFAULT_STATUS_COLOR;
}

/**
 * Returns the text colour class for an AI trust / domain score percentage.
 *
 * @param {number} score - Score from 0 to 100.
 * @returns {string} Tailwind text colour class.
 */
export function getTrustScoreTextClass(score) {
  if (score >= TRUST_SCORE_HIGH) return 'text-success-600';
  if (score >= TRUST_SCORE_MEDIUM) return 'text-warning-600';
  return 'text-danger-600';
}
