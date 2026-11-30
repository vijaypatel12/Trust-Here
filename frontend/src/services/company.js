/**
 * @module services/company
 * @description Company portal service. The Flask company endpoints are not
 * available yet, so each function simulates latency and echoes the contract the
 * backend will fulfil; the intended endpoint is documented on every function.
 *
 * NOTE: a company's verification status may only become `'Verified'` after an
 * actual OfferTrust Admin approval; it is never set from this module.
 */

import { toIsoDate } from '../utils/helpers';
import { simulateLatency } from './mockLatency';

export {
  INITIAL_COMPANY_PROFILE,
  INITIAL_COMPANY_OFFERS,
  INITIAL_UPLOADED_OFFER_CLAIMS,
  INITIAL_COMPANY_HISTORY,
  INITIAL_COMPANY_NOTIFICATIONS,
} from './fixtures/company';

/**
 * Issue a new offer from the company registry.
 * Backend contract: `POST /company/offers`.
 * @param {Object} payload - Offer to issue.
 * @returns {Promise<Object>} The saved offer.
 */
export async function issueCompanyOffer(payload) {
  await simulateLatency(300);
  return payload;
}

/**
 * Change the status of an issued offer.
 * Backend contract: `PATCH /company/offers/:offerId`.
 * @param {string} offerId - Offer identifier.
 * @param {string} status - New offer status.
 * @returns {Promise<{offerId: string, status: string}>} Update receipt.
 */
export async function updateCompanyOfferStatus(offerId, status) {
  await simulateLatency(250);
  return { offerId, status };
}

/**
 * Confirm or reject an offer a candidate claims the company issued.
 * Backend contract: `POST /company/verify/:claimId`.
 * @param {string} claimId - Uploaded offer claim identifier.
 * @param {string} decision - `'Verified'` or `'Rejected'`.
 * @param {string} [note] - Reviewer remarks.
 * @returns {Promise<{claimId: string, status: string, note: (string|undefined), date: string}>} Decision receipt.
 */
export async function verifyUploadedOfferClaim(claimId, decision, note) {
  await simulateLatency(300);
  return {
    claimId,
    status: decision,
    note,
    date: toIsoDate(),
  };
}

/**
 * Save changes to the company profile.
 * Backend contract: `PUT /company/profile`.
 * @param {Object} profilePayload - Profile fields to update.
 * @returns {Promise<Object>} The saved profile fields.
 */
export async function updateCompanyProfileApi(profilePayload) {
  await simulateLatency(300);
  return profilePayload;
}
