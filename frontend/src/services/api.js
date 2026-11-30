/**
 * @module services/api
 * @description HTTP API client for communicating with the Flask backend under `/api/v1`.
 * Requests are proxied by Vite (`/api` -> `http://127.0.0.1:5000`).
 * Manages bearer token persistence, single-flight access token refresh on 401 responses,
 * and structured backend error envelope parsing.
 */

const DEFAULT_API_BASE_URL = '/api/v1';

/**
 * Normalize an API base URL so both bare origins and `/api/v1` URLs work.
 * @param {string|undefined} raw - Raw `VITE_API_BASE_URL` value.
 * @returns {string} Normalized API base path without a trailing slash.
 */
function normalizeBaseUrl(raw) {
  const trimmed = typeof raw === 'string' ? raw.trim().replace(/\/+$/, '') : '';
  if (!trimmed) return DEFAULT_API_BASE_URL;
  if (/^https?:\/\//i.test(trimmed) && !trimmed.endsWith(DEFAULT_API_BASE_URL)) {
    return `${trimmed}${DEFAULT_API_BASE_URL}`;
  }
  return trimmed;
}

const BASE = normalizeBaseUrl(import.meta.env.VITE_API_BASE_URL);

const TOKEN_KEY = 'offertrust_token';
const AUTH_SCHEME_BEARER = 'Bearer';
const CONTENT_TYPE_JSON = 'application/json';
const FETCH_CREDENTIALS = 'include';
const DEFAULT_ERROR_MESSAGE_PREFIX = 'Request failed';

const HEADER_NAMES = Object.freeze({
  AUTHORIZATION: 'Authorization',
  CONTENT_TYPE: 'Content-Type',
});

const HTTP_METHODS = Object.freeze({
  GET: 'GET',
  POST: 'POST',
  PUT: 'PUT',
  PATCH: 'PATCH',
  DELETE: 'DELETE',
});

const HTTP_STATUS = Object.freeze({
  NO_CONTENT: 204,
  UNAUTHORIZED: 401,
});

const AUTH_ENDPOINTS = Object.freeze({
  REFRESH: '/auth/refresh',
  LOGIN: '/auth/login',
  REGISTER: '/auth/register',
});

const NO_RETRY = Object.freeze([
  AUTH_ENDPOINTS.REFRESH,
  AUTH_ENDPOINTS.LOGIN,
  AUTH_ENDPOINTS.REGISTER,
]);

/**
 * Validate that an API endpoint path is a non-empty string.
 * @param {string} endpoint - Relative API endpoint path.
 * @throws {TypeError} If `endpoint` is not a non-empty string.
 */
function validateEndpoint(endpoint) {
  if (typeof endpoint !== 'string' || !endpoint.trim()) {
    throw new TypeError('Endpoint must be a non-empty string.');
  }
}

/**
 * Validate optional request configuration passed to API methods.
 * @param {Object} [options] - Optional request options.
 * @throws {TypeError} If `options`, `options.token`, or `options.headers` has an invalid type.
 */
function validateOptions(options) {
  if (options === undefined) return;
  if (options === null || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('Request options must be a plain object.');
  }
  if (
    options.token !== undefined &&
    options.token !== null &&
    typeof options.token !== 'string'
  ) {
    throw new TypeError('Auth token option must be a string or null.');
  }
  if (
    options.headers !== undefined &&
    (options.headers === null ||
      typeof options.headers !== 'object' ||
      Array.isArray(options.headers))
  ) {
    throw new TypeError('Request headers must be an object.');
  }
}

/**
 * Serialize a request body to JSON unless it is FormData (when permitted).
 * @param {*} body - Request payload.
 * @param {boolean} [allowFormData=false] - Whether FormData should pass through unserialized.
 * @returns {FormData|string|undefined} Serialized body ready for `fetch`.
 * @throws {TypeError} If `body` is a function or symbol.
 */
function serializeBody(body, allowFormData = false) {
  if (allowFormData && body instanceof FormData) {
    return body;
  }
  if (typeof body === 'function' || typeof body === 'symbol') {
    throw new TypeError('Request body must be FormData or a JSON-serializable value.');
  }
  return JSON.stringify(body);
}

