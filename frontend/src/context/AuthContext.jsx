import { createContext, useContext } from 'react';

/**
 * @typedef {Object} AuthContextValue
 * @property {import('../services/auth').AuthUser|null} user - Signed-in user, if any.
 * @property {string|null} token - Current access token.
 * @property {boolean} loading - Whether the session is still being resolved.
 * @property {boolean} isAuthenticated - Whether a user is signed in.
 * @property {function({email: string, password: string, remember?: boolean}): Promise<Object>} login - Sign in.
 * @property {function(Object): Promise<Object>} register - Create an account and sign in.
 * @property {function(): Promise<void>} logout - Sign out and clear the stored session.
 */

/**
 * Authentication context. Provided by `AuthProvider` (see `./AuthProvider`).
 * @type {import('react').Context<AuthContextValue|null>}
 */
export const AuthContext = createContext(null);

/**
 * Access auth state and actions from any component.
 * @returns {AuthContextValue} Auth state and actions.
 * @throws {Error} When called outside an `<AuthProvider>`.
 */
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
