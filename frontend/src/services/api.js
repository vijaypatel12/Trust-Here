// API service layer - talks to the Flask backend under /api/v1.
// Requests are proxied by Vite ('/api' -> http://127.0.0.1:5000).

const BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';
const TOKEN_KEY = 'offertrust_token';

function getStoredToken() {
  return (
    localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY)
  );
}

function storeToken(token) {
  const target = localStorage.getItem(TOKEN_KEY)
    ? localStorage
    : sessionStorage.getItem(TOKEN_KEY)
      ? sessionStorage
      : localStorage;
  target.setItem(TOKEN_KEY, token);
}

function safeJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * Build an Error from the backend error envelope:
 *   { "error": { "code": "...", "message": "...", "details": {...} } }
 */
function buildError(response, body) {
  const envelope = body && typeof body === 'object' ? body.error : null;
  const message =
    (envelope && envelope.message) ||
    (body && body.message) ||
    `Request failed: ${response.status}`;

  const error = new Error(message);
  error.status = response.status;
  error.code = envelope?.code || null;
  error.details = envelope?.details || null;
  return error;
}

// De-duplicate concurrent refresh attempts: the backend rotates the refresh
// token and burns the family on reuse, so only one refresh may be in flight.
let refreshPromise = null;

function refreshAccessToken() {
  if (!refreshPromise) {
    refreshPromise = fetch(`${BASE}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    })
      .then(async (res) => {
        if (!res.ok) return null;
        const body = await res.json().catch(() => null);
        const token = body?.data?.access_token || null;
        if (token) storeToken(token);
        return token;
      })
      .catch(() => null)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

const NO_RETRY = ['/auth/refresh', '/auth/login', '/auth/register'];

async function request(endpoint, options = {}) {
  const { token, ...init } = options;
  const url = `${BASE}${endpoint}`;
  const authToken = token ?? getStoredToken();
  const isFormData = init.body instanceof FormData;

  const baseHeaders = {
    // Never force a JSON content-type on multipart uploads; the browser must
    // set the multipart boundary itself.
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    ...init.headers,
  };

  const send = (headers) =>
    fetch(url, { credentials: 'include', ...init, headers });

  let response = await send(baseHeaders);

  // Access token expired: refresh once via the HttpOnly cookie, then retry.
  if (
    response.status === 401 &&
    !NO_RETRY.some((prefix) => endpoint.startsWith(prefix))
  ) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      response = await send({ ...baseHeaders, Authorization: `Bearer ${refreshed}` });
    }
  }

  if (response.status === 204) return null;

  const text = await response.text();
  const body = text ? safeJson(text) : null;

  if (!response.ok) throw buildError(response, body);

  return body;
}

export const api = {
  get: (endpoint, options) => request(endpoint, { method: 'GET', ...options }),
  post: (endpoint, body, options) =>
    request(endpoint, {
      method: 'POST',
      body: body instanceof FormData ? body : JSON.stringify(body),
      ...options,
    }),
  put: (endpoint, body, options) =>
    request(endpoint, { method: 'PUT', body: JSON.stringify(body), ...options }),
  patch: (endpoint, body, options) =>
    request(endpoint, { method: 'PATCH', body: JSON.stringify(body), ...options }),
  delete: (endpoint, options) => request(endpoint, { method: 'DELETE', ...options }),
};

export default api;
