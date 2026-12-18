import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogIn, Sparkles, UserPlus } from 'lucide-react';
import Modal from './ui/Modal';
import { useAuth } from '../context/AuthContext';

function resolvePostAuthTarget(redirectTo) {
  if (!redirectTo || typeof redirectTo !== 'string') return '/dashboard';
  const trimmed = redirectTo.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed === '/' ||
    trimmed === '/home' ||
    trimmed.startsWith('/login') ||
    trimmed.startsWith('/?')
  ) {
    return '/dashboard';
  }
  return trimmed;
}

export default function AuthModal() {
  const { user, authModal, closeAuthModal, setAuthModalMode, login, register } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [pendingRedirect, setPendingRedirect] = useState(null);

  const mode = authModal.mode;

  useEffect(() => {
    if (authModal.open) {
      setError('');
    }
  }, [authModal.open, authModal.mode]);

  useEffect(() => {
    if (user && pendingRedirect) {
      const target = pendingRedirect;
      setPendingRedirect(null);
      closeAuthModal();
      navigate(target, { replace: true });
    }
  }, [user, pendingRedirect, closeAuthModal, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register(fullName, email, password);
      }
      const target = resolvePostAuthTarget(authModal.redirectTo);
      setPassword('');
      setPendingRedirect(target);
    } catch (err) {
      setError(err.message || 'Có lỗi xảy ra. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={authModal.open}
      onClose={closeAuthModal}
      size="sm"
      title={mode === 'login' ? 'Đăng nhập vào AI Quiz Studio Pro' : 'Tạo tài khoản miễn phí'}
      description={
        mode === 'login'
          ? 'Đăng nhập để quản lý thư viện bộ đề, tạo đề AI và mở phòng thi QR.'
          : 'Tài khoản mới được tặng sẵn bộ đề mẫu để trải nghiệm ngay.'
      }
    >
      <div className="space-y-5">
        {/* Segmented Mode Switch */}
        <div
          className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1"
          role="tablist"
          aria-label="Chọn đăng nhập hoặc đăng ký"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            onClick={() => {
              setAuthModalMode('login');
              setError('');
            }}
            className={`ui-motion inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold ${
              mode === 'login'
                ? 'bg-white text-[#0F2440] shadow-sm'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <LogIn className="h-4 w-4" />
            Đăng nhập
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            onClick={() => {
              setAuthModalMode('register');
              setError('');
            }}
            className={`ui-motion inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold ${
              mode === 'register'
                ? 'bg-white text-[#0F2440] shadow-sm'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <UserPlus className="h-4 w-4" />
            Tạo tài khoản
          </button>
        </div>

        {/* Form Fields (Qiaomu UI Learn Form Field Pattern: explicit <label htmlFor>, required *, aria-describedby/invalid) */}
        <form onSubmit={handleSubmit} className="space-y-4" noValidate={false}>
          {mode === 'register' && (
            <div className="space-y-1">
              <label htmlFor="auth-fullname" className="block text-[13.5px] font-medium text-slate-700">
                Họ và tên <span className="text-rose-500">*</span>
              </label>
              <input
                id="auth-fullname"
                type="text"
                required
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="VD: Nguyễn Minh Tuấn"
                aria-invalid={Boolean(error) || undefined}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#008080] focus:outline-none focus:ring-2 focus:ring-[#008080]/25"
              />
            </div>
          )}

          <div className="space-y-1">
            <label htmlFor="auth-email" className="block text-[13.5px] font-medium text-slate-700">
              Email <span className="text-rose-500">*</span>
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ban@example.com"
              aria-invalid={Boolean(error) || undefined}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#008080] focus:outline-none focus:ring-2 focus:ring-[#008080]/25"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="auth-password" className="block text-[13.5px] font-medium text-slate-700">
              Mật khẩu <span className="text-rose-500">*</span>
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={6}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Ít nhất 6 ký tự"
              aria-describedby="auth-password-hint"
              aria-invalid={Boolean(error) || undefined}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#008080] focus:outline-none focus:ring-2 focus:ring-[#008080]/25"
            />
            <p id="auth-password-hint" className="text-[11px] text-slate-500">
              Mật khẩu cần tối thiểu 6 ký tự.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="ui-motion inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#0D9488] px-4 text-sm font-semibold text-white shadow-sm hover:bg-[#0F766E] disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4" />
            {submitting
              ? 'Đang xử lý...'
              : mode === 'login'
                ? 'Đăng nhập vào Studio'
                : 'Đăng ký & Vào Studio'}
          </button>
        </form>
      </div>
    </Modal>
  );
}
