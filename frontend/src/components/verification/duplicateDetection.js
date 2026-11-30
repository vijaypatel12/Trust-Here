/**
 * @fileoverview Duplicate-detection match statuses shared by the detection
 * panel and the dialogs that build fallback results for it.
 */

/**
 * Possible outcomes of the document duplicate scan.
 * @readonly
 * @enum {string}
 */
export const MATCH_STATUS = Object.freeze({
  NO_MATCH: 'No Match Found',
  EXACT_DUPLICATE: 'Exact Hash Duplicate',
  TEMPLATE_CLONE: 'Suspected Template Clone',
  PENDING_SCAN: 'Pending Backend Scan',
});

/**
 * Badge colour keyed by match status.
 * @readonly
 * @type {Readonly<Record<string, string>>}
 */
export const MATCH_STATUS_COLORS = Object.freeze({
  [MATCH_STATUS.NO_MATCH]: 'success',
  [MATCH_STATUS.EXACT_DUPLICATE]: 'danger',
  [MATCH_STATUS.TEMPLATE_CLONE]: 'danger',
  [MATCH_STATUS.PENDING_SCAN]: 'warning',
});

/**
 * Infers a match status from a verification status when the backend has not
 * returned a duplicate-detection result yet.
 *
 * @param {string} verificationStatus - Offer verification status (e.g. `"Pending"`).
 * @param {{status: string, matchStatus: string}} failure - The verification
 *   status that signals a failed check, and the match status to report for it.
 * @returns {string} One of the {@link MATCH_STATUS} values.
 */
export function inferMatchStatus(verificationStatus, failure) {
  if (verificationStatus === failure.status) return failure.matchStatus;
  if (verificationStatus === 'Pending') return MATCH_STATUS.PENDING_SCAN;
  return MATCH_STATUS.NO_MATCH;
}
