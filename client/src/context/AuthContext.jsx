import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api } from '../lib/api';

const AuthContext = createContext(null);
const DEVICE_KEY = 'ai_quiz_device_id';

export function getOrCreateDeviceHash() {
  try {
    let existing = localStorage.getItem(DEVICE_KEY);
    if (existing && existing.length >= 16) return existing;
    const arr = new Uint8Array(16);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(arr);
    } else {
      for (let i = 0; i < arr.length; i += 1) {
        arr[i] = Math.floor(Math.random() * 256);
      }
    }
    existing = Array.from(arr)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    localStorage.setItem(DEVICE_KEY, existing);
    return existing;
  } catch {
    return '';
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authModal, setAuthModal] = useState({
    open: false,
    mode: 'login',
    redirectTo: '/dashboard',
    eventContext: null
  });
  const [verificationModal, setVerificationModal] = useState({
    open: false,
    email: '',
    emailMasked: '',
    eventPreview: null,
    redirectTo: '/dashboard',
    initialCooldownSec: 60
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

  const openAuthModal = useCallback(
    (mode = 'login', redirectTo = '/dashboard', eventContext = null) => {
      let resolvedEvent = eventContext;
      if (!resolvedEvent && mode === 'register') {
        try {
          const raw = sessionStorage.getItem('ai_quiz_pending_event');
          if (raw) resolvedEvent = JSON.parse(raw);
        } catch {
          resolvedEvent = null;
        }
      }
      setAuthModal({
        open: true,
        mode: mode === 'register' ? 'register' : 'login',
        redirectTo: redirectTo || '/dashboard',
        eventContext: resolvedEvent || null
      });
    },
    []
  );

  const closeAuthModal = useCallback(() => {
    setAuthModal((prev) => ({ ...prev, open: false }));
  }, []);

  const setAuthModalMode = useCallback((mode) => {
    setAuthModal((prev) => ({
      ...prev,
      mode: mode === 'register' ? 'register' : 'login'
    }));
  }, []);

  const openVerificationModal = useCallback(
    ({
      email = '',
      emailMasked = '',
      eventPreview = null,
      redirectTo = '/dashboard',
      initialCooldownSec = 60
    } = {}) => {
      setVerificationModal({
        open: true,
        email,
        emailMasked: emailMasked || email,
        eventPreview: eventPreview || null,
        redirectTo: redirectTo || '/dashboard',
        initialCooldownSec: Number(initialCooldownSec) >= 0 ? Number(initialCooldownSec) : 60
      });
    },
    []
  );

  const closeVerificationModal = useCallback(() => {
    setVerificationModal((prev) => ({ ...prev, open: false }));
  }, []);

  const login = async (email, password) => {
    const data = await api.post('/api/auth/login', { email, password });
    setUser(data.user);
    setLoading(false);
    return data.user;
  };

  const register = async (fullName, email, password, extras = {}) => {
    const data = await api.post('/api/auth/register', {
      fullName,
      email,
      password,
      eventSlug: extras.eventSlug || '',
      deviceHash: extras.deviceHash || getOrCreateDeviceHash()
    });
    if (!data.requiresVerification && data.user) {
      setUser(data.user);
      setLoading(false);
      try {
        sessionStorage.removeItem('ai_quiz_pending_event');
      } catch {}
      window.dispatchEvent(new Event('wallet:updated'));
    }
    return data;
  };

  const verifyEmailOtp = async ({ email, otp }) => {
    const data = await api.post('/api/auth/verify-email', { email, otp });
    if (data.user) {
      setUser(data.user);
      setLoading(false);
      try {
        sessionStorage.removeItem('ai_quiz_pending_event');
      } catch {}
      window.dispatchEvent(new Event('wallet:updated'));
    }
    return data;
  };

  const verifyEmailToken = async (token) => {
    const data = await api.post('/api/auth/verify-email', { token });
    if (data.user) {
      setUser(data.user);
      setLoading(false);
      try {
        sessionStorage.removeItem('ai_quiz_pending_event');
      } catch {}
      window.dispatchEvent(new Event('wallet:updated'));
    }
    return data;
  };

  const resendVerificationEmail = async (email) => {
    return api.post('/api/auth/resend-verification', { email });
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
        verifyEmailOtp,
        verifyEmailToken,
        resendVerificationEmail,
        logout,
        refresh,
        authModal,
        openAuthModal,
        closeAuthModal,
        setAuthModalMode,
        verificationModal,
        openVerificationModal,
        closeVerificationModal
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
