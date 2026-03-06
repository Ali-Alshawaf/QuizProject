import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { AuthResponse } from '../types';

interface AuthContextType {
  user: AuthResponse | null; token: string | null; userId: number | null;
  login: (d: AuthResponse) => void; logout: () => void; isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType>(null!);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser]   = useState<AuthResponse | null>(null);
  const [token, setToken] = useState<string | null>(null);

  useEffect(() => {
    const s = localStorage.getItem('auth');
    if (s) { const p: AuthResponse = JSON.parse(s); setUser(p); setToken(p.token); }
  }, []);

  const login = (d: AuthResponse) => {
    localStorage.setItem('auth', JSON.stringify(d));
    setUser(d); setToken(d.token);
  };
  const logout = () => {
    localStorage.removeItem('auth');
    setUser(null); setToken(null);
  };

  return (
    <AuthContext.Provider value={{ user, token, userId: user?.userId ?? null, login, logout, isAuthenticated: !!token }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
