// Auth service - wired to the Flask backend (/api/v1/auth and /api/v1/me).

import api from './api';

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

const GENERIC_RESET_MESSAGE =
  'If an account exists for that email, password reset instructions have been sent.';

function normalizeRole(role) {
  return ROLE_FROM_BACKEND[role] || role;
}

function domainFromEmail(email) {
  const parts = String(email || '').split('@');
  return parts.length === 2 ? parts[1].trim().toLowerCase() : '';
}

/**
 * Shape a backend user into the object the React app expects.
 * The backend returns { id, email, role, status, company_id, display_name }.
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

/** Fetch the authenticated profile (needs an explicit token right after login). */
async function fetchProfile(token) {
  const res = await api.get('/me', { token });
  return normalizeUser(res?.data);
}

/** Map the registration form to the backend registration contract. */
function toRegisterPayload(payload) {
  const role = payload.role;
  const body = {
    email: payload.email,
    password: payload.password,
    role: ROLE_TO_BACKEND[role] || role,
  };

  if (role === 'company') {
    body.display_name = payload.companyName;
    body.company_legal_name = payload.companyName;
    body.company_domain = domainFromEmail(payload.email);
  } else if (role === 'hr') {
    body.display_name = payload.name;
    body.company_legal_name = payload.companyName;
    body.company_domain = domainFromEmail(payload.email);
  } else {
    body.display_name = payload.name;
  }

  return body;
}

/**
 * Log in with email + password.
 * Returns { user, token } on success.
 */
export async function loginUser({ email, password }) {
  const res = await api.post('/auth/login', { email, password });
  const token = res.data.access_token;
  const user = await fetchProfile(token);
  return { user, token };
}

/**
 * Register a new user.
 * Returns { user, token } on success.
 */
export async function registerUser(payload) {
  const res = await api.post('/auth/register', toRegisterPayload(payload));
  const token = res.data.access_token;
  const user = await fetchProfile(token);
  return { user, token };
}

/**
 * Request password reset email.
 * The backend does not expose a reset endpoint yet; keep the response generic
 * so it never leaks whether an account exists.
 */
export async function requestPasswordReset(email) {
  return { success: true, message: GENERIC_RESET_MESSAGE };
}

/**
 * Log out the current user (revokes the refresh token server-side).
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
 * Get current user profile from the stored access token.
 */
export async function getCurrentUser() {
  try {
    const res = await api.get('/me');
    return normalizeUser(res?.data);
  } catch {
    return null;
  }
}
