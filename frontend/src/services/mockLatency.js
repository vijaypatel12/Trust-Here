/**
 * @module services/mockLatency
 * @description Shared latency simulation for service functions whose Flask
 * endpoints are not yet available, so loading states behave as they will in production.
 */

const DEFAULT_LATENCY_MS = 300;

/**
 * Resolve after a short pause to mimic a network round trip.
 * @param {number} [ms=300] - Delay in milliseconds.
 * @returns {Promise<void>} Promise that settles once the delay has elapsed.
 */
export function simulateLatency(ms = DEFAULT_LATENCY_MS) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
