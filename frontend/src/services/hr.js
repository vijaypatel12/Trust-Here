/**
 * @module services/hr
 * @description HR portal service. The Flask HR endpoints are not available yet,
 * so each function simulates latency and echoes the contract the backend will
 * fulfil; the intended endpoint is documented on every function.
 *
 * PRIVACY: candidate compensation is never exposed unless
 * `consentStatus === 'Approved'`.
 */

import { toIsoDate } from '../utils/helpers';
import { simulateLatency } from './mockLatency';

export {
  INITIAL_HR_CANDIDATES,
  INITIAL_HR_HISTORY,
  INITIAL_HR_FRAUD_ALERTS,
  INITIAL_HR_NOTIFICATIONS,
} from './fixtures/hr';

/**
 * Ask a candidate for permission to view their verified compensation.
 * Backend contract: `POST /hr/candidates/:candidateId/consent-request`.
 * @param {string} candidateId - Candidate identifier.
 * @param {string} scope - Compensation fields being requested.
 * @param {string} reason - Business justification shown to the candidate.
 * @returns {Promise<{candidateId: string, consentStatus: string, consentScope: string, reason: string, consentRequestedAt: string}>} Pending consent request.
 */
export async function requestCandidateCompensationConsent(candidateId, scope, reason) {
  await simulateLatency(300);
  return {
    candidateId,
    consentStatus: 'Pending',
    consentScope: scope,
    reason,
    consentRequestedAt: toIsoDate(),
  };
}

/**
 * Update the verification status of an offer the HR user is authorized to review.
 * Backend contract: `PATCH /hr/offers/:offerId/verification`.
 * @param {string} offerId - Offer identifier.
 * @param {string} newStatus - New verification status.
 * @param {string} [note] - Reviewer remarks.
 * @returns {Promise<{offerId: string, status: string, note: (string|undefined), updatedAt: string}>} Update receipt.
 */
export async function updateOfferVerificationStatus(offerId, newStatus, note) {
  await simulateLatency(300);
  return {
    offerId,
    status: newStatus,
    note,
    updatedAt: toIsoDate(),
  };
}

/**
 * File a fraud alert raised by an HR professional.
 * Backend contract: `POST /hr/fraud-alerts`.
 * @param {Object} payload - Fraud alert to submit.
 * @returns {Promise<Object>} The submitted alert.
 */
export async function submitHrFraudAlert(payload) {
  await simulateLatency(300);
  return payload;
}
