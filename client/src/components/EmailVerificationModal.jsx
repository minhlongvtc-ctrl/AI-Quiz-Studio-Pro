import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Gift,
  MailCheck,
  RefreshCw,
  ShieldCheck
} from 'lucide-react';
import Modal from './ui/Modal';
import { useAuth } from '../context/AuthContext';

export default function EmailVerificationModal() {
  const {
    verificationModal,
    closeVerificationModal,
    verifyEmailOtp,
    resendVerificationEmail
  } = useAuth();
  const navigate = useNavigate();

  const [digits, setDigits] = useState(['', '', '', '', '', '']);
  const [cooldown, setCooldown] = useState(60);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [verifiedSuccess, setVerifiedSuccess] = useState(null);

  const inputsRef = useRef([]);

  useEffect(() => {
    if (!verificationModal.open) return;
    setDigits(['', '', '', '', '', '']);
    setError('');
    setInfoMessage('');
    setVerifiedSuccess(null);
    setCooldown(Number(verificationModal.initialCooldownSec ?? 60));
    const focusTimer = setTimeout(() => {
      inputsRef.current[0]?.focus();
    }, 80);
    return () => clearTimeout(focusTimer);
  }, [verificationModal.open, verificationModal.email, verificationModal.initialCooldownSec]);

  useEffect(() => {
    if (!verificationModal.open || cooldown <= 0 || verifiedSuccess) return undefined;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [verificationModal.open, cooldown, verifiedSuccess]);

  const otpCode = digits.join('');
  const rewardVnd = Number(verificationModal.eventPreview?.rewardVnd || 0);

  const handleDigitChange = (idx, rawValue) => {
    const clean = String(rawValue || '').replace(/\D/g, '');
    if (!clean) {
      setDigits((prev) => {
        const next = [...prev];
        next[idx] = '';
        return next;
      });
      return;
    }

    // Cho phép dán cả chuỗi 6 chữ số vào bất kỳ ô nào
    if (clean.length > 1) {
      const chars = clean.slice(0, 6).split('');
      setDigits((prev) => {
        const next = [...prev];
        for (let i = 0; i < 6; i += 1) {
          next[i] = chars[i] || '';
        }
        return next;
      });
      const nextFocusIdx = Math.min(5, chars.length - 1);
      inputsRef.current[nextFocusIdx]?.focus();
      return;
    }

    setDigits((prev) => {
      const next = [...prev];
      next[idx] = clean[0];
      return next;
    });
    if (idx < 5) {
      inputsRef.current[idx + 1]?.focus();
    }
  };

  const handleKeyDown = (idx, e) => {
    if (e.key === 'Backspace' && !digits[idx] && idx > 0) {
      inputsRef.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      inputsRef.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowRight' && idx < 5) {
      inputsRef.current[idx + 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    const pasted = (e.clipboardData?.getData('text') || '').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    const next = ['', '', '', '', '', ''];
    for (let i = 0; i < pasted.length; i += 1) {
      next[i] = pasted[i];
    }
    setDigits(next);
    inputsRef.current[Math.min(5, pasted.length - 1)]?.focus();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (otpCode.length !== 6) {
      setError('Vui lòng nhập đủ 6 chữ số OTP từ hộp thư của bạn.');
      return;
    }
    setSubmitting(true);
    setError('');
    setInfoMessage('');
    try {
      const res = await verifyEmailOtp({
        email: verificationModal.email,
        otp: otpCode
      });
      setVerifiedSuccess({
        bonusCreditedVnd: Number(res.bonusCreditedVnd) || 0,
        message: res.message || 'Kích hoạt tài khoản thành công!'
      });
    } catch (err) {
      setError(err.message || 'Mã xác thực không hợp lệ hoặc đã hết hạn.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || resending || !verificationModal.email) return;
    setResending(true);
    setError('');
    setInfoMessage('');
    try {
      const res = await resendVerificationEmail(verificationModal.email);
      setCooldown(Number(res?.resendCooldownSec) || 60);
      setDigits(['', '', '', '', '', '']);
      setInfoMessage(res?.message || 'Đã gửi mã OTP mới tới hộp thư của bạn.');
      inputsRef.current[0]?.focus();
    } catch (err) {
      if (err?.data?.retryAfterSec) {
        setCooldown(Number(err.data.retryAfterSec));
      }
      setError(err.message || 'Không thể gửi lại mã kích hoạt.');
    } finally {
      setResending(false);
    }
  };

  const handleContinueAfterSuccess = () => {
    const target = verificationModal.redirectTo || '/dashboard';
    closeVerificationModal();
    navigate(target, { replace: true });
  };

  return (
    <Modal
      open={verificationModal.open}
      onClose={closeVerificationModal}
      size="sm"
      title={verifiedSuccess ? 'Kích hoạt tài khoản thành công' : 'Xác thực email của bạn'}
      description={
        verifiedSuccess
          ? 'Tài khoản của bạn đã sẵn sàng sử dụng trên AI Quiz Studio Pro.'
          : `Chúng tôi đã gửi mã OTP 6 chữ số và liên kết kích hoạt tới ${
              verificationModal.emailMasked || verificationModal.email
            }.`
      }
    >
      {verifiedSuccess ? (
        <div className="space-y-4 py-1">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4 text-emerald-950">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              <div className="space-y-1">
                <div className="font-heading text-sm font-semibold">
                  {verifiedSuccess.bonusCreditedVnd > 0 ? (
                    <>
                      Đã cộng{' '}
                      <span className="tabular-num text-emerald-700">
                        +{verifiedSuccess.bonusCreditedVnd.toLocaleString('vi-VN')}đ
                      </span>{' '}
                      vào ví &amp; <span className="tabular-num">3</span> lượt miễn phí!
                    </>
                  ) : (
                    <>
                      Tài khoản đã kích hoạt cùng <span className="tabular-num">3</span> lượt tạo đề miễn phí!
                    </>
                  )}
                </div>
                <p className="text-xs leading-relaxed text-emerald-800">
                  {verifiedSuccess.message}
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleContinueAfterSuccess}
            className="ui-motion inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#0D9488] px-4 text-sm font-semibold text-white shadow-sm hover:bg-[#0F766E]"
          >
            <span>Vào Studio ngay</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {rewardVnd > 0 && (
            <div className="flex items-center gap-2.5 rounded-xl border border-teal-200 bg-teal-50/75 px-3.5 py-2.5 text-xs text-[#0F766E]">
              <Gift className="h-4 w-4 shrink-0 text-[#0D9488]" />
              <span>
                Nhập mã OTP để nhận tự động{' '}
                <strong className="tabular-num font-semibold">
                  +{rewardVnd.toLocaleString('vi-VN')}đ
                </strong>{' '}
                vào ví và <strong className="tabular-num font-semibold">3</strong> lượt miễn phí.
              </span>
            </div>
          )}

          <div className="space-y-2">
            <label className="block text-[13.5px] font-medium text-slate-700">
              Mã OTP 6 chữ số (hiệu lực 15 phút)
            </label>
            <div className="grid grid-cols-6 gap-2" onPaste={handlePaste}>
              {digits.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    inputsRef.current[idx] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                  maxLength={6}
                  value={digit}
                  onChange={(e) => handleDigitChange(idx, e.target.value)}
                  onKeyDown={(e) => handleKeyDown(idx, e)}
                  aria-label={`Chữ số OTP thứ ${idx + 1}`}
                  className="tabular-num h-12 w-full rounded-xl border border-slate-300 bg-white text-center font-heading text-lg font-semibold text-[#0F2440] focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20"
                />
              ))}
            </div>
            <p className="text-[11.5px] text-slate-500">
              Bạn cũng có thể bấm trực tiếp vào liên kết kích hoạt trong email vừa nhận.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
            >
              {error}
            </div>
          )}

          {infoMessage && (
            <div className="flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs font-medium text-sky-800">
              <MailCheck className="h-4 w-4 shrink-0 text-sky-600" />
              <span>{infoMessage}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || otpCode.length !== 6}
            className="ui-motion inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#0D9488] px-4 text-sm font-semibold text-white shadow-sm hover:bg-[#0F766E] disabled:opacity-55"
          >
            <ShieldCheck className="h-4 w-4" />
            {submitting ? 'Đang xác thực...' : 'Xác nhận & Kích hoạt tài khoản'}
          </button>

          <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
            <span>Chưa nhận được thư? (Kiểm tra cả hộp thư Quảng cáo/Spam)</span>
            <button
              type="button"
              disabled={cooldown > 0 || resending}
              onClick={handleResend}
              className="tabular-num inline-flex shrink-0 cursor-pointer items-center gap-1 font-medium text-[#0D9488] hover:underline disabled:cursor-not-allowed disabled:text-slate-400 disabled:no-underline"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${resending ? 'animate-spin' : ''}`} />
              {cooldown > 0 ? `Gửi lại (${cooldown}s)` : 'Gửi lại mã'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
