/**
 * @fileoverview Client-side form validation helpers shared by auth, company
 * and offer forms. These checks are for user feedback only; the backend
 * remains the source of truth.
 */

/** Minimal `local@domain.tld` shape check. */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Requires an explicit http(s) scheme and a dotted host. */
const WEB_URL_PATTERN = /^https?:\/\/.+\..+/;

/**
 * Checks whether a value looks like an email address.
 *
 * @param {string} value - Text to check.
 * @returns {boolean} True when the value has an email-like shape.
 */
export function isValidEmail(value) {
  return EMAIL_PATTERN.test(value);
}

/**
 * Checks whether a value looks like an http(s) URL.
 *
 * @param {string} value - Text to check.
 * @returns {boolean} True when the value starts with http(s):// and has a dotted host.
 */
export function isValidWebUrl(value) {
  return WEB_URL_PATTERN.test(value);
}

/**
 * Whether a validation result contains any error message.
 *
 * @param {Record<string, string>} errors - Error messages keyed by field.
 * @returns {boolean} True when at least one field has an error.
 */
export function hasErrors(errors) {
  return Object.keys(errors).length > 0;
}
