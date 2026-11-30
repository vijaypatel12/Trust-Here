import { createContext, useContext } from 'react';

/**
 * candidate portal context. Provided by `CandidateProvider` (see `./CandidateProvider`).
 * @type {import('react').Context<Object|null>}
 */
export const CandidateContext = createContext(null);

/**
 * Access candidate portal state and actions.
 * @returns {Object} The value supplied by `CandidateProvider`.
 * @throws {Error} When called outside a `<CandidateProvider>`.
 */
export function useCandidate() {
  const ctx = useContext(CandidateContext);
  if (!ctx) throw new Error('useCandidate must be used inside <CandidateProvider>');
  return ctx;
}

/**
 * Access candidate portal state when it may be absent (e.g. shared layout chrome
 * rendered under any portal).
 * @returns {Object|null} The provider value, or `null` outside a `<CandidateProvider>`.
 */
export function useOptionalCandidate() {
  return useContext(CandidateContext);
}
