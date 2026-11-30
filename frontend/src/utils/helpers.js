/**
 * @module utils/helpers
 * @description Small, dependency-free helpers shared across services, contexts and views.
 */

const ISO_DATE_LENGTH = 10;

/**
 * Merge class names, filtering out falsy values.
 * @param {...(string|false|null|undefined)} classes - Candidate class names.
 * @returns {string} Space-separated class list.
 */
export function cn(...classes) {
  return classes.filter(Boolean).join(' ');
}

/**
 * Format a date for display using the Indian English locale (e.g. `24 Nov 2026`).
 * @param {string|number|Date} dateStr - Any value accepted by the `Date` constructor.
 * @returns {string} Localized date, or `Invalid Date` when the input cannot be parsed.
 */
export function formatDate(dateStr) {
  return new Date(dateStr).toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

/**
 * Truncate text to a maximum length, appending an ellipsis when shortened.
 * @param {string} str - Text to shorten.
 * @param {number} [max=50] - Maximum number of characters to keep.
 * @returns {string} The original text when short enough, otherwise the truncated text.
 */
export function truncate(str, max = 50) {
  if (!str || str.length <= max) return str;
  return `${str.slice(0, max)}…`;
}

/**
 * Format a date as an ISO calendar date (`YYYY-MM-DD`, UTC).
 * @param {Date} [date] - Date to format; defaults to the current moment.
 * @returns {string} ISO-8601 calendar date.
 */
export function toIsoDate(date = new Date()) {
  return date.toISOString().slice(0, ISO_DATE_LENGTH);
}

/**
 * Build a human-friendly display identifier such as `AUD-4821`.
 * Intended for client-side placeholders only; it is not collision-safe.
 * @param {string} prefix - Identifier prefix (e.g. `'AUD'`).
 * @param {number} min - Smallest numeric suffix.
 * @param {number} range - Width of the numeric range above `min`.
 * @returns {string} Identifier in the form `PREFIX-NNN`.
 */
export function createDisplayId(prefix, min, range) {
  return `${prefix}-${Math.floor(min + Math.random() * range)}`;
}

/**
 * Immutably merge a patch into every item that satisfies a predicate.
 * @template T
 * @param {T[]} items - Source list (never mutated).
 * @param {function(T): boolean} predicate - Selects the items to update.
 * @param {Partial<T>|function(T): Partial<T>} patch - Fields to merge, or a function deriving them from the item.
 * @returns {T[]} New list with matching items replaced by patched copies.
 */
export function updateWhere(items, predicate, patch) {
  return items.map((item) =>
    predicate(item)
      ? { ...item, ...(typeof patch === 'function' ? patch(item) : patch) }
      : item,
  );
}

/**
 * Count the items that satisfy a predicate.
 * @template T
 * @param {T[]} items - Items to inspect.
 * @param {function(T): boolean} predicate - Test applied to each item.
 * @returns {number} Number of matching items.
 */
export function countWhere(items, predicate) {
  return items.reduce((count, item) => (predicate(item) ? count + 1 : count), 0);
}
