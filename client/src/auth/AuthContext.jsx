import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authApi, setAuthToken } from '../services/api';

const AuthContext = createContext(null);
const tokenKey = 'factoryledger.token';

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(tokenKey));
  const [user, setUser] = useState(null);
  const [isCheckingSession, setIsCheckingSession] = useState(Boolean(token));

  const clearSession = useCallback(() => {
    localStorage.removeItem(tokenKey);
    setAuthToken(null);
    setToken(null);
    setUser(null);
  }, []);

  const login = useCallback(async (credentials) => {
    const response = await authApi.login(credentials);
    localStorage.setItem(tokenKey, response.token);
    setAuthToken(response.token);
    setToken(response.token);
    setUser(response.user);
  }, []);

  const logout = useCallback(() => {
    clearSession();
  }, [clearSession]);

  useEffect(() => {
    if (!token) {
      setIsCheckingSession(false);
      return;
    }

    let isMounted = true;
    setAuthToken(token);
    setIsCheckingSession(true);

    authApi
      .me()
      .then((response) => {
        if (isMounted) {
          setUser(response.user);
        }
      })
      .catch(() => {
        if (isMounted) {
          clearSession();
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsCheckingSession(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [clearSession, token]);

  const value = useMemo(
    () => ({
      isAuthenticated: Boolean(token && user),
      isCheckingSession,
      login,
      logout,
      user,
    }),
    [isCheckingSession, login, logout, token, user]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useOptionalAuth() {
  return useContext(AuthContext);
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider');
  }

  return context;
}