/**
 * Retrieve the persisted access token from localStorage or sessionStorage.
 * @returns {string|null} Stored access token, or `null` if absent.
 */
function getStoredToken() {
  return (
    localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY)
  );
}

/**
 * Persist a refreshed access token in the active browser storage mechanism.
 * @param {string} token - Non-empty JWT access token.
 * @throws {TypeError} If `token` is not a non-empty string.
 */
function storeToken(token) {
  if (typeof token !== 'string' || !token.trim()) {
    throw new TypeError('Token must be a non-empty string.');
  }
  const target = localStorage.getItem(TOKEN_KEY)
    ? localStorage
    : sessionStorage.getItem(TOKEN_KEY)
      ? sessionStorage
      : localStorage;
  target.setItem(TOKEN_KEY, token);
}

/**
 * Safely parse a JSON string, returning `null` on invalid input.
 * @param {string} text - Raw response body text.
 * @returns {*} Parsed JSON value or `null`.
 */
function safeJson(text) {
  if (typeof text !== 'string') return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * Build an Error from the backend error envelope:
 *   { "error": { "code": "...", "message": "...", "details": {...} } }
 * @param {Response} response - Fetch Response object.
 * @param {*} body - Parsed response payload, if any.
 * @returns {Error & {status: number, code: string|null, details: *}} Enriched Error instance.
 * @throws {TypeError} If `response` is not a valid Response-like object.
 */
function buildError(response, body) {
  if (!response || typeof response.status !== 'number') {
    throw new TypeError('A valid fetch Response object is required.');
  }
  const envelope = body && typeof body === 'object' ? body.error : null;
  const message =
    (envelope && envelope.message) ||
    (body && body.message) ||
    `${DEFAULT_ERROR_MESSAGE_PREFIX}: ${response.status}`;

  const error = new Error(message);
  error.status = response.status;
  error.code = envelope?.code || null;
  error.details = envelope?.details || null;
  return error;
}

// De-duplicate concurrent refresh attempts: the backend rotates the refresh
// token and burns the family on reuse, so only one refresh may be in flight.
let refreshPromise = null;

/**
 * Refresh the access token using the HttpOnly refresh cookie, deduplicating concurrent calls.
 * @returns {Promise<string|null>} New access token, or `null` if refresh failed.
 */
function refreshAccessToken() {
  if (!refreshPromise) {
    refreshPromise = fetch(`${BASE}${AUTH_ENDPOINTS.REFRESH}`, {
      method: HTTP_METHODS.POST,
      credentials: FETCH_CREDENTIALS,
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

/**
 * Execute an HTTP request against the backend API with auth headers and 401 token refresh retry.
 * @param {string} endpoint - Relative API endpoint path (e.g. `'/offers'`).
 * @param {Object} [options={}] - Fetch options plus optional `token` override.
 * @returns {Promise<*>} Parsed JSON response body, or `null` for 204 No Content.
 * @throws {TypeError} If `endpoint` or `options` fails validation.
 * @throws {Error} If the response status is not ok (`!response.ok`).
 */
async function request(endpoint, options = {}) {
  validateEndpoint(endpoint);
  validateOptions(options);

  const { token, ...init } = options;
  const url = `${BASE}${endpoint}`;
  const authToken = token ?? getStoredToken();
  const isFormData = init.body instanceof FormData;

  const baseHeaders = {
    // Never force a JSON content-type on multipart uploads; the browser must
    // set the multipart boundary itself.
    ...(isFormData ? {} : { [HEADER_NAMES.CONTENT_TYPE]: CONTENT_TYPE_JSON }),
    ...(authToken
      ? { [HEADER_NAMES.AUTHORIZATION]: `${AUTH_SCHEME_BEARER} ${authToken}` }
      : {}),
    ...init.headers,
  };

  const send = (headers) =>
    fetch(url, { credentials: FETCH_CREDENTIALS, ...init, headers });

  let response = await send(baseHeaders);

  // Access token expired: refresh once via the HttpOnly cookie, then retry.
  if (
    response.status === HTTP_STATUS.UNAUTHORIZED &&
    !NO_RETRY.some((prefix) => endpoint.startsWith(prefix))
  ) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      response = await send({
        ...baseHeaders,
        [HEADER_NAMES.AUTHORIZATION]: `${AUTH_SCHEME_BEARER} ${refreshed}`,
      });
    }
  }

  if (response.status === HTTP_STATUS.NO_CONTENT) return null;

  const text = await response.text();
  const body = text ? safeJson(text) : null;

  if (!response.ok) throw buildError(response, body);

  return body;
}

/**
 * Send a request with a specific HTTP method and optional serialized payload.
 * @param {string} method - HTTP method from `HTTP_METHODS`.
 * @param {string} endpoint - Relative API endpoint path.
 * @param {Object} [options] - Optional fetch configuration and token override.
 * @param {Object} [payloadOptions] - Optional body serialization settings.
 * @param {*} [payloadOptions.body] - Request body.
 * @param {boolean} [payloadOptions.hasBody=false] - Whether to include a body field.
 * @param {boolean} [payloadOptions.allowFormData=false] - Whether FormData passes through unserialized.
 * @returns {Promise<*>} Parsed JSON response body, or `null` for 204 No Content.
 */
function dispatchMethod(method, endpoint, options, payloadOptions = {}) {
  validateOptions(options);
  const { body, hasBody = false, allowFormData = false } = payloadOptions;
  return request(endpoint, {
    method,
    ...(hasBody ? { body: serializeBody(body, allowFormData) } : {}),
    ...options,
  });
}

/**
 * Frozen HTTP API client exposing convenience methods for standard REST verbs.
 * @type {Readonly<{
 *   get: function(string, Object=): Promise<*>,
 *   post: function(string, *=, Object=): Promise<*>,
 *   put: function(string, *=, Object=): Promise<*>,
 *   patch: function(string, *=, Object=): Promise<*>,
 *   delete: function(string, Object=): Promise<*>
 * }>}
 */
export const api = Object.freeze({
  /**
   * Perform an HTTP GET request.
   * @param {string} endpoint - Relative API endpoint path.
   * @param {Object} [options] - Optional fetch configuration and `token` override.
   * @returns {Promise<*>} Parsed JSON response body, or `null` for 204 No Content.
   */
  get: (endpoint, options) => dispatchMethod(HTTP_METHODS.GET, endpoint, options),

  /**
   * Perform an HTTP POST request with a JSON or FormData payload.
   * @param {string} endpoint - Relative API endpoint path.
   * @param {*} [body] - JSON-serializable payload or FormData instance.
   * @param {Object} [options] - Optional fetch configuration and `token` override.
   * @returns {Promise<*>} Parsed JSON response body, or `null` for 204 No Content.
   */
  post: (endpoint, body, options) =>
    dispatchMethod(HTTP_METHODS.POST, endpoint, options, {
      body,
      hasBody: true,
      allowFormData: true,
    }),

  /**
   * Perform an HTTP PUT request with a JSON payload.
   * @param {string} endpoint - Relative API endpoint path.
   * @param {*} [body] - JSON-serializable payload.
   * @param {Object} [options] - Optional fetch configuration and `token` override.
   * @returns {Promise<*>} Parsed JSON response body, or `null` for 204 No Content.
   */
  put: (endpoint, body, options) =>
    dispatchMethod(HTTP_METHODS.PUT, endpoint, options, {
      body,
      hasBody: true,
    }),

  /**
   * Perform an HTTP PATCH request with a JSON payload.
   * @param {string} endpoint - Relative API endpoint path.
   * @param {*} [body] - JSON-serializable payload.
   * @param {Object} [options] - Optional fetch configuration and `token` override.
   * @returns {Promise<*>} Parsed JSON response body, or `null` for 204 No Content.
   */
  patch: (endpoint, body, options) =>
    dispatchMethod(HTTP_METHODS.PATCH, endpoint, options, {
      body,
      hasBody: true,
    }),

  /**
   * Perform an HTTP DELETE request.
   * @param {string} endpoint - Relative API endpoint path.
   * @param {Object} [options] - Optional fetch configuration and `token` override.
   * @returns {Promise<*>} Parsed JSON response body, or `null` for 204 No Content.
   */
  delete: (endpoint, options) =>
    dispatchMethod(HTTP_METHODS.DELETE, endpoint, options),
});

export default api;
