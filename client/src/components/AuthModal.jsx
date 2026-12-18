import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Gift, LogIn, MailCheck, ShieldCheck, UserPlus } from 'lucide-react';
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
  const {
    user,
    authModal,
    closeAuthModal,
    setAuthModalMode,
    login,
    register,
    openVerificationModal,
    resendVerificationEmail
  } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [unverifiedInfo, setUnverifiedInfo] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [resendingFromAuth, setResendingFromAuth] = useState(false);
  const [pendingRedirect, setPendingRedirect] = useState(null);
  const [liveActiveEvent, setLiveActiveEvent] = useState(null);
  const [requireEmailVerification, setRequireEmailVerification] = useState(false);

  const mode = authModal.mode;

  useEffect(() => {
    if (authModal.open) {
      setError('');
      setUnverifiedInfo(null);
      setConfirmPassword('');
    }
  }, [authModal.open, authModal.mode]);

  // Đồng bộ sự kiện đang hoạt động để hiển thị badge ưu đãi khi người dùng mở trực tiếp Form Đăng ký
  useEffect(() => {
    if (!authModal.open) return undefined;
    let active = true;
    fetch('/api/events/active', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active) return;
        const ev = data?.activeEvent ?? data?.event ?? null;
        setLiveActiveEvent(ev);
        if (typeof data?.requireEmailVerification === 'boolean') {
          setRequireEmailVerification(data.requireEmailVerification);
        } else if (typeof ev?.requireEmailVerification === 'boolean') {
          setRequireEmailVerification(ev.requireEmailVerification);
        }
      })
      .catch(() => {});

    const onEventUpdated = (ev) => {
      if (active) setLiveActiveEvent(ev.detail || null);
    };
    window.addEventListener('promo-event:updated', onEventUpdated);
    return () => {
      active = false;
      window.removeEventListener('promo-event:updated', onEventUpdated);
    };
  }, [authModal.open]);

  useEffect(() => {
    if (user && pendingRedirect) {
      const target = pendingRedirect;
      setPendingRedirect(null);
      closeAuthModal();
      navigate(target, { replace: true });
    }
  }, [user, pendingRedirect, closeAuthModal, navigate]);

  const effectiveEvent = authModal.eventContext || liveActiveEvent;
  const promoRewardVnd = Number(effectiveEvent?.rewardVnd || 0);

  const handleOpenOtpModalForUnverified = async (sendNewMail = false) => {
    if (!unverifiedInfo?.email) return;
    const target = resolvePostAuthTarget(authModal.redirectTo);
    if (sendNewMail) {
      setResendingFromAuth(true);
      setError('');
      try {
        const res = await resendVerificationEmail(unverifiedInfo.email);
        closeAuthModal();
        openVerificationModal({
          email: unverifiedInfo.email,
          emailMasked: res?.emailMasked || unverifiedInfo.emailMasked,
          eventPreview: effectiveEvent,
          redirectTo: target,
          initialCooldownSec: Number(res?.resendCooldownSec) || 60
        });
      } catch (err) {
        if (err?.data?.retryAfterSec) {
          closeAuthModal();
          openVerificationModal({
            email: unverifiedInfo.email,
            emailMasked: unverifiedInfo.emailMasked,
            eventPreview: effectiveEvent,
            redirectTo: target,
            initialCooldownSec: Number(err.data.retryAfterSec)
          });
        } else {
          setError(err.message || 'Không thể gửi lại email kích hoạt.');
        }
      } finally {
        setResendingFromAuth(false);
      }
      return;
    }

    closeAuthModal();
    openVerificationModal({
      email: unverifiedInfo.email,
      emailMasked: unverifiedInfo.emailMasked,
      eventPreview: effectiveEvent,
      redirectTo: target,
      initialCooldownSec: 0
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setUnverifiedInfo(null);

    if (mode === 'register') {
      if (password.length < 8) {
        setError('Mật khẩu đăng ký phải có ít nhất 8 ký tự.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Mật khẩu xác nhận không khớp. Vui lòng nhập lại.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const target = resolvePostAuthTarget(authModal.redirectTo);

      if (mode === 'login') {
        await login(email, password);
        setPassword('');
        setPendingRedirect(target);
      } else {
        const res = await register(fullName, email, password, {
          eventSlug: effectiveEvent?.eventSlug || effectiveEvent?.slug || ''
        });
        setPassword('');
        setConfirmPassword('');

        if (res?.requiresVerification) {
          closeAuthModal();
          openVerificationModal({
            email: res.email || email,
            emailMasked: res.emailMasked || email,
            eventPreview: res.eventPreview || null,
            redirectTo: target,
            initialCooldownSec: Number(res.resendCooldownSec) || 60
          });
          return;
        }
        const bonus = Number(res?.bonusCreditedVnd) || 0;
        const nextTarget =
          bonus > 0 && target === '/dashboard'
            ? `/dashboard?verified=1&bonus=${bonus}`
            : target;
        setPendingRedirect(nextTarget);
      }
    } catch (err) {
      if (err?.data?.code === 'EMAIL_NOT_VERIFIED') {
        setUnverifiedInfo({
          email: err.data.email || email,
          emailMasked: err.data.emailMasked || err.data.email || email
        });
      }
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
      title={mode === 'login' ? 'Đăng nhập vào AI Quiz Studio Pro' : 'Tạo tài khoản giáo viên'}
      description={
        mode === 'login'
          ? 'Đăng nhập để quản lý thư viện bộ đề, tạo đề AI và mở phòng thi QR.'
          : requireEmailVerification
            ? 'Sử dụng email thật để kích hoạt tài khoản và nhận sẵn bộ đề mẫu cùng 3 lượt trải nghiệm.'
            : 'Tạo tài khoản miễn phí để nhận sẵn bộ đề mẫu cùng 3 lượt tạo đề AI trải nghiệm.'
      }
    >
      <div className="space-y-4">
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
              setUnverifiedInfo(null);
            }}
            className={`ui-motion inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold ${
              mode === 'login'
                ? 'bg-white text-[#0F2440] shadow-xs'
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
              setUnverifiedInfo(null);
            }}
            className={`ui-motion inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold ${
              mode === 'register'
                ? 'bg-white text-[#0F2440] shadow-xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <UserPlus className="h-4 w-4" />
            Tạo tài khoản
          </button>
        </div>

        {/* Badge ưu đãi sự kiện trên tab Đăng ký */}
        {mode === 'register' && promoRewardVnd > 0 && (
          <div className="flex items-start gap-2.5 rounded-xl border border-teal-200 bg-teal-50/80 px-3.5 py-2.5 text-xs leading-relaxed text-[#0F766E]">
            <Gift className="mt-0.5 h-4 w-4 shrink-0 text-[#0D9488]" />
            <span>
              {requireEmailVerification
                ? 'Hoàn tất đăng ký & kích hoạt email để nhận ngay '
                : 'Hoàn tất đăng ký để nhận ngay '}
              <strong className="tabular-num font-semibold">
                {promoRewardVnd.toLocaleString('vi-VN')}đ
              </strong>{' '}
              vào ví cùng <strong className="tabular-num font-semibold">3</strong> lượt miễn phí.
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5" noValidate={false}>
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
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20"
              />
            </div>
          )}

          <div className="space-y-1">
            <label htmlFor="auth-email" className="block text-[13.5px] font-medium text-slate-700">
              Email thật <span className="text-rose-500">*</span>
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="thayco@truong.edu.vn"
              aria-invalid={Boolean(error) || undefined}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20"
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
              minLength={mode === 'register' ? 8 : 1}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'register' ? 'Tối thiểu 8 ký tự' : 'Nhập mật khẩu'}
              aria-describedby={mode === 'register' ? 'auth-password-hint' : undefined}
              aria-invalid={Boolean(error) || undefined}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20"
            />
            {mode === 'register' && (
              <p id="auth-password-hint" className="text-[11px] text-slate-500">
                Mật khẩu đăng ký cần tối thiểu 8 ký tự.
              </p>
            )}
          </div>

          {mode === 'register' && (
            <div className="space-y-1">
              <label
                htmlFor="auth-confirm-password"
                className="block text-[13.5px] font-medium text-slate-700"
              >
                Xác nhận mật khẩu <span className="text-rose-500">*</span>
              </label>
              <input
                id="auth-confirm-password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Nhập lại mật khẩu ở trên"
                aria-invalid={Boolean(error) || undefined}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20"
              />
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="space-y-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
            >
              <div>{error}</div>
              {unverifiedInfo && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleOpenOtpModalForUnverified(false)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F2440] ring-1 ring-rose-200 hover:bg-slate-50"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-[#0D9488]" />
                    Nhập mã OTP có sẵn
                  </button>
                  <button
                    type="button"
                    disabled={resendingFromAuth}
                    onClick={() => handleOpenOtpModalForUnverified(true)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#0D9488] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0F766E] disabled:opacity-60"
                  >
                    <MailCheck className="h-3.5 w-3.5" />
                    {resendingFromAuth ? 'Đang gửi...' : 'Gửi lại mã kích hoạt'}
                  </button>
                </div>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="ui-motion inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#0D9488] px-4 text-sm font-semibold text-white shadow-sm hover:bg-[#0F766E] disabled:opacity-60"
          >
            <ShieldCheck className="h-4 w-4" />
            {submitting
              ? 'Đang xử lý...'
              : mode === 'login'
                ? 'Đăng nhập vào Studio'
                : requireEmailVerification
                  ? 'Đăng ký & Nhận mã kích hoạt'
                  : 'Đăng ký & Vào Studio'}
          </button>
        </form>
      </div>
    </Modal>
  );
}
