import { createContext, useContext } from 'react';

/**
 * HR portal context. Provided by `HRProvider` (see `./HRProvider`).
 * @type {import('react').Context<Object|null>}
 */
export const HRContext = createContext(null);

/**
 * Access HR portal state and actions.
 * @returns {Object} The value supplied by `HRProvider`.
 * @throws {Error} When called outside a `<HRProvider>`.
 */
export function useHR() {
  const ctx = useContext(HRContext);
  if (!ctx) throw new Error('useHR must be used inside <HRProvider>');
  return ctx;
}

/**
 * Access HR portal state when it may be absent (e.g. shared layout chrome
 * rendered under any portal).
 * @returns {Object|null} The provider value, or `null` outside a `<HRProvider>`.
 */
export function useOptionalHR() {
  return useContext(HRContext);
}
