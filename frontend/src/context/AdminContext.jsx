import { createContext, useContext } from 'react';

/**
 * admin portal context. Provided by `AdminProvider` (see `./AdminProvider`).
 * @type {import('react').Context<Object|null>}
 */
export const AdminContext = createContext(null);

/**
 * Access admin portal state and actions.
 * @returns {Object} The value supplied by `AdminProvider`.
 * @throws {Error} When called outside a `<AdminProvider>`.
 */
export function useAdmin() {
  const ctx = useContext(AdminContext);
  if (!ctx) throw new Error('useAdmin must be used inside <AdminProvider>');
  return ctx;
}

/**
 * Access admin portal state when it may be absent (e.g. shared layout chrome
 * rendered under any portal).
 * @returns {Object|null} The provider value, or `null` outside a `<AdminProvider>`.
 */
export function useOptionalAdmin() {
  return useContext(AdminContext);
}
