import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  MailCheck
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { verifyEmailToken, openAuthModal } = useAuth();

  const token = (searchParams.get('token') || '').trim();
  const initialError = (searchParams.get('error') || '').trim();

  const [status, setStatus] = useState(() => {
    if (initialError) return 'error';
    if (token) return 'verifying';
    return 'idle';
  });
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState(initialError);
  const ranRef = useRef(false);

  useEffect(() => {
    if (!token || ranRef.current) return;
    ranRef.current = true;
    setStatus('verifying');
    verifyEmailToken(token)
      .then((data) => {
        setResult({
          bonusCreditedVnd: Number(data.bonusCreditedVnd) || 0,
          message: data.message || 'Tài khoản của bạn đã được kích hoạt thành công!'
        });
        setStatus('success');
      })
      .catch((err) => {
        setErrorMsg(err.message || 'Liên kết kích hoạt không hợp lệ hoặc đã hết hạn.');
        setStatus('error');
      });
  }, [token, verifyEmailToken]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#FFFBF3] px-4 py-12 text-[#0F2440]">
      <div className="w-full max-w-md rounded-3xl border border-[#1E3A5F]/12 bg-white p-7 shadow-[0_18px_48px_rgba(15,36,64,0.08)] sm:p-8">
        <Link to="/" className="mb-6 inline-flex items-center gap-2.5">
          <img
            src="/logo.png"
            alt="AI Quiz Studio Pro"
            className="h-9 w-9 rounded-xl object-contain ring-1 ring-slate-200"
          />
          <span className="font-heading text-base font-semibold tracking-tight text-[#0F2440]">
            AI Quiz <span className="text-[#0D9488]">Studio Pro</span>
          </span>
        </Link>

        {status === 'verifying' && (
          <div className="space-y-3 py-6 text-center">
            <Loader2 className="mx-auto h-9 w-9 animate-spin text-[#0D9488]" />
            <h1 className="font-heading text-lg font-semibold text-[#0F2440]">
              Đang xác thực tài khoản...
            </h1>
            <p className="text-sm text-[#52627A]">
              Hệ thống đang kích hoạt email và kiểm tra ưu đãi ví cho tài khoản của bạn.
            </p>
          </div>
        )}

        {status === 'success' && (
          <div className="space-y-5">
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-7 w-7" />
            </div>

            <div className="space-y-2">
              <h1 className="font-heading text-xl font-semibold text-[#0F2440]">
                {result?.bonusCreditedVnd > 0 ? (
                  <>
                    Chúc mừng! Bạn nhận được{' '}
                    <span className="tabular-num text-[#0F766E]">
                      +{result.bonusCreditedVnd.toLocaleString('vi-VN')}đ
                    </span>{' '}
                    vào ví
                  </>
                ) : (
                  'Kích hoạt email thành công!'
                )}
              </h1>
              <p className="text-sm leading-relaxed text-[#52627A]">
                {result?.message}
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-100 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-900">
              Tài khoản của bạn đã được tự động đăng nhập kèm{' '}
              <strong className="tabular-num font-semibold">3</strong> lượt tạo đề AI miễn phí và bộ đề mẫu trong Thư viện.
            </div>

            <button
              type="button"
              onClick={() => navigate('/dashboard', { replace: true })}
              className="ui-motion inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#0D9488] px-5 text-sm font-semibold text-white shadow-sm hover:bg-[#0F766E]"
            >
              <span>Vào Thư viện Bộ đề</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {(status === 'error' || status === 'idle') && (
          <div className="space-y-5">
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
              {status === 'error' ? (
                <AlertCircle className="h-6 w-6" />
              ) : (
                <MailCheck className="h-6 w-6 text-[#0D9488]" />
              )}
            </div>

            <div className="space-y-1.5">
              <h1 className="font-heading text-xl font-semibold text-[#0F2440]">
                {status === 'error'
                  ? 'Không thể kích hoạt liên kết'
                  : 'Xác thực email tài khoản'}
              </h1>
              <p className="text-sm leading-relaxed text-[#52627A]">
                {errorMsg ||
                  'Vui lòng mở đúng liên kết kích hoạt từ email của bạn hoặc đăng nhập để yêu cầu gửi lại mã OTP mới.'}
              </p>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={() => {
                  navigate('/');
                  setTimeout(() => openAuthModal('login', '/dashboard'), 60);
                }}
                className="ui-motion inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#0D9488] px-4 text-sm font-semibold text-white hover:bg-[#0F766E]"
              >
                Đăng nhập / Gửi lại mã
              </button>
              <Link
                to="/"
                className="ui-motion inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 px-4 text-sm font-medium text-[#0F2440] hover:bg-slate-50"
              >
                Về Trang chủ
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
