import { createContext, useContext } from 'react';

/**
 * company portal context. Provided by `CompanyProvider` (see `./CompanyProvider`).
 * @type {import('react').Context<Object|null>}
 */
export const CompanyContext = createContext(null);

/**
 * Access company portal state and actions.
 * @returns {Object} The value supplied by `CompanyProvider`.
 * @throws {Error} When called outside a `<CompanyProvider>`.
 */
export function useCompany() {
  const ctx = useContext(CompanyContext);
  if (!ctx) throw new Error('useCompany must be used inside <CompanyProvider>');
  return ctx;
}

/**
 * Access company portal state when it may be absent (e.g. shared layout chrome
 * rendered under any portal).
 * @returns {Object|null} The provider value, or `null` outside a `<CompanyProvider>`.
 */
export function useOptionalCompany() {
  return useContext(CompanyContext);
}
