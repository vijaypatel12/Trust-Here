const BYTES_PER_KB = 1024;
const BYTES_PER_MB = BYTES_PER_KB * 1024;

/**
 * Converts a size in megabytes to bytes.
 *
 * @param {number} megabytes - Size in MB.
 * @returns {number} Size in bytes.
 */
export function megabytesToBytes(megabytes) {
  return megabytes * BYTES_PER_MB;
}

/**
 * Formats a byte count as a short human-readable size.
 *
 * @param {number} bytes - Size in bytes.
 * @returns {string} Size such as `"512 B"`, `"1.5 KB"` or `"2.25 MB"`.
 */
export default function formatBytes(bytes) {
  if (bytes < BYTES_PER_KB) return `${bytes} B`;
  if (bytes < BYTES_PER_MB) return `${(bytes / BYTES_PER_KB).toFixed(1)} KB`;
  return `${(bytes / BYTES_PER_MB).toFixed(2)} MB`;
}
