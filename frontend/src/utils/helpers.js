// Utility helpers

/**
 * Merge class names, filtering out falsy values.
 */
export function cn(...classes) {
  return classes.filter(Boolean).join(' ');
}

/**
 * Format a date string for display.
 */
export function formatDate(dateStr) {
  return new Date(dateStr).toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

/**
 * Truncate text to a max length.
 */
export function truncate(str, max = 50) {
  if (!str || str.length <= max) return str;
  return `${str.slice(0, max)}…`;
}
