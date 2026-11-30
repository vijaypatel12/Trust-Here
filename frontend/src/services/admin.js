/**
 * @module services/admin
 * @description Admin console service. The Flask admin endpoints are not available
 * yet, so each function simulates latency and echoes the contract the backend
 * will fulfil; the intended endpoint is documented on every function.
 *
 * POLICY: never blacklist a candidate, HR professional, or company based solely
 * on an allegation. Every blacklist entry requires verified supporting evidence
 * and a completed admin review.
 */

import { createDisplayId, toIsoDate } from '../utils/helpers';
import { simulateLatency } from './mockLatency';

export {
  INITIAL_ADMIN_CANDIDATES,
  INITIAL_ADMIN_HR,
  INITIAL_ADMIN_COMPANIES,
  INITIAL_VERIFICATION_REQUESTS,
  INITIAL_FRAUD_REPORTS,
  INITIAL_BLACKLIST,
  INITIAL_AUDIT_LOGS,
  INITIAL_ADMIN_NOTIFICATIONS,
  ADMIN_ANALYTICS_TREND,
  ADMIN_ENTITY_VERIFICATION_CHART,
} from './fixtures/admin';

/**
 * Record an admin decision on a company's verification.
 * Backend contract: `POST /admin/companies/:companyId/verify`.
 * @param {string} companyId - Company identifier.
 * @param {string} decision - `'Verified'` or `'Rejected'`.
 * @param {string} [reviewNote] - Reviewer remarks.
 * @returns {Promise<{companyId: string, decision: string, reviewNote: (string|undefined), reviewedAt: string}>} Review receipt.
 */
export async function updateCompanyVerificationApi(companyId, decision, reviewNote) {
  await simulateLatency(280);
  return {
    companyId,
    decision,
    reviewNote,
    reviewedAt: new Date().toISOString(),
  };
}

/**
 * Resolve an item in the verification request queue.
 * Backend contract: `POST /admin/verification-requests/:requestId`.
 * @param {string} requestId - Verification request identifier.
 * @param {string} decision - `'Approved'` or `'Rejected'`.
 * @param {string} [adminNote] - Reviewer remarks.
 * @returns {Promise<{requestId: string, decision: string, adminNote: (string|undefined), resolvedAt: string}>} Resolution receipt.
 */
export async function resolveVerificationRequestApi(requestId, decision, adminNote) {
  await simulateLatency(260);
  return {
    requestId,
    decision,
    adminNote,
    resolvedAt: new Date().toISOString(),
  };
}

/**
 * Persist investigation changes to a fraud report.
 * Backend contract: `PATCH /admin/fraud-reports/:reportId`.
 * @param {string} reportId - Fraud report identifier.
 * @param {Object} payload - Fields to update (evidence, status, decision notes, ...).
 * @returns {Promise<Object>} The updated fields together with `reportId`.
 */
export async function updateFraudReportApi(reportId, payload) {
  await simulateLatency(280);
  return { reportId, ...payload };
}

/**
 * Commit a confirmed fraud case to the blacklist.
 * Backend contract: `POST /admin/blacklist`.
 * @param {Object} payload - Blacklist entry built from a confirmed fraud report.
 * @returns {Promise<Object>} The saved entry including its `id` and `confirmedAt` date.
 */
export async function commitBlacklistCaseApi(payload) {
  await simulateLatency(300);
  return {
    ...payload,
    id: createDisplayId('BL', 505, 490),
    confirmedAt: toIsoDate(),
  };
}

/**
 * Update the appeal status of a blacklist entry.
 * Backend contract: `PATCH /admin/blacklist/:blacklistId/appeal`.
 * @param {string} blacklistId - Blacklist entry identifier.
 * @param {string} appealStatus - New appeal status.
 * @param {string} [appealNote] - Reviewer remarks.
 * @returns {Promise<{blacklistId: string, appealStatus: string, appealNote: (string|undefined)}>} Update receipt.
 */
export async function updateBlacklistAppealApi(blacklistId, appealStatus, appealNote) {
  await simulateLatency(260);
  return { blacklistId, appealStatus, appealNote };
}

/**
 * Change the account status of a candidate or HR user.
 * Backend contract: `PATCH /admin/users/:userType/:userId/status`.
 * @param {'candidate'|'hr'} userType - Kind of account being updated.
 * @param {string} userId - Account identifier.
 * @param {string} accountStatus - New account status.
 * @param {string} [reason] - Justification recorded with the change.
 * @returns {Promise<{userType: string, userId: string, accountStatus: string, reason: (string|undefined)}>} Update receipt.
 */
export async function updateAccountStatusApi(userType, userId, accountStatus, reason) {
  await simulateLatency(240);
  return { userType, userId, accountStatus, reason };
}

/**
 * Save platform governance settings.
 * Backend contract: `PUT /admin/settings`.
 * @param {Object} settingsPayload - Complete settings object.
 * @returns {Promise<Object>} The saved settings.
 */
export async function saveAdminSettingsApi(settingsPayload) {
  await simulateLatency(250);
  return settingsPayload;
}
