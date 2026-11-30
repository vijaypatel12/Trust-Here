/**
 * @module services/auth
 * @description Authentication service wired to the Flask backend
 * (`/api/v1/auth` and `/api/v1/me`).
 */

import api from './api';

/**
 * @typedef {Object} AuthUser
 * @property {string} id - User identifier.
 * @property {string} email - Login email address.
 * @property {string} role - Frontend role (`candidate`, `hr`, `company` or `admin`).
 * @property {string} status - Account status reported by the backend.
 * @property {string|null} name - Display name.
 * @property {string|null} phone - Contact phone number.
 * @property {string|null} companyId - Company the user belongs to, if any.
 */

/**
 * @typedef {Object} AuthSession
 * @property {AuthUser|null} user - Authenticated user profile.
 * @property {string} token - Access token for subsequent requests.
 */

// The backend uses company_admin / administrator; the React app speaks in the
// shorter candidate / hr / company / admin vocabulary (see utils/roles.js).
const ROLE_TO_BACKEND = {
  candidate: 'candidate',
  hr: 'hr',
  company: 'company_admin',
};

const ROLE_FROM_BACKEND = {
  candidate: 'candidate',
  hr: 'hr',
  company_admin: 'company',
  administrator: 'admin',
};

// Roles whose registration also creates or joins a company record.
const COMPANY_SCOPED_ROLES = ['company', 'hr'];

const GENERIC_RESET_MESSAGE =
  'If an account exists for that email, password reset instructions have been sent.';

/**
 * Translate a backend role into the frontend role vocabulary.
 * @param {string} role - Backend role identifier.
 * @returns {string} Frontend role, or the input unchanged when unknown.
 */
function normalizeRole(role) {
  return ROLE_FROM_BACKEND[role] || role;
}

/**
 * Extract the lowercase domain from an email address.
 * @param {string} email - Email address.
 * @returns {string} Domain part, or an empty string when the address is malformed.
 */
function domainFromEmail(email) {
  const parts = String(email || '').split('@');
  return parts.length === 2 ? parts[1].trim().toLowerCase() : '';
}

/**
 * Shape a backend user into the object the React app expects.
 * @param {Object|null|undefined} raw - Backend user
 *   (`{ id, email, role, status, company_id, display_name }`).
 * @returns {AuthUser|null} Normalized user, or `null` when no user was returned.
 */
function normalizeUser(raw) {
  if (!raw) return null;
  return {
    id: raw.id,
    email: raw.email,
    role: normalizeRole(raw.role),
    status: raw.status,
    name: raw.display_name || raw.name || null,
    phone: raw.phone ?? null,
    companyId: raw.company_id ?? null,
  };
}

/**
 * Fetch the authenticated profile.
 * @param {string} [token] - Explicit access token; needed right after login,
 *   before the token has been persisted. Falls back to the stored token.
 * @returns {Promise<AuthUser|null>} Normalized profile.
 */
async function fetchProfile(token) {
  const res = await api.get('/me', token === undefined ? undefined : { token });
  return normalizeUser(res?.data);
}

/**
 * Map the registration form to the backend registration contract.
 * @param {Object} payload - Registration form values.
 * @param {string} payload.email - Email address.
 * @param {string} payload.password - Chosen password.
 * @param {string} payload.role - Frontend role.
 * @param {string} [payload.name] - Person's name (candidate and HR sign-ups).
 * @param {string} [payload.companyName] - Company name (company and HR sign-ups).
 * @returns {Object} Request body for `POST /auth/register`.
 */
function toRegisterPayload(payload) {
  const { role } = payload;
  const body = {
    email: payload.email,
    password: payload.password,
    role: ROLE_TO_BACKEND[role] || role,
    display_name: role === 'company' ? payload.companyName : payload.name,
  };

  if (COMPANY_SCOPED_ROLES.includes(role)) {
    body.company_legal_name = payload.companyName;
    body.company_domain = domainFromEmail(payload.email);
  }

  return body;
}

/**
 * Exchange credentials or registration data for a session, then load the profile.
 * @param {string} endpoint - Auth endpoint issuing an access token.
 * @param {Object} body - Request body.
 * @returns {Promise<AuthSession>} Session for the authenticated user.
 */
async function openSession(endpoint, body) {
  const res = await api.post(endpoint, body);
  const token = res.data.access_token;
  const user = await fetchProfile(token);
  return { user, token };
}

/**
 * Log in with email and password.
 * @param {{email: string, password: string}} credentials - Login credentials.
 * @returns {Promise<AuthSession>} Session for the authenticated user.
 * @throws {Error} When the backend rejects the credentials.
 */
export async function loginUser({ email, password }) {
  return openSession('/auth/login', { email, password });
}

/**
 * Register a new user and sign them in.
 * @param {Object} payload - Registration form values (see `toRegisterPayload`).
 * @returns {Promise<AuthSession>} Session for the newly created user.
 * @throws {Error} When the backend rejects the registration.
 */
export async function registerUser(payload) {
  return openSession('/auth/register', toRegisterPayload(payload));
}

/**
 * Request a password reset email.
 * The backend does not expose a reset endpoint yet; the response is kept
 * generic so it never leaks whether an account exists.
 * @param {string} _email - Address to send instructions to (unused until the endpoint exists).
 * @returns {Promise<{success: boolean, message: string}>} Generic acknowledgement.
 */
export async function requestPasswordReset(_email) {
  return { success: true, message: GENERIC_RESET_MESSAGE };
}

/**
 * Log out the current user (revokes the refresh token server-side).
 * Never rejects: the client always clears its session, even if the request fails.
 * @returns {Promise<{success: boolean}>} Acknowledgement.
 */
export async function logoutUser() {
  try {
    await api.post('/auth/logout');
  } catch {
    // The client always clears its session, even if the token already expired.
  }
  return { success: true };
}

/**
 * Get the current user's profile using the stored access token.
 * @returns {Promise<AuthUser|null>} Profile, or `null` when the session is no longer valid.
 */
export async function getCurrentUser() {
  try {
    return await fetchProfile();
  } catch {
    return null;
  }
}
