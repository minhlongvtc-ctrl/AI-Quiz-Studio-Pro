import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api } from '../lib/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authModal, setAuthModal] = useState({
    open: false,
    mode: 'login',
    redirectTo: '/dashboard'
  });

  const refresh = useCallback(async () => {
    try {
      const data = await api.get('/api/auth/me');
      setUser(data.user || null);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const openAuthModal = useCallback((mode = 'login', redirectTo = '/dashboard') => {
    setAuthModal({
      open: true,
      mode: mode === 'register' ? 'register' : 'login',
      redirectTo: redirectTo || '/dashboard'
    });
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModal((prev) => ({ ...prev, open: false }));
  }, []);

  const setAuthModalMode = useCallback((mode) => {
    setAuthModal((prev) => ({
      ...prev,
      mode: mode === 'register' ? 'register' : 'login'
    }));
  }, []);

  const login = async (email, password) => {
    const data = await api.post('/api/auth/login', { email, password });
    setUser(data.user);
    setLoading(false);
    return data.user;
  };

  const register = async (fullName, email, password) => {
    const data = await api.post('/api/auth/register', { fullName, email, password });
    setUser(data.user);
    setLoading(false);
    return data.user;
  };

  const logout = async () => {
    await api.post('/api/auth/logout');
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        register,
        logout,
        refresh,
        authModal,
        openAuthModal,
        closeAuthModal,
        setAuthModalMode
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
