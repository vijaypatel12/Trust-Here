import { createContext, useContext, useState, useCallback, useEffect } from 'react';
import {
  loginUser as loginApi,
  registerUser as registerApi,
  logoutUser as logoutApi,
  getCurrentUser,
} from '../services/auth';

const AuthContext = createContext(null);

const STORAGE_KEY_USER = 'offertrust_user';
const STORAGE_KEY_TOKEN = 'offertrust_token';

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
    localStorage.removeItem(STORAGE_KEY_USER);
    localStorage.removeItem(STORAGE_KEY_TOKEN);
    sessionStorage.removeItem(STORAGE_KEY_USER);
    sessionStorage.removeItem(STORAGE_KEY_TOKEN);
  }
  return { user: null, token: null };
}

export function AuthProvider({ children }) {
  const [auth, setAuth] = useState(readStoredAuth);
  const { user, token } = auth;
  const loading = false;

  // Refresh the profile from the backend when a session is restored, so role
  // and account status stay in sync (e.g. after an admin approves the account).
  useEffect(() => {
    let cancelled = false;
    if (!token) return undefined;
    (async () => {
      const fresh = await getCurrentUser();
      if (!cancelled && fresh) {
        setAuth((prev) => ({ ...prev, user: fresh }));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  /* Persist helper */
  const persist = (u, t, remember = true) => {
    setAuth({ user: u, token: t });
    const targetStorage = remember ? localStorage : sessionStorage;
    const otherStorage = remember ? sessionStorage : localStorage;
    otherStorage.removeItem(STORAGE_KEY_USER);
    otherStorage.removeItem(STORAGE_KEY_TOKEN);
    targetStorage.setItem(STORAGE_KEY_USER, JSON.stringify(u));
    targetStorage.setItem(STORAGE_KEY_TOKEN, t);
  };

  /* Login */
  const login = useCallback(async ({ email, password, remember = true }) => {
    const { user: u, token: t } = await loginApi({ email, password });
    persist(u, t, remember);
    return u;
  }, []);

  /* Register */
  const register = useCallback(async (payload) => {
    const { user: u, token: t } = await registerApi(payload);
    persist(u, t, true);
    return u;
  }, []);

  /* Logout */
  const logout = useCallback(async () => {
    await logoutApi();
    setAuth({ user: null, token: null });
    localStorage.removeItem(STORAGE_KEY_USER);
    localStorage.removeItem(STORAGE_KEY_TOKEN);
    sessionStorage.removeItem(STORAGE_KEY_USER);
    sessionStorage.removeItem(STORAGE_KEY_TOKEN);
  }, []);

  const value = {
    user,
    token,
    loading,
    isAuthenticated: !!user,
    login,
    register,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/**
 * Access auth state and actions from any component.
 */
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

export default AuthContext;
