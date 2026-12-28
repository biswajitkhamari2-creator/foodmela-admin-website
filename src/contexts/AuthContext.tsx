import React, { createContext, useContext, useEffect, useState } from 'react';
import { api, token, SIGNED_OUT, type Admin } from '../api';

// The server checks the password and issues the token. Nothing secret lives here.

interface AuthState {
  isAdmin: boolean;
  loading: boolean;
  adminName: string;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthState>(null!);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [admin, setAdmin] = useState<Admin | null>(null);
  const [loading, setLoading] = useState(() => !!token.get());

  useEffect(() => {
    // The old sign-in left this behind; it is not used any more.
    localStorage.removeItem('fm_admin_session');
    const out = () => setAdmin(null);
    window.addEventListener(SIGNED_OUT, out);
    if (token.get()) {
      api<{ admin: Admin }>('GET', '/api/admin/me')
        .then((r) => setAdmin(r.admin))
        .catch(() => {})
        .finally(() => setLoading(false));
    }
    return () => window.removeEventListener(SIGNED_OUT, out);
  }, []);

  const login = async (email: string, password: string) => {
    const r = await api<{ token: string; admin: Admin }>('POST', '/api/admin/login', { email: email.trim(), password });
    token.set(r.token);
    setAdmin(r.admin);
  };

  const logout = () => {
    token.clear();
    setAdmin(null);
  };

  return (
    <AuthContext.Provider value={{ isAdmin: !!admin, loading, adminName: admin?.name ?? '', login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
