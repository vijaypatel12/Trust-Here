import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  loginUser as loginApi,
  registerUser as registerApi,
  logoutUser as logoutApi,
  getCurrentUser,
} from '../services/auth';
import { AuthContext } from './AuthContext';

const STORAGE_KEY_USER = 'offertrust_user';
const STORAGE_KEY_TOKEN = 'offertrust_token';

const SIGNED_OUT = Object.freeze({ user: null, token: null });

/** Remove the persisted session from both browser storage areas. */
function clearStoredAuth() {
  [localStorage, sessionStorage].forEach((storage) => {
    storage.removeItem(STORAGE_KEY_USER);
    storage.removeItem(STORAGE_KEY_TOKEN);
  });
}

/**
 * Restore the persisted session, preferring localStorage ("remember me") over
 * sessionStorage. A corrupt entry is discarded rather than surfaced.
 * @returns {{user: (Object|null), token: (string|null)}} Stored session, or a signed-out state.
 */
function readStoredAuth() {
  try {
    const storedUser =
      localStorage.getItem(STORAGE_KEY_USER) ||
      sessionStorage.getItem(STORAGE_KEY_USER);
    const storedToken =
      localStorage.getItem(STORAGE_KEY_TOKEN) ||
      sessionStorage.getItem(STORAGE_KEY_TOKEN);
    if (storedUser && storedToken) {
      return { user: JSON.parse(storedUser), token: storedToken };
    }
  } catch {
    clearStoredAuth();
  }
  return SIGNED_OUT;
}

/**
 * Persist the session in exactly one storage area.
 * @param {Object} user - Signed-in user.
 * @param {string} token - Access token.
 * @param {boolean} remember - `true` keeps the session across browser restarts
 *   (localStorage); `false` limits it to the current tab session (sessionStorage).
 */
function writeStoredAuth(user, token, remember) {
  const targetStorage = remember ? localStorage : sessionStorage;
  const otherStorage = remember ? sessionStorage : localStorage;
  otherStorage.removeItem(STORAGE_KEY_USER);
  otherStorage.removeItem(STORAGE_KEY_TOKEN);
  targetStorage.setItem(STORAGE_KEY_USER, JSON.stringify(user));
  targetStorage.setItem(STORAGE_KEY_TOKEN, token);
}

/**
 * Provides authentication state and actions to the component tree.
 * @param {{children: import('react').ReactNode}} props - Component props.
 * @returns {import('react').JSX.Element} Context provider wrapping `children`.
 */
export function AuthProvider({ children }) {
  const [auth, setAuth] = useState(readStoredAuth);
  const { user, token } = auth;

  // Refresh the profile from the backend when a session is restored, so role
  // and account status stay in sync (e.g. after an admin approves the account).
  useEffect(() => {
    if (!token) return undefined;
    let cancelled = false;
    getCurrentUser().then((fresh) => {
      if (!cancelled && fresh) {
        setAuth((prev) => ({ ...prev, user: fresh }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [token]);

  /** Adopt a freshly issued session in state and browser storage. */
  const startSession = useCallback((session, remember) => {
    setAuth({ user: session.user, token: session.token });
    writeStoredAuth(session.user, session.token, remember);
    return session.user;
  }, []);

  const login = useCallback(
    async ({ email, password, remember = true }) =>
      startSession(await loginApi({ email, password }), remember),
    [startSession],
  );

  const register = useCallback(
    async (payload) => startSession(await registerApi(payload), true),
    [startSession],
  );

  const logout = useCallback(async () => {
    await logoutApi();
    setAuth(SIGNED_OUT);
    clearStoredAuth();
  }, []);

  const value = useMemo(
    () => ({
      user,
      token,
      // The session is restored synchronously from storage, so there is never
      // a pending state; the flag is kept for route guards that consume it.
      loading: false,
      isAuthenticated: !!user,
      login,
      register,
      logout,
    }),
    [user, token, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
