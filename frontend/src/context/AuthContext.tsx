import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { AuthResponse } from '../types';

interface AuthContextType {
  user: AuthResponse | null; token: string | null; userId: number | null;
  login: (d: AuthResponse) => void; logout: () => void; isAuthenticated: boolean;
  updateUser: (d: AuthResponse) => void;
}

const AuthContext = createContext<AuthContextType>(null!);

/** Decode a JWT payload and return the expiry as a Unix ms timestamp, or null. */
function getTokenExpiryMs(token: string): number | null {
  try {
    const b64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(b64));
    return typeof payload.exp === 'number' ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

/**
 * Read and validate the stored auth entry synchronously.
 * Returns null when absent, expired, or malformed.
 * Called as a lazy useState initializer so it runs before the first render,
 * preventing the PrivateRoute flash-redirect that happens when the token is
 * read asynchronously in a useEffect.
 */
function readStoredAuth(): AuthResponse | null {
  try {
    const s = localStorage.getItem('auth');
    if (!s) return null;
    const p: AuthResponse = JSON.parse(s);
    if (!p?.token) { localStorage.removeItem('auth'); return null; }
    const expiry = getTokenExpiryMs(p.token);
    if (expiry && Date.now() >= expiry) { localStorage.removeItem('auth'); return null; }
    return p;
  } catch {
    localStorage.removeItem('auth');
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  // Lazy initializers run synchronously before the first render,
  // so isAuthenticated is already correct on render #1 (no flash redirect).
  const [user,  setUser]  = useState<AuthResponse | null>(() => readStoredAuth());
  const [token, setToken] = useState<string | null>(() => readStoredAuth()?.token ?? null);

  const logout = useCallback(() => {
    localStorage.removeItem('auth');
    setUser(null);
    setToken(null);
  }, []);

  // Schedule auto-logout exactly when the JWT expires
  useEffect(() => {
    if (!token) return;
    const expiry = getTokenExpiryMs(token);
    if (!expiry) return;

    const msLeft = expiry - Date.now();
    if (msLeft <= 0) { logout(); return; }

    const timer = setTimeout(() => {
      logout();
      window.location.replace('/login?reason=expired');
    }, msLeft);

    return () => clearTimeout(timer);
  }, [token, logout]);

  // Listen for 401 responses emitted by the axios interceptor
  useEffect(() => {
    const handler = () => {
      logout();
      window.location.replace('/login?reason=expired');
    };
    window.addEventListener('auth:session-expired', handler);
    return () => window.removeEventListener('auth:session-expired', handler);
  }, [logout]);

  const login = useCallback((d: AuthResponse) => {
    localStorage.setItem('auth', JSON.stringify(d));
    setUser(d);
    setToken(d.token);
  }, []);

  const updateUser = useCallback((d: AuthResponse) => {
    localStorage.setItem('auth', JSON.stringify(d));
    setUser(d);
    setToken(d.token);
  }, []);

  return (
    <AuthContext.Provider value={{
      user, token,
      userId: user?.userId ?? null,
      login, logout, updateUser,
      isAuthenticated: !!token,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
